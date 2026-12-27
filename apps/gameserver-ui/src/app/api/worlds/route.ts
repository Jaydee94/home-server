import { NextResponse } from "next/server";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";
import { parseWorlds } from "@/lib/configModel";

// `; true` am Ende: fehlt z. B. das GeneratedWorlds-Verzeichnis, liefert `ls`
// Exit≠0 — und ssh.exec rejectet bei non-zero Exit (→ 502). Mit abschließendem
// `true` endet der Befehl immer mit 0; leere Ausgaben sind ok (parseWorlds robust).
const LIST_CMD =
  "sudo docker exec 7dtd-server bash -lc " +
  "'ls -1 /home/sdtdserver/serverfiles/Data/Worlds 2>/dev/null; " +
  "ls -1 /home/sdtdserver/.local/share/7DaysToDie/GeneratedWorlds 2>/dev/null; true'";

export async function GET() {
  try {
    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    const out = await ssh.exec(LIST_CMD);
    return NextResponse.json({ worlds: parseWorlds(out) });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
