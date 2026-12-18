import { join } from "node:path";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { VmClient } from "@/lib/k8s";
import { SshClient } from "@/lib/ssh";
import { parseLp, telnetBatch, telnetCommand, telnetOptsFromEnv, type Player } from "@/lib/telnet";
import { buildBuffCommands, givexpAmount, parseGamePrefNumber, xpBetween } from "@/lib/progress";
import { loadProgress, loadRestored, markRestored } from "@/lib/progressStore";
import { withServerLock } from "@/lib/oplock";
import { sleep } from "@/lib/sleep";

const NAS = process.env.NAS_MOUNT_PATH ?? "/mnt/gameserver-data";
const PROGRESS_FILE = process.env.PROGRESS_FILE ?? join(NAS, "archive-v2.6", "progress-v2.6.json");
const RESTORED_FILE = process.env.PROGRESS_RESTORED_FILE ?? join(NAS, "progress-restored.json");
// Runden, in denen givexp das Level auffüllt. Jede Runde schließt den Großteil der Lücke,
// weil givexpAmount knapp unter dem Bedarf bleibt.
const MAX_XP_ROUNDS = 8;
// Zeit für den Client, XP zu verbuchen und den neuen Level an den Server zu melden.
const SYNC_WAIT_MS = 3000;

async function onlinePlayers(): Promise<{ ssh: SshClient; players: Player[] } | null> {
  const status = await VmClient.inCluster().getStatus();
  if (status.vmiPhase !== "Running" || !status.ipAddress) return null;
  const ssh = SshClient.fromEnv(status.ipAddress);
  return { ssh, players: parseLp(await telnetCommand(ssh, telnetOptsFromEnv(), "lp")) };
}

export async function GET() {
  try {
    const progress = loadProgress(PROGRESS_FILE);
    const restored = loadRestored(RESTORED_FILE);
    let online: Player[] = [];
    try {
      online = (await onlinePlayers())?.players ?? [];
    } catch {
      // Telnet nicht erreichbar: Liste trotzdem zeigen, alle offline.
    }
    const players = Object.entries(progress).map(([eosId, r]) => {
      const p = online.find((o) => o.crossId === eosId);
      return {
        eosId,
        name: r.name,
        oldLevel: r.level,
        craftingSkills: Object.values(r.crafting).filter((v) => v > 0).length,
        online: !!p,
        currentLevel: p?.level ?? null,
        restored: restored[eosId] ?? null,
      };
    });
    players.sort((a, b) => b.oldLevel - a.oldLevel);
    return NextResponse.json({ players });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const { eosId, force } = await req.json().catch(() => ({}));
  if (typeof eosId !== "string") return NextResponse.json({ error: "eosId fehlt" }, { status: 400 });
  const record = loadProgress(PROGRESS_FILE)[eosId];
  if (!record) return NextResponse.json({ error: "Spieler nicht im V2.6-Export" }, { status: 404 });
  if (loadRestored(RESTORED_FILE)[eosId] && force !== true) {
    return NextResponse.json({ error: "Fortschritt wurde schon übernommen (erneut nur mit force)" }, { status: 409 });
  }

  return withServerLock("Fortschritt übernehmen", async () => {
    try {
      const state = await onlinePlayers();
      if (!state) return NextResponse.json({ error: "VM läuft nicht" }, { status: 503 });
      const player = state.players.find((p) => p.crossId === eosId);
      if (!player) return NextResponse.json({ error: `${record.name} muss online sein` }, { status: 409 });
      const opts = telnetOptsFromEnv();

      const buffs = buildBuffCommands(record, player.id);
      await telnetBatch(state.ssh, opts, buffs);

      const multiplier =
        parseGamePrefNumber(await telnetCommand(state.ssh, opts, "getgamepref XPMultiplier"), "XPMultiplier") ?? 100;
      let level = player.level;
      for (let round = 0; round < MAX_XP_ROUNDS && level < record.level; round++) {
        const xp = givexpAmount(xpBetween(level, record.level), multiplier);
        await telnetCommand(state.ssh, opts, `givexp ${player.id} ${xp}`);
        await sleep(SYNC_WAIT_MS);
        const now = parseLp(await telnetCommand(state.ssh, opts, "lp")).find((p) => p.crossId === eosId);
        if (!now) break;
        level = now.level;
      }

      markRestored(RESTORED_FILE, eosId, { at: new Date().toISOString(), level, buffs: buffs.length });
      await telnetCommand(state.ssh, opts, `pm ${player.id} "Dein Fortschritt aus V2.6 ist übernommen: Level ${level}, Crafting-Stände gesetzt."`).catch(() => "");
      return NextResponse.json({ ok: true, level, targetLevel: record.level, buffs: buffs.length });
    } catch (err) {
      return NextResponse.json({ error: String(err) }, { status: 502 });
    }
  });
}
