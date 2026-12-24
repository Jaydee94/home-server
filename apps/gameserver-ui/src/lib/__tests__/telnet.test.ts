import { describe, it, expect, vi, afterEach } from "vitest";
import { EventEmitter } from "node:events";
import { parseLp, extractCommandOutput, telnetCommand, telnetBatch } from "@/lib/telnet";
import type { SshClient } from "@/lib/ssh";

describe("parseLp", () => {
  it("parst Spielerliste im aktuellen 7DTD-Format (N. id=X, Name, pos=...)", () => {
    const output = [
      "Total of 2 in the game",
      "0. id=171, Hans, pos=(100.0, 64.0, 200.0), rot=(0.0, 0.0, 0.0), remote=True, health=100, deaths=0, zombies=5, players=0, score=0, level=1, pltfmid=Steam_76561198000000001, crossid=EOS_abc123, ip=127.0.0.1, ping=0",
      "1. id=172, Greta, pos=(50.0, 64.0, 100.0), rot=(0.0, 0.0, 0.0), remote=True, health=80, deaths=1, zombies=10, players=0, score=50, level=3, pltfmid=Steam_76561198000000002, crossid=EOS_def456, ip=127.0.0.2, ping=5",
    ].join("\n");
    const players = parseLp(output);
    expect(players).toHaveLength(2);
    expect(players[0]).toEqual({ name: "Hans", id: "171", health: 100, level: 1, ping: 0, crossId: "EOS_abc123" });
    expect(players[1]).toEqual({ name: "Greta", id: "172", health: 80, level: 3, ping: 5, crossId: "EOS_def456" });
  });

  it("erkennt Spieler mit Komma im Namen", () => {
    const out =
      "0. id=171, Bob, the 2nd, pos=(100.0, 64.0, 200.0), rot=(0.0, 0.0, 0.0), remote=True, health=100, deaths=0, zombies=5, players=0, score=0, level=1, pltfmid=Steam_1, crossid=EOS_abc123, ip=127.0.0.1, ping=0";
    expect(parseLp(out).map((p) => p.name)).toEqual(["Bob, the 2nd"]);
  });

  it("gibt leeres Array zurück wenn keine Spieler online", () => {
    expect(parseLp("Total of 0 in the game")).toEqual([]);
  });
});

describe("extractCommandOutput", () => {
  it("schneidet Banner/History vor der 'Executing command'-Markerzeile ab", () => {
    const raw = [
      "to end session.",
      "2026-06-12T07:50:06 1315.406 INF Executing command 'gettime' by Telnet from 127.0.0.1:55744",
      "Day 2, 05:53",
    ].join("\n");
    expect(extractCommandOutput(raw, "gettime")).toBe("Day 2, 05:53");
  });

  it("parst die EOS-ID (crossid) für die Zuordnung über Welten hinweg", () => {
    const out =
      "0. id=171, Hans, pos=(100.0, 64.0, 200.0), rot=(0.0, 0.0, 0.0), remote=True, health=100, deaths=0, zombies=5, players=0, score=0, level=1, pltfmid=Steam_76561198000000001, crossid=EOS_abc123, ip=127.0.0.1, ping=0";
    expect(parseLp(out)[0].crossId).toBe("EOS_abc123");
  });

  it("nimmt bei doppeltem Marker (History) den letzten Treffer", () => {
    const raw = [
      "2026-06-12T07:36:01 470.544 INF Executing command 'lp' by Telnet from 127.0.0.1:56120",
      "Total of 5 in the game",
      "2026-06-12T07:50:00 1309.485 INF Telnet connection closed: 127.0.0.1:56120",
      "2026-06-12T07:50:00 1309.258 INF Executing command 'lp' by Telnet from 127.0.0.1:55732",
      "Total of 0 in the game",
    ].join("\n");
    expect(extractCommandOutput(raw, "lp")).toBe("Total of 0 in the game");
  });

  it("behandelt Regex-Metazeichen im Befehl wörtlich", () => {
    const raw = [
      "2026-06-12T07:50:06 1315.406 INF Executing command 'say (hi).' by Telnet from 127.0.0.1:55744",
      "ok",
    ].join("\n");
    expect(extractCommandOutput(raw, "say (hi).")).toBe("ok");
  });

  it("fällt ohne Marker auf reines Log-Filtern zurück", () => {
    const raw = ["2026-06-12T07:50:06 1315.406 INF Some log", "Day 2, 05:53"].join("\n");
    expect(extractCommandOutput(raw, "gettime")).toBe("Day 2, 05:53");
  });
});

// Minimaler Duplex-Mock für den SSH-forwarded Telnet-Kanal.
class FakeChannel extends EventEmitter {
  writes: string[] = [];
  ended: string[] = [];
  destroyed = false;
  setEncoding() {}
  write(data: string) { this.writes.push(data); return true; }
  end(data?: string) { if (data) this.ended.push(data); queueMicrotask(() => this.emit("close")); }
  destroy() { this.destroyed = true; }
}

function fakeSsh(channel: FakeChannel): { ssh: SshClient; close: ReturnType<typeof vi.fn> } {
  const close = vi.fn();
  const ssh = { forwardOut: vi.fn(async () => ({ channel, close })) } as unknown as SshClient;
  return { ssh, close };
}

