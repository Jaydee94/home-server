import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";
import { telnetOptsFromEnv } from "@/lib/telnet";
import { restartServer } from "@/lib/restart";
import { withServerLock } from "@/lib/oplock";

// Langlebige Anfrage: bei Online-Spielern läuft ein 30-s-Countdown, bevor der
// Container neu gestartet wird.
export const maxDuration = 60;

export async function POST() {
  const denied = await requireSession();
  if (denied) return denied;

  return withServerLock("Neustart", restart);
}

async function restart() {
  try {
    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    await restartServer(ssh, telnetOptsFromEnv());
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
