import { NextResponse } from "next/server";
import { runningVmIp, vmNotRunning } from "@/lib/vm";
import { SshClient } from "@/lib/ssh";

export const dynamic = "force-dynamic";

export async function GET() {
  let ip;
  try {
    ip = await runningVmIp();
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 503 });
  }

  if (!ip) return vmNotRunning();

  try {
    const raw = await SshClient.fromEnv(ip).exec("tailscale ip -4");
    return NextResponse.json({ tailscaleIp: raw.trim() });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
