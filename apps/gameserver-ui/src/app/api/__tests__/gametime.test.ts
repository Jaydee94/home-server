import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ getStatus: vi.fn(), telnetCommand: vi.fn() }));
vi.mock("@/lib/k8s", () => ({ VmClient: { inCluster: () => ({ getStatus: m.getStatus }) } }));
vi.mock("@/lib/ssh", () => ({ SshClient: { fromEnv: vi.fn().mockReturnValue({}) } }));
vi.mock("@/lib/telnet", () => ({ telnetCommand: m.telnetCommand, telnetOptsFromEnv: () => ({ port: 8081, password: "" }) }));

import { GET } from "@/app/api/gametime/route";

beforeEach(() => {
  vi.clearAllMocks();
  m.getStatus.mockResolvedValue({ vmiPhase: "Running", ipAddress: "10.0.0.1" });
});

describe("GET /api/gametime", () => {
  it("liefert Spielzeit plus Blutmond-Frequenz aus der Sandbox (GamePref)", async () => {
    m.telnetCommand.mockImplementation(async (_s: unknown, _o: unknown, cmd: string) =>
      cmd === "gettime" ? "Day 5, 13:20" : "GamePref.BloodMoonFrequency = 10",
    );
    const body = await (await GET()).json();
    expect(body).toEqual({ day: 5, hour: 13, minute: 20, bloodMoonFrequency: 10 });
  });

  it("fällt ohne lesbare Frequenz auf 7 zurück", async () => {
    m.telnetCommand.mockImplementation(async (_s: unknown, _o: unknown, cmd: string) =>
      cmd === "gettime" ? "Day 5, 13:20" : "",
    );
    expect((await (await GET()).json()).bloodMoonFrequency).toBe(7);
  });

  it("liefert null, solange die Zeit nicht parsebar ist", async () => {
    m.telnetCommand.mockResolvedValue("");
    expect(await (await GET()).json()).toBeNull();
  });
});
