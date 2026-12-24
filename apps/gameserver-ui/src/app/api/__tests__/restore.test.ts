import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { Readable } from "stream";

const getStatus = vi.fn();
const exec = vi.fn();
vi.mock("@/lib/session", () => ({ requireSession: async () => null }));
vi.mock("@/lib/k8s", () => ({ VmClient: { inCluster: () => ({ getStatus }) } }));
vi.mock("@/lib/ssh", () => ({
  LONG_EXEC_TIMEOUT_MS: 1000,
  SshClient: { fromEnv: () => ({ exec }) },
}));

import { POST } from "@/app/api/backups/[name]/restore/route";

const NAME = "backup-2026-12-01T20-00-00.tar.gz";
const restore = () => POST(new Request("http://x"), { params: Promise.resolve({ name: NAME }) });
let dir: string;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  dir = mkdtempSync(join(tmpdir(), "restore-"));
  mkdirSync(join(dir, "backups"));
  writeFileSync(join(dir, "backups", NAME), "x");
  vi.stubEnv("NAS_MOUNT_PATH", dir);
  getStatus.mockResolvedValue({ vmiPhase: "Running", ipAddress: "10.0.0.1" });
  // Den Archiv-Stream leer lesen wie der echte Client, sonst bleibt er offen.
  exec.mockImplementation(async (_cmd: string, opts?: { stdin?: Readable }) => {
    if (opts?.stdin) await opts.stdin.toArray();
    return "";
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const failOn = (part: string) => {
  const ok = exec.getMockImplementation()!;
  exec.mockImplementation(async (cmd: string, opts) => {
    await ok(cmd, opts);
    if (cmd.includes(part)) throw new Error(`kaputt: ${part}`);
    return "";
  });
};

describe("POST /api/backups/[name]/restore", () => {
  it("meldet Erfolg, wenn der Server wieder startet", async () => {
    expect((await restore()).status).toBe(200);
    expect(exec.mock.calls.at(-1)?.[0]).toBe("sudo docker start 7dtd-server");
  });

  it("meldet einen Fehler, wenn der Server nach dem Restore nicht startet", async () => {
    failOn("docker start");
    const res = await restore();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("eingespielt");
  });

  it("rollt bei einem Entpack-Fehler zurück und startet den Server trotzdem", async () => {
    failOn("tar xzf");
    const res = await restore();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain("tar xzf");
    const cmds = exec.mock.calls.map((c) => c[0] as string);
    expect(cmds.at(-2)).toContain("mv /opt/7dtd/data/Saves.restore-laeuft /opt/7dtd/data/Saves");
    expect(cmds.at(-1)).toBe("sudo docker start 7dtd-server");
  });
});
