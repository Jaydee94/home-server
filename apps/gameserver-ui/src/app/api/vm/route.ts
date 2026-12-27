import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { VmClient } from "@/lib/k8s";
import { withServerLock } from "@/lib/oplock";

export async function GET() {
  try {
    return NextResponse.json(await VmClient.inCluster().getStatus());
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}

export async function POST(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const { action } = await req.json().catch(() => ({}));
  if (action !== "start" && action !== "stop") {
    return NextResponse.json({ error: "action muss start|stop sein" }, { status: 400 });
  }
  if (action === "start") return setRunStrategy("Always");
  // Stop mitten in Backup oder Restore würde die VM beim Entpacken abschalten; das
  // Zurückrollen per SSH ginge dann auch nicht mehr.
  return withServerLock("VM-Stopp", () => setRunStrategy("Halted"));
}

async function setRunStrategy(strategy: "Always" | "Halted") {
  try {
    await VmClient.inCluster().setRunStrategy(strategy);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
