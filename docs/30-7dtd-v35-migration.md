# 7DTD: Umstieg von V2.6 auf V3.5

Der [Gameserver](19-gameserver.md) läuft seit dem 18.12.2026 mit V3.5.0 (b16) in einer neuen RWG-Welt („Old Dodixi
County“, Seed `ZCPM-V35`, 6144). Der V2.6-Spielstand ist archiviert. Den Fortschritt der Spieler stellt die
[Gameserver-UI](20-gameserver-ui.md) auf der Seite Spieler wieder her.

## Archiv des V2.6-Stands

Auf dem NAS unter `//jays-ugreen/gameserver-data/archive-v2.6/`:

| Datei | Inhalt |
|---|---|
| `saves-v2.6-2026-12-18T13-01-27.tar.gz` | `/opt/7dtd/data/Saves` (Navezgane/HomeGame), zusätzlich als normales Backup in `backups/` |
| `mods-config-v2.6-2026-12-18T13-01-27.tar.gz` | `/opt/7dtd/mods`, `serverconfig.xml`, `docker-compose.yml` |
| `progress-v2.6.json` | Fortschritt je Spieler, aus den `.ttp`-Dateien gelesen; Quelle für die Restore-Funktion |

Das NAS-Archiv ist die einzige Kopie. Die Kopie in der VM (`/opt/7dtd/old-v2.6/`) ist seit dem 18.12.2026 gelöscht.

## Fortschritt übernehmen

| Spieler | V2.6-Level | Kills (TitlesSystem) | Höchste Magazin-Stände |
|---|---|---|---|
| jayDee | 79 | 1249 | Erntewerkzeug 100, Werkbänke 75, Fahrzeuge 54, Essen 50 |
| ÜṅdëṙċövëṙSäṅïċ | 77 | 1622 | Essen 100, Werkbänke 75, Pistolen 48, Medizin 48 |
| asmodaeus | 71 | 1262 | Werkbänke 44, Pistolen 41, Klingen 36, Medizin 34 |
| Lew | 61 | 741 | Vorschlaghämmer 70, Medizin 70, Werkbänke 37, Schrotflinten 31 |
| dazzl | 57 | 705 | Medizin 29, Essen 24, Fahrzeuge 21, MGs 18 |

Ablauf: Der Spieler loggt sich in der neuen Welt ein, dann in der UI unter Spieler bei ihm auf Übernehmen klicken.
Die UI ordnet ihn über die EOS-ID (`crossid` in `lp`) zu und

1. setzt jeden Crafting-Stand über Buffs des Mods HomeServerTools: `hst_reset_<skill>` auf 0, dann
   `hst_add_<skill>_<n>` in Zweierpotenzen (70 = 64 + 4 + 2), begrenzt auf das V3.5-Maximum,
2. gibt mit `givexp` einmal genau die XP bis zum alten Level. `givexp` läuft beim Client mit Bonus, deshalb rechnet
   die UI den XP-Multiplikator (300 %) heraus. Eine Schleife mit Kontrolle über `lp` geht nicht: `lp` meldet das Level
   eines Remote-Spielers nicht zeitnah. Der erste Test am 18.12.2026 hat so achtmal nachgelegt und Level 300 ergeben,
3. merkt sich den Restore in `progress-restored.json` auf dem NAS. Ein zweiter Lauf über Erneut setzt nur die
   Crafting-Stände und gibt kein XP. Gemerkt wird vor `givexp`, damit ein Verbindungsabbruch kein doppeltes XP
   erlaubt. Fehlen die XP danach, steht der Befehl zum Nachgeben in der Fehlermeldung.

Die Skillpunkte aus den Leveln verteilen die Spieler selbst. Inventar, Kisten und Basen werden nicht übernommen.
Die XP-Kurve stammt aus `Progression.GetExpForNextLevel`: `10000 · 1,05^min(Level + 1, 60)`.

Format der `.ttp`-Progression in V2.6: Version `03`, Level `uint16`, XP bis zum nächsten Level `int32`, freie
Skillpunkte `uint16`, Anzahl `int32`, danach je Eintrag `01 <len> <name> <level:byte> <int32>`.

## Spielregeln (SandboxCode)

V3 kodiert die Spielregeln im `SandboxCode`. Die V2.6-Werte sind so übernommen:

| V2.6-Property | V3.5-Sandbox-Option |
|---|---|
| `GameDifficulty` 1 | Adventurer-Basis: Fernkampf-, Nahkampf-, Block- und Terrainschaden 150 %, eingehender Schaden 75 %, Geruch Joggen |
| `XPMultiplier` 300 | XPMultiplier 300 % |
| `LootAbundance` 200 | GlobalLootCount 200 % |
| `LootRespawnDays` 3 | LootRespawnDays 5 (V3.5 bietet nichts unter 5) |
| `DayNightLength` 80 | DayNightLength 90 (V3.5 bietet 60 oder 90) |
| `DeathPenalty` 0, `DropOnDeath` 3 | keine Strafe, nur Rucksack |
| `ZombieMoveNight` 2 | Rennen |
| `AirDropFrequency` 24 | jeden Tag |
| `StormFreq` 50 | 50 % |
| Mod KHV2-HPBars | ShowHealthBars an |
| Mod noSkills_StackSizeLarge | StackSizeMultiplier 300 % |

