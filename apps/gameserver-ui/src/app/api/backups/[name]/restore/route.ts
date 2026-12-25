import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { VmClient } from "@/lib/k8s";
import { SshClient, LONG_EXEC_TIMEOUT_MS } from "@/lib/ssh";
import { backupFilePath } from "@/lib/backups";
import { withServerLock } from "@/lib/oplock";
import { createReadStream, existsSync } from "fs";
import { join } from "path";

const backupDir = () =>
  join(process.env.NAS_MOUNT_PATH ?? "/mnt/gameserver-data", "backups");

const DATA_DIR = "/opt/7dtd/data";
const SAVES = `${DATA_DIR}/Saves`;
// Stand vor dem letzten erfolgreichen Restore.
const PRE_RESTORE = `${DATA_DIR}/Saves.pre-restore`;
// Existiert nur während eines Restores. Bleibt er liegen, sind Restore und Rollback
// gescheitert, und hier liegt die einzige heile Kopie der Welt.
const IN_PROGRESS = `${DATA_DIR}/Saves.restore-laeuft`;

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const denied = await requireSession();
  if (denied) return denied;

  const { name } = await params;
  return withServerLock("Restore", () => restore(name));
}

async function restore(name: string) {
  try {
    const filePath = backupFilePath(backupDir(), name);
    if (!existsSync(filePath)) {
      return NextResponse.json({ error: "Backup nicht gefunden" }, { status: 404 });
    }

    const status = await VmClient.inCluster().getStatus();
    if (status.vmiPhase !== "Running" || !status.ipAddress) {
      return NextResponse.json({ error: "VM läuft nicht" }, { status: 503 });
    }

    const ssh = SshClient.fromEnv(status.ipAddress);
    const exec = (cmd: string) => ssh.exec(cmd, { timeoutMs: LONG_EXEC_TIMEOUT_MS });
    const leftover = await exec(`sudo sh -c 'if [ -e ${IN_PROGRESS} ]; then echo vorhanden; fi'`);
    if (leftover.trim()) {
      return NextResponse.json(
        {
          error:
            `Ein früherer Restore wurde nicht abgeschlossen. Die Welt von davor liegt auf der VM in ${IN_PROGRESS}. ` +
            `Den Ordner dort nach ${SAVES} zurückschieben oder löschen, dann erneut versuchen.`,
        },
        { status: 409 },
      );
    }

    let movedAside = false;
    let startError: unknown = null;

    try {
      await exec("sudo docker stop 7dtd-server");

      // Bestehende Welt beiseite schieben, statt das Archiv darüber zu entpacken
      // (sonst entsteht ein Mischzustand aus altem und wiederhergestelltem Stand).
      await exec(`sudo sh -c 'if [ -d ${SAVES} ]; then mv ${SAVES} ${IN_PROGRESS}; fi'`);
      movedAside = true;

      // Archiv direkt vom NAS in den stdin EINES tar-Kommandos streamen — weder
      // die Datei noch eine base64-Kopie liegen im RAM, und es gibt nur eine
      // SSH-Verbindung statt einer pro 64-KB-Stück. Kein Kommando-Timeout: die
      // Dauer hängt von der Größe der Welt ab.
      // Archive-Pfade: opt/7dtd/data/Saves/... → strip 3 Komponenten → -C /opt/7dtd/data
      await ssh.exec(`sudo tar xzf - -C ${DATA_DIR} --strip-components=3`, {
        stdin: createReadStream(filePath),
        timeoutMs: 0,
      });

      // Ein fremdes Archiv entpackt fehlerfrei, bringt aber keine Welt mit.
      await exec(
        `sudo sh -c 'test -d ${SAVES} || { echo "Archiv enthält keinen Ordner Saves" >&2; exit 1; }'`,
      );

      // Erst jetzt darf die ältere Sicherheitskopie weg.
      await exec(
        `sudo sh -c 'if [ -d ${IN_PROGRESS} ]; then rm -rf ${PRE_RESTORE}; mv ${IN_PROGRESS} ${PRE_RESTORE}; fi'`,
      );
    } catch (err) {
      // Entpacken fehlgeschlagen: halb entpackte Welt verwerfen, alten Stand zurück.
      if (movedAside) {
        await exec(
          `sudo sh -c 'if [ -d ${IN_PROGRESS} ]; then rm -rf ${SAVES}; mv ${IN_PROGRESS} ${SAVES}; fi'`,
        ).catch((e: unknown) => {
          console.error(`[restore] rollback failed — vorheriger Stand liegt in ${IN_PROGRESS}:`, e);
        });
      }
      throw err;
    } finally {
      // Server immer wieder starten, auch bei Fehler
      await exec("sudo docker start 7dtd-server").catch((e: unknown) => {
        console.error("[restore] docker start failed:", e);
        startError = e;
      });
    }

    if (startError) {
      return NextResponse.json(
        { error: `Backup eingespielt, aber der Server startet nicht: ${String(startError)}` },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
