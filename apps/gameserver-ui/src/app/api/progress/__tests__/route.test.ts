import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/session", () => ({ requireSession: async () => null }));

const m = vi.hoisted(() => ({
  getStatus: vi.fn(),
  telnetCommand: vi.fn(),
  telnetBatch: vi.fn(),
  loadProgress: vi.fn(),
  loadRestored: vi.fn(),
  markRestored: vi.fn(),
}));

vi.mock("@/lib/k8s", () => ({ VmClient: { inCluster: () => ({ getStatus: m.getStatus }) } }));
vi.mock("@/lib/ssh", () => ({ SshClient: { fromEnv: vi.fn().mockReturnValue({}) } }));
vi.mock("@/lib/progressStore", () => ({
  loadProgress: m.loadProgress,
  loadRestored: m.loadRestored,
  markRestored: m.markRestored,
}));
vi.mock("@/lib/telnet", async (orig) => ({
  ...(await orig<typeof import("@/lib/telnet")>()),
  telnetCommand: m.telnetCommand,
  telnetBatch: m.telnetBatch,
  telnetOptsFromEnv: () => ({ port: 8081, password: "" }),
}));

import { GET, POST } from "@/app/api/progress/route";
import { xpBetween } from "@/lib/progress";

const lpLine = (level: number) =>
  `0. id=171, Lew, pos=(1.0, 2.0, 3.0), rot=(0.0, 0.0, 0.0), remote=True, health=100, deaths=0, zombies=0, players=0, score=0, level=${level}, pltfmid=Steam_1, crossid=EOS_aa, ip=1.2.3.4, ping=5`;

const req = (body: unknown) => new Request("http://x/api/progress", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  m.getStatus.mockResolvedValue({ vmiPhase: "Running", ipAddress: "10.0.0.1" });
  m.loadProgress.mockReturnValue({ EOS_aa: { name: "Lew", level: 61, crafting: { craftingmedical: 70 } } });
  m.loadRestored.mockReturnValue({});
  m.telnetBatch.mockResolvedValue(4);
});

describe("GET /api/progress", () => {
  it("listet alte Spieler mit Online-Status und Restore-Stand", async () => {
    m.telnetCommand.mockResolvedValue(lpLine(1));
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.players).toEqual([
      expect.objectContaining({ eosId: "EOS_aa", name: "Lew", oldLevel: 61, online: true, currentLevel: 1, restored: null }),
    ]);
  });

  it("liefert die Liste auch bei gestoppter VM, dann alle offline", async () => {
    m.getStatus.mockResolvedValue({ vmiPhase: "Stopped", ipAddress: null });
    const body = await (await GET()).json();
    expect(body.players[0].online).toBe(false);
  });
});

describe("POST /api/progress", () => {
  it("setzt Crafting per Buffs, gibt XP genau einmal und merkt sich den Restore", async () => {
    // lp meldet das Level eines Remote-Spielers nicht zeitnah (im Test bewusst immer 1).
    // Die UI darf deshalb nicht in einer Schleife nachlegen, sonst landet der Spieler bei Level 300.
    m.telnetCommand.mockImplementation(async (_ssh: unknown, _o: unknown, cmd: string) => {
      if (cmd === "lp") return lpLine(1);
      if (cmd === "getgamepref XPMultiplier") return "GamePref.XPMultiplier = 300";
      return "";
    });
    const res = await POST(req({ eosId: "EOS_aa" }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(m.telnetBatch.mock.calls[0][2]).toContain("buffplayer 171 hst_reset_craftingMedical");
    const givexp = m.telnetCommand.mock.calls.map((c) => c[2]).filter((c: string) => c.startsWith("givexp 171 "));
    expect(givexp).toEqual([`givexp 171 ${Math.ceil(xpBetween(1, 61) / 3)}`]);
    expect(body).toMatchObject({ ok: true, fromLevel: 1, targetLevel: 61 });
    expect(m.markRestored).toHaveBeenCalledWith(expect.any(String), "EOS_aa", expect.objectContaining({ level: 61 }));
  });

  it("merkt sich den Restore vor givexp, damit ein Abbruch kein doppeltes XP erlaubt", async () => {
    m.telnetCommand.mockImplementation(async (_s: unknown, _o: unknown, cmd: string) => {
      if (cmd.startsWith("givexp")) throw new Error("Telnet timeout");
      return cmd === "lp" ? lpLine(1) : "GamePref.XPMultiplier = 300";
    });
    const res = await POST(req({ eosId: "EOS_aa" }));
    expect(res.status).toBe(502);
    expect(m.markRestored).toHaveBeenCalledTimes(1);
    // Der Admin braucht den Befehl, falls die XP doch nicht angekommen sind.
    expect((await res.json()).error).toContain(`givexp 171 ${Math.ceil(xpBetween(1, 61) / 3)}`);
  });

  it("gibt beim erneuten Lauf (force) kein XP mehr, setzt aber die Crafting-Stände", async () => {
    m.loadRestored.mockReturnValue({ EOS_aa: { at: "x", level: 61, buffs: 4 } });
    m.telnetCommand.mockImplementation(async (_s: unknown, _o: unknown, cmd: string) =>
      cmd === "lp" ? lpLine(1) : "GamePref.XPMultiplier = 300",
    );
    const res = await POST(req({ eosId: "EOS_aa", force: true }));
    expect(res.status).toBe(200);
    expect(m.telnetBatch).toHaveBeenCalled();
    expect(m.telnetCommand.mock.calls.some((c) => String(c[2]).startsWith("givexp"))).toBe(false);
  });

  it("verweigert einen zweiten Restore ohne force", async () => {
    m.loadRestored.mockReturnValue({ EOS_aa: { at: "x", level: 61, buffs: 4 } });
    const res = await POST(req({ eosId: "EOS_aa" }));
    expect(res.status).toBe(409);
    expect(m.telnetBatch).not.toHaveBeenCalled();
  });

  it("verlangt, dass der Spieler online ist", async () => {
    m.telnetCommand.mockResolvedValue("Total of 0 in the game");
    const res = await POST(req({ eosId: "EOS_aa" }));
    expect(res.status).toBe(409);
  });

  it("lehnt unbekannte EOS-IDs ab", async () => {
    const res = await POST(req({ eosId: "EOS_zz" }));
    expect(res.status).toBe(404);
  });

  it("vergibt kein XP, wenn das Level schon erreicht ist", async () => {
    m.telnetCommand.mockImplementation(async (_s: unknown, _o: unknown, cmd: string) =>
      cmd === "lp" ? lpLine(70) : "GamePref.XPMultiplier = 100",
    );
    const res = await POST(req({ eosId: "EOS_aa" }));
    expect(res.status).toBe(200);
    expect(m.telnetCommand.mock.calls.some((c) => String(c[2]).startsWith("givexp"))).toBe(false);
  });
});