Code: `AAAJABJACJADJANBARFASJBAABBDBJCBNCCABCFBCOGCXBDAKGHJ`. Die übrigen V2.6-Werte (Landclaim, Bedroll, Tiere,
Sichtweite, PvP aus) stehen weiter als Properties in der `serverconfig.xml`.

## Mods

### Installiert

| Mod | Version | Quelle |
|---|---|---|
| CategorySorter | 2.0.0.0 | eigener Port, [PR #7](https://github.com/Jaydee94/7d2d-chest-organizer/pull/7) |
| AutomatedWaterBarrel | 2.0.0 | eigener Port, [PR #5](https://github.com/Jaydee94/7d2d-water-barrel/pull/5) |
| TitlesSystem | 1.1.0 | unverändert, neu gegen V3.5 gebaut |
| EasyHoney | 1.0.1 | unverändert, alle Block- und Lootgruppen-Namen gibt es in V3.5 noch |
| HomeServerTools | 1.0.0 | [`apps/7dtd-mods/HomeServerTools`](../apps/7dtd-mods/HomeServerTools/): `sandboxinfo`, Restore-Buffs |
| KitsuneFuelSaver | 1.2.0 | [GitHub](https://github.com/Kitsune-Den/KitsuneFuelSaver) (für V3.4 gebaut) |
| KitsuneKitchen | 1.5.1 | [GitHub](https://github.com/Kitsune-Den/KitsuneKitchen7D) (V3.0 bis V3.3) |
| khzmusik Quality of Life | 3.0.1.0 | [GitLab](https://gitlab.com/karlgiesing/7d2d-3.0-mods) |

Alle laden ohne Fehler oder XPath-Warnungen.

Was der Port der eigenen Mods geändert hat:

- V3.5-Assemblies sind gegen .NET Framework 4.8 gebaut, `net472`-Projekte finden `Assembly-CSharp` nicht mehr.
- Kisten sind `TileEntityComposite` mit Features. `ITileEntityLootable`, `TileEntityLootContainer` und
  `GameManager.TEUnlockServer` fehlen. Inhalt über `GetFeature<TEFeatureStorage>().ItemGrid.items`, Schließen über
  `TEFeatureStorage.OnUnlockedServer(int _unlockingPlayerId, ushort _channel)`.
- `World.GetTileEntity` nimmt nur noch die Position.
- Der Dew Collector hat keine `MinConvertTime`/`MaxConvertTime` mehr, die Zeiten stehen in `OutputTypes`.

### Noch offen (Download braucht ein Nexus-Konto)

| Mod (V2.6) | Seite | Stand |
|---|---|---|
| AGF HUDPlus | client + server | [V3.5](https://www.nexusmods.com/7daystodie/mods/870) |
| AGF Backpack 120 | client + server | [BackpackPlus 119 Slots, V3](https://www.nexusmods.com/7daystodie/mods/11301) |
| RAM Random Affixes | client + server | [V3.5](https://www.nexusmods.com/7daystodie/mods/9567) |
| CraftFromContainers | client + server | [2.1.0 für 3.3](https://www.nexusmods.com/7daystodie/mods/2196); serverseitig mit EAC: [xDarksides](https://www.nexusmods.com/7daystodie/mods/13922) |
| HybridLearnByUse | server | [3.0-Update, getestet mit 3.3](https://community.thefunpimps.com/threads/hybrid-learn-by-use-action-skills-xml-modlet.35052/) |
| AEC Vehicles Megapack | server | [3.1.0](https://www.nexusmods.com/7daystodie/mods/10646) |
| WMMStopBikesFallingOver | server | [Kickstand V3.0](https://www.nexusmods.com/7daystodie/mods/9312) |
| Snufkin Autominer | server | [Autominer Mod V3](https://7daystodiemods.com/mods/autominer-mod-v3) |
| EurekaLootableZombieCorpse | server | [V3-Version](https://7daystodiemods.com/mods/eurekas-lootable-zombie) |

Zips über die Mods-Seite der UI hochladen. Client-Mods müssen alle Spieler auch lokal installieren.

### Entfallen

| Mod | Grund |
|---|---|
| KHV2-HPBars | Vanilla-Option ShowHealthBars |
| noSkills_StackSizeLarge | Vanilla-Option StackSizeMultiplier |
| Better loot | Vanilla-Option GlobalLootCount; keine V3-Version gefunden |
| DMChatTeleport | nicht mehr gepflegt, letzter Stand V2.5 |
| PlayersUltimateAbilities, High Voltage Bullets, Fluffy Panda Candy | keine belegte V3-Version |
| TFP_WebServer, TFP_MapRendering | liefert V3.5 nicht mehr mit |
