import { describe, it, expect } from "vitest";
import {
  CRAFTING_SKILLS,
  resolveSkill,
  restoreBuffs,
  xpToNextLevel,
  xpBetween,
  givexpAmount,
  parseGamePrefNumber,
  buildBuffCommands,
  type ProgressRecord,
} from "@/lib/progress";

describe("resolveSkill", () => {
  it("bildet die kleingeschriebenen V2.6-Namen auf die V3.5-Namen ab", () => {
    expect(resolveSkill("craftingharvestingtools")?.name).toBe("craftingHarvestingTools");
    expect(resolveSkill("craftingMachineGuns")?.name).toBe("craftingMachineGuns");
  });

  it("liefert null für Skills, die es in V3.5 nicht gibt", () => {
    expect(resolveSkill("craftingunknown")).toBeNull();
  });

  it("kennt den neuen V3.5-Skill craftingBackpack", () => {
    expect(CRAFTING_SKILLS.find((s) => s.name === "craftingBackpack")?.max).toBe(100);
  });
});

describe("restoreBuffs", () => {
  it("setzt zurück und addiert den Zielwert binär zerlegt", () => {
    expect(restoreBuffs("craftingSledgehammers", 70)).toEqual([
      "hst_reset_craftingSledgehammers",
      "hst_add_craftingSledgehammers_64",
      "hst_add_craftingSledgehammers_4",
      "hst_add_craftingSledgehammers_2",
    ]);
  });

  it("begrenzt auf das V3.5-Maximum des Skills", () => {
    // craftingSeeds hat in V3.5 max 20
    expect(restoreBuffs("craftingSeeds", 35)).toEqual([
      "hst_reset_craftingSeeds",
      "hst_add_craftingSeeds_16",
      "hst_add_craftingSeeds_4",
    ]);
  });

  it("lässt Skills mit Zielwert 0 unangetastet", () => {
    expect(restoreBuffs("craftingArmor", 0)).toEqual([]);
  });

  it("wirft bei unbekanntem Skill", () => {
    expect(() => restoreBuffs("craftingFoo", 3)).toThrow();
  });
});

describe("XP-Kurve (Progression.getExpForLevel, V3.5)", () => {
  it("kostet von Level 1 auf 2 genau 10000 * 1.05^2", () => {
    expect(xpToNextLevel(1)).toBe(Math.trunc(10000 * 1.05 ** 2));
  });

  it("deckelt die Kosten ab Level 60 (clamp_exp_cost_at_level)", () => {
    expect(xpToNextLevel(59)).toBe(xpToNextLevel(70));
  });

  it("summiert die Kosten zwischen zwei Leveln", () => {
    expect(xpBetween(1, 3)).toBe(xpToNextLevel(1) + xpToNextLevel(2));
    expect(xpBetween(5, 5)).toBe(0);
    expect(xpBetween(6, 5)).toBe(0);
  });
});

describe("givexpAmount", () => {
  it("rechnet den XP-Multiplikator heraus und bleibt leicht darunter", () => {
    // 300 % Multiplikator: 30000 benötigt → knapp unter 10000 geben
    const amount = givexpAmount(30000, 300);
    expect(amount).toBeLessThanOrEqual(10000);
    expect(amount).toBeGreaterThan(9500);
  });

  it("gibt mindestens 1 XP", () => {
    expect(givexpAmount(1, 300)).toBe(1);
  });

  it("behandelt einen fehlenden Multiplikator wie 100 %", () => {
    expect(givexpAmount(1000, 0)).toBeGreaterThan(950);
  });
});

describe("parseGamePrefNumber", () => {
  it("liest den Wert aus der getgamepref-Ausgabe", () => {
    expect(parseGamePrefNumber("GamePref.XPMultiplier = 300", "XPMultiplier")).toBe(300);
  });

  it("liefert null ohne Treffer", () => {
    expect(parseGamePrefNumber("nichts", "XPMultiplier")).toBeNull();
  });
});

describe("buildBuffCommands", () => {
  const record: ProgressRecord = {
    name: "Lew",
    level: 61,
    crafting: { craftingmedical: 70, craftingseeds: 13, craftingunknown: 5, craftingarmor: 0 },
  };

  it("erzeugt buffplayer-Befehle für die Entity-ID", () => {
    const cmds = buildBuffCommands(record, "171");
    expect(cmds[0]).toBe("buffplayer 171 hst_reset_craftingMedical");
    expect(cmds).toContain("buffplayer 171 hst_add_craftingMedical_64");
    expect(cmds).toContain("buffplayer 171 hst_add_craftingSeeds_8");
  });

  it("überspringt unbekannte Skills und Zielwert 0", () => {
    const cmds = buildBuffCommands(record, "171");
    expect(cmds.some((c) => c.includes("craftingunknown") || c.includes("craftingArmor"))).toBe(false);
  });

  it("lehnt eine nicht-numerische Entity-ID ab", () => {
    expect(() => buildBuffCommands(record, "171; shutdown")).toThrow();
  });
});
