import { NextResponse } from "next/server";
import { VmClient } from "@/lib/k8s";

/** IP der laufenden VM, sonst null. Wirft, wenn die Kubernetes-API nicht antwortet. */
export async function runningVmIp(): Promise<string | null> {
  const status = await VmClient.inCluster().getStatus();
  return status?.vmiPhase === "Running" && status.ipAddress ? status.ipAddress : null;
}

export const vmNotRunning = () => NextResponse.json({ error: "VM läuft nicht" }, { status: 503 });
