import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadProgress, loadRestored, markRestored } from "@/lib/progressStore";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "progress-"));
});

describe("loadProgress", () => {
  it("liest progress-v2.6.json und behält nur die benötigten Felder", () => {
    const file = join(dir, "progress.json");
    writeFileSync(
      file,
      JSON.stringify({
        EOS_0002aa: { name: "Lew", steamId: "7656", level: 61, crafting: { craftingmedical: 70 }, perks: { x: 1 } },
      }),
    );
    expect(loadProgress(file)).toEqual({ EOS_0002aa: { name: "Lew", level: 61, crafting: { craftingmedical: 70 } } });
  });

  it("liefert ein leeres Objekt, wenn die Datei fehlt", () => {
    expect(loadProgress(join(dir, "fehlt.json"))).toEqual({});
  });

  it("verwirft Einträge mit ungültiger Struktur", () => {
    const file = join(dir, "progress.json");
    writeFileSync(file, JSON.stringify({ EOS_1: { name: "X", level: "hoch" }, "kein-eos": { name: "Y", level: 3, crafting: {} } }));
    expect(loadProgress(file)).toEqual({});
  });
});

describe("markRestored / loadRestored", () => {
  it("merkt sich den Restore je EOS-ID und liest ihn wieder", () => {
    const file = join(dir, "restored.json");
    markRestored(file, "EOS_1", { at: "2026-12-18T14:00:00Z", level: 61, buffs: 12 });
    markRestored(file, "EOS_2", { at: "2026-12-18T14:05:00Z", level: 57, buffs: 9 });
    expect(loadRestored(file)).toEqual({
      EOS_1: { at: "2026-12-18T14:00:00Z", level: 61, buffs: 12 },
      EOS_2: { at: "2026-12-18T14:05:00Z", level: 57, buffs: 9 },
    });
    expect(JSON.parse(readFileSync(file, "utf8")).EOS_1.level).toBe(61);
  });

  it("liefert ein leeres Objekt ohne Datei", () => {
    expect(loadRestored(join(dir, "fehlt.json"))).toEqual({});
  });
});
