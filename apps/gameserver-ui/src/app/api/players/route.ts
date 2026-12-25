import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";
import { telnetCommand, parseLp, telnetOptsFromEnv } from "@/lib/telnet";
import { SessionTracker } from "@/lib/playersession";

const tracker = new SessionTracker();

export async function GET() {
  try {
    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    const output = await telnetCommand(ssh, telnetOptsFromEnv(), "lp");
    const players = parseLp(output);
    tracker.seen(players.map((p) => p.id));
    const enriched = players.map((p) => ({ ...p, onlineSince: tracker.since(p.id) }));
    return NextResponse.json({ players: enriched });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  try {
    const { action, message } = await req.json().catch(() => ({}));
    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    const opts = telnetOptsFromEnv();

    if (action === "broadcast") {
      if (typeof message !== "string" || /[\r\n\x00]/.test(message) || message.length > 200) {
        return NextResponse.json({ error: "Ungültige Nachricht" }, { status: 400 });
      }
      await telnetCommand(ssh, opts, `say ${message}`);
      return NextResponse.json({ ok: true });
    }
    if (action === "saveworld") {
      await telnetCommand(ssh, opts, "saveworld");
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "action muss broadcast|saveworld sein" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