describe("telnetCommand", () => {
  afterEach(() => vi.useRealTimers());

  it("meldet sich per 'exit' sauber ab statt den Socket abrupt zu zerstören", async () => {
    vi.useFakeTimers();
    const channel = new FakeChannel();
    const { ssh, close } = fakeSsh(channel);

    const promise = telnetCommand(ssh, { port: 8081, password: "secret" }, "gettime");
    await vi.advanceTimersByTimeAsync(0);

    channel.emit("data", "Please enter password:");
    expect(channel.writes).toContain("secret\r\n");

    channel.emit("data", "Logon successful");
    expect(channel.writes).toContain("gettime\r\n");

    channel.emit(
      "data",
      "2026-06-12T07:36:07 476.342 INF Executing command 'gettime' by Telnet from 127.0.0.1:56128\nDay 2, 05:53\n",
    );
    await vi.advanceTimersByTimeAsync(300);

    expect(channel.ended).toContain("exit\r\n");
    expect(channel.destroyed).toBe(false);

    const result = await promise;
    expect(result).toBe("Day 2, 05:53");
    expect(close).toHaveBeenCalled();
  });
});

describe("telnetCommand: Warten auf die eigene Antwort", () => {
  afterEach(() => vi.useRealTimers());

  const NOISE = "2026-06-12T07:36:06 475.000 INF Time: 5.00m FPS: 30\n";
  const marker = (cmd: string) => `2026-06-12T07:36:07 476.342 INF Executing command '${cmd}' by Telnet from 127.0.0.1:1\n`;

  async function start(command: string) {
    vi.useFakeTimers();
    const channel = new FakeChannel();
    const { ssh } = fakeSsh(channel);
    const promise = telnetCommand(ssh, { port: 8081, password: "" }, command);
    promise.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    channel.emit("data", "Logon successful");
    return { channel, promise };
  }

  it("wertet eine fremde Log-Zeile vor der Antwort nicht als leeres Ergebnis", async () => {
    const { channel, promise } = await start("lp");
    channel.emit("data", NOISE);
    await vi.advanceTimersByTimeAsync(1000);
    expect(channel.ended).toEqual([]);

    channel.emit("data", marker("lp") + "Total of 1 in the game\n");
    await vi.advanceTimersByTimeAsync(300);
    await expect(promise).resolves.toBe("Total of 1 in the game");
  });

  it("lässt sich nicht von einer Chat-Nachricht mit Marker-Text täuschen", async () => {
    const { channel, promise } = await start("lp");
    const chat = "2026-06-12T07:36:08 477.000 INF Chat (from 'Steam_1', entity id '171', to 'Global'): 'Bob': Executing command 'lp' by Telnet from x\n";
    channel.emit("data", chat);
    await vi.advanceTimersByTimeAsync(1000);
    expect(channel.ended).toEqual([]);

    channel.emit("data", marker("lp") + "Total of 1 in the game\n" + chat);
    await vi.advanceTimersByTimeAsync(300);
    await expect(promise).resolves.toBe("Total of 1 in the game");
  });

  it("wartet nach einem Marker aus der Log-History auf den eigenen", async () => {
    const { channel, promise } = await start("lp");
    channel.emit("data", marker("lp") + "Total of 0 in the game\n");
    await vi.advanceTimersByTimeAsync(200);
    channel.emit("data", marker("lp"));
    await vi.advanceTimersByTimeAsync(200);
    channel.emit("data", "Total of 1 in the game\n");
    await vi.advanceTimersByTimeAsync(100);
    await expect(promise).resolves.toBe("Total of 1 in the game");
  });

  it("schlägt fehl, wenn der Server den Befehl nie bestätigt", async () => {
    const { channel, promise } = await start("lp");
    channel.emit("data", NOISE);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(promise).rejects.toThrow("Telnet timeout");
  });

  it("wartet bei saveworld auf 'World saved'", async () => {
    const { channel, promise } = await start("saveworld");
    channel.emit("data", marker("saveworld"));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(channel.ended).toEqual([]);

    channel.emit("data", "World saved\n");
    await vi.advanceTimersByTimeAsync(300);
    await expect(promise).resolves.toBe("World saved");
  });

  it("macht nach bestätigtem saveworld ohne 'World saved' mit Warnung weiter", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { channel, promise } = await start("saveworld");
    channel.emit("data", marker("saveworld"));
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(promise).resolves.toBe("");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("telnetBatch", () => {
  afterEach(() => vi.useRealTimers());

  it("schickt alle Befehle in einer Sitzung nacheinander und meldet sich danach ab", async () => {
    vi.useFakeTimers();
    const channel = new FakeChannel();
    const { ssh, close } = fakeSsh(channel);

    const promise = telnetBatch(ssh, { port: 8081, password: "" }, ["buffplayer 1 a", "buffplayer 1 b"], 100);
    await vi.advanceTimersByTimeAsync(0);
    channel.emit("data", "Logon successful");
    await vi.advanceTimersByTimeAsync(0);
    expect(channel.writes).toEqual(["buffplayer 1 a\r\n"]);

    await vi.advanceTimersByTimeAsync(100);
    expect(channel.writes).toEqual(["buffplayer 1 a\r\n", "buffplayer 1 b\r\n"]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(channel.ended).toContain("exit\r\n");
    await expect(promise).resolves.toBe(2);
    expect(close).toHaveBeenCalled();
  });

  it("lehnt Befehle mit Zeilenumbruch ab, bevor etwas gesendet wird", async () => {
    const channel = new FakeChannel();
    const { ssh } = fakeSsh(channel);
    await expect(telnetBatch(ssh, { port: 8081, password: "" }, ["ok", "bad\nshutdown"])).rejects.toThrow();
    expect(channel.writes).toEqual([]);
  });
});
