import { NextResponse } from "next/server";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";
import { telnetCommand, telnetOptsFromEnv } from "@/lib/telnet";
import { parseVersion } from "@/lib/version";

export async function GET() {
  try {
    const ip = await runningVmIp();
    if (!ip) return vmNotRunning();
    const ssh = SshClient.fromEnv(ip);
    const out = await telnetCommand(ssh, telnetOptsFromEnv(), "version");
    return NextResponse.json({ version: parseVersion(out) });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
