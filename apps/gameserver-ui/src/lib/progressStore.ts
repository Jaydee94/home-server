import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { ProgressRecord } from "@/lib/progress";

// Liegt auf dem NAS-Mount: der V2.6-Export und der Restore-Status je Spieler.
export interface RestoreInfo {
  at: string;
  level: number;
  buffs: number;
}

function readJson(file: string): unknown {
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf8"));
}

export function loadProgress(file: string): Record<string, ProgressRecord> {
  const raw = readJson(file) as Record<string, Partial<ProgressRecord>>;
  const out: Record<string, ProgressRecord> = {};
  for (const [eosId, r] of Object.entries(raw ?? {})) {
    if (!/^EOS_[0-9a-fA-F]+$/.test(eosId)) continue;
    if (typeof r?.name !== "string" || typeof r?.level !== "number") continue;
    const crafting: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.crafting ?? {})) if (typeof v === "number") crafting[k] = v;
    out[eosId] = { name: r.name, level: r.level, crafting };
  }
  return out;
}

export function loadRestored(file: string): Record<string, RestoreInfo> {
  return readJson(file) as Record<string, RestoreInfo>;
}

export function markRestored(file: string, eosId: string, info: RestoreInfo): void {
  const all = loadRestored(file);
  all[eosId] = info;
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(all, null, 2));
  renameSync(tmp, file);
}
