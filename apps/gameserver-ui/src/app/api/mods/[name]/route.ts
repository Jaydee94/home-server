import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";
import { sanitizeModName, isProtectedMod, escapeForShellSingleQuote } from "@/lib/mods";

const MODS_DIR = "/opt/7dtd/mods";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const denied = await requireSession();
  if (denied) return denied;

  try {
    const { name } = await params;
    sanitizeModName(name);

    if (isProtectedMod(name)) {
      return NextResponse.json(
        { error: `System-Mod "${name}" kann nicht gelöscht werden` },
        { status: 403 }
      );
    }

    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    await ssh.exec(`sudo rm -rf -- '${MODS_DIR}/${escapeForShellSingleQuote(name)}'`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 400 });
  }
}
