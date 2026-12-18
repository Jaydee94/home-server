import { describe, it, expect } from "vitest";
import { CONFIG_SCHEMA, CATEGORIES, type FieldDef } from "@/lib/configSchema";

const TYPES = ["text", "password", "int", "float", "bool", "enum", "world"];

// Properties der mitgelieferten sdtdserver.xml von V3.5.0 (b16), ohne auskommentierte.
const V35_PROPERTIES = ["ServerName", "ServerDescription", "ServerWebsiteURL", "ServerPassword", "ServerLoginConfirmationText", "Region", "Language", "ServerPort", "ServerVisibility", "ServerDisabledNetworkProtocols", "ServerMaxWorldTransferSpeedKiBs", "ServerMaxPlayerCount", "ServerReservedSlots", "ServerReservedSlotsPermission", "ServerAdminSlots", "ServerAdminSlotsPermission", "WebDashboardEnabled", "WebDashboardPort", "WebDashboardUrl", "EnableMapRendering", "TelnetEnabled", "TelnetPort", "TelnetPassword", "TelnetFailedLoginLimit", "TelnetFailedLoginsBlocktime", "TerminalWindowEnabled", "AdminFileName", "ServerAllowCrossplay", "EACEnabled", "IgnoreEOSSanctions", "HideCommandExecutionLog", "MaxUncoveredMapChunksPerPlayer", "PersistentPlayerProfiles", "MaxChunkAge", "SaveDataLimit", "GameWorld", "WorldGenSeed", "WorldGenSize", "GameName", "GameMode", "PlayerSafeZoneLevel", "PlayerSafeZoneHours", "BuildCreate", "BedrollDeadZoneSize", "BedrollExpiryTime", "AllowSpawnNearFriend", "CameraRestrictionMode", "MaxSpawnedZombies", "MaxSpawnedAnimals", "ServerMaxAllowedViewDistance", "MaxQueuedMeshLayers", "PartySharedKillRange", "PlayerKillingMode", "LandClaimCount", "LandClaimSize", "LandClaimDeadZone", "LandClaimExpiryTime", "LandClaimDecayMode", "LandClaimOnlineDurabilityModifier", "LandClaimOfflineDurabilityModifier", "LandClaimOfflineDelay", "DynamicMeshEnabled", "DynamicMeshLandClaimOnly", "DynamicMeshLandClaimBuffer", "DynamicMeshMaxItemCache", "TwitchServerPermission", "TwitchBloodMoonAllowed", "SandboxCode"];

describe("CONFIG_SCHEMA (V3.5)", () => {
  it("enthält nur Properties, die es in V3.5 gibt", () => {
    const extra = CONFIG_SCHEMA.map((f) => f.name).filter((n) => !V35_PROPERTIES.includes(n));
    expect(extra).toEqual([]);
  });

  it("deckt alle V3.5-Properties ab", () => {
    const names = new Set(CONFIG_SCHEMA.map((f) => f.name));
    expect(V35_PROPERTIES.filter((n) => !names.has(n))).toEqual([]);
  });
});

describe("CONFIG_SCHEMA", () => {
  it("hat für jede Property vollständige, valide Metadaten", () => {
    for (const f of CONFIG_SCHEMA) {
      expect(f.name, `name fehlt`).toBeTruthy();
      expect(f.label, `label fehlt bei ${f.name}`).toBeTruthy();
      expect(f.description, `description fehlt bei ${f.name}`).toBeTruthy();
      expect(TYPES, `ungültiger type bei ${f.name}`).toContain(f.type);
      expect(CATEGORIES, `unbekannte category bei ${f.name}`).toContain(f.category);
      expect(typeof f.default, `default fehlt bei ${f.name}`).toBe("string");
    }
  });

  it("keine doppelten Property-Namen", () => {
    const names = CONFIG_SCHEMA.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("enum-Felder haben nicht-leere Optionen", () => {
    for (const f of CONFIG_SCHEMA.filter((f) => f.type === "enum")) {
      expect(f.options && f.options.length > 0, `options fehlen bei ${f.name}`).toBe(true);
    }
  });

  it("Slider-Felder haben min und max", () => {
    for (const f of CONFIG_SCHEMA.filter((f) => f.slider)) {
      expect(typeof f.min, `min fehlt bei Slider ${f.name}`).toBe("number");
      expect(typeof f.max, `max fehlt bei Slider ${f.name}`).toBe("number");
    }
  });

  it("deckt die wichtigsten V3.5-Properties typgerecht ab", () => {
    const by = (n: string): FieldDef | undefined => CONFIG_SCHEMA.find((f) => f.name === n);
    expect(by("ServerName")?.type).toBe("text");
    expect(by("ServerPassword")?.type).toBe("password");
    expect(by("GameWorld")?.type).toBe("world");
    expect(by("PlayerKillingMode")?.type).toBe("enum");
    expect(by("EACEnabled")?.type).toBe("bool");
    expect(by("MaxSpawnedZombies")?.type).toBe("int");
    expect(by("SandboxCode")?.type).toBe("text");
    // breite Abdeckung
    expect(CONFIG_SCHEMA.length).toBeGreaterThanOrEqual(60);
  });
});
