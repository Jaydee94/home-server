// Fortschritt aus V2.6 in die V3.5-Welt übernehmen.
//
// Crafting-Stände setzt der Mod HomeServerTools über Buffs (Config/buffs.xml, erzeugt von
// tools/gen_buffs.py): hst_reset_<skill> setzt auf 0, hst_add_<skill>_<n> addiert n Level.
// Das Level vergibt die UI mit dem Vanilla-Befehl givexp.

// Crafting-Skills und Maximal-Level aus Data/Config/progression.xml von V3.5.0 (b16).
export const CRAFTING_SKILLS: { name: string; max: number }[] = [
  { name: "craftingHarvestingTools", max: 100 },
  { name: "craftingRepairTools", max: 50 },
  { name: "craftingSalvageTools", max: 75 },
  { name: "craftingKnuckles", max: 75 },
  { name: "craftingBlades", max: 75 },
  { name: "craftingClubs", max: 75 },
  { name: "craftingSledgehammers", max: 75 },
  { name: "craftingBows", max: 75 },
  { name: "craftingSpears", max: 75 },
  { name: "craftingHandguns", max: 100 },
  { name: "craftingShotguns", max: 100 },
  { name: "craftingRifles", max: 100 },
  { name: "craftingMachineGuns", max: 100 },
  { name: "craftingExplosives", max: 100 },
  { name: "craftingRobotics", max: 100 },
  { name: "craftingArmor", max: 100 },
  { name: "craftingBackpack", max: 100 },
  { name: "craftingMedical", max: 75 },
  { name: "craftingFood", max: 100 },
  { name: "craftingSeeds", max: 20 },
  { name: "craftingElectrician", max: 100 },
  { name: "craftingTraps", max: 100 },
  { name: "craftingWorkstations", max: 75 },
  { name: "craftingVehicles", max: 100 },
];

// Zweierpotenzen, für die HomeServerTools hst_add_<skill>_<n>-Buffs mitbringt.
const STEPS = [64, 32, 16, 8, 4, 2, 1];

// Ein Spieler aus progress-v2.6.json (Schlüssel ist die EOS-ID).
export interface ProgressRecord {
  name: string;
  level: number;
  crafting: Record<string, number>;
}

export function resolveSkill(name: string): { name: string; max: number } | null {
  const lower = name.toLowerCase();
  return CRAFTING_SKILLS.find((s) => s.name.toLowerCase() === lower) ?? null;
}

export function restoreBuffs(skill: string, target: number): string[] {
  const def = resolveSkill(skill);
  if (!def) throw new Error(`Unbekannter Crafting-Skill: ${skill}`);
  let rest = Math.min(Math.max(0, Math.trunc(target)), def.max);
  if (rest === 0) return [];
  const buffs = [`hst_reset_${def.name}`];
  for (const step of STEPS) {
    if (rest >= step) {
      buffs.push(`hst_add_${def.name}_${step}`);
      rest -= step;
    }
  }
  return buffs;
}

// Progression.GetExpForNextLevel in V3.5: getExpForLevel(Clamp(Level + 1, 0, 60)) mit
// getExpForLevel(L) = (int)(10000 * 1.05^L). Werte aus progression.xml (exp_to_level,
// experience_multiplier, clamp_exp_cost_at_level).
const BASE_EXP = 10000;
const EXP_MULTIPLIER = 1.05;
const CLAMP_LEVEL = 60;

export function xpToNextLevel(level: number): number {
  return Math.trunc(BASE_EXP * EXP_MULTIPLIER ** Math.min(level + 1, CLAMP_LEVEL));
}

export function xpBetween(from: number, to: number): number {
  let sum = 0;
  for (let l = from; l < to; l++) sum += xpToNextLevel(l);
  return sum;
}

// givexp läuft beim Client über AddLevelExp mit useBonus=true: der XP-Multiplikator der Sandbox
// greift (am 18.12.2026 bestätigt, 8 × givexp bei 300 % führten zu Level 300). Die UI rechnet ihn
// heraus und gibt die XP genau einmal.
export function givexpAmount(xpNeeded: number, multiplierPercent: number): number {
  const factor = multiplierPercent > 0 ? multiplierPercent / 100 : 1;
  return Math.max(1, Math.ceil(xpNeeded / factor));
}

export function parseGamePrefNumber(output: string, pref: string): number | null {
  const m = output.match(new RegExp(`GamePref\\.${pref}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`));
  return m ? Number(m[1]) : null;
}

export function buildBuffCommands(record: ProgressRecord, entityId: string): string[] {
  if (!/^\d+$/.test(entityId)) throw new Error(`Ungültige Entity-ID: ${entityId}`);
  const cmds: string[] = [];
  for (const [skill, level] of Object.entries(record.crafting ?? {})) {
    if (!resolveSkill(skill)) continue;
    for (const buff of restoreBuffs(skill, level)) cmds.push(`buffplayer ${entityId} ${buff}`);
  }
  return cmds;
}
