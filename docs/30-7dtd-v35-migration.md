# 7DTD: Umstieg von V2.6 auf V3.5

Der [Gameserver](19-gameserver.md) wechselt von V2.6 (b14) auf V3.5.0 (Stable seit 09.12.2026) und bekommt eine neue
Welt. Der alte Spielstand wird nicht übernommen. Den Fortschritt der Spieler stellt die
[Gameserver-UI](20-gameserver-ui.md) über Telnet wieder her.

## Archiv des V2.6-Stands

Auf dem NAS unter `//jays-ugreen/gameserver-data/archive-v2.6/`:

| Datei | Inhalt |
|---|---|
| `saves-v2.6-2026-12-18T13-01-27.tar.gz` | `/opt/7dtd/data/Saves` (Navezgane/HomeGame), zusätzlich als normales Backup in `backups/` |
| `mods-config-v2.6-2026-12-18T13-01-27.tar.gz` | `/opt/7dtd/mods`, `serverconfig.xml`, `docker-compose.yml` |
| `progress-v2.6.json` | Fortschritt je Spieler, aus den `.ttp`-Dateien gelesen |

## Fortschritt der Spieler (V2.6)

| Spieler | Level | Kills (TitlesSystem) | Höchste Magazin-Stände |
|---|---|---|---|
| jayDee | 79 | 1249 | Erntewerkzeug 100, Werkbänke 75, Fahrzeuge 54, Essen 50 |
| ÜṅdëṙċövëṙSäṅïċ | 77 | 1622 | Essen 100, Werkbänke 75, Pistolen 48, Medizin 48 |
| asmodaeus | 71 | 1262 | Werkbänke 44, Pistolen 41, Klingen 36, Medizin 34 |
| Lew | 61 | 741 | Vorschlaghämmer 70, Medizin 70, Werkbänke 37, Schrotflinten 31 |
| dazzl | 57 | 705 | Medizin 29, Essen 24, Fahrzeuge 21, MGs 18 |

Alle Werte je Spieler (Attribute, Perks, 23 Crafting-Kategorien, Learn-by-Use) stehen in `progress-v2.6.json`.
Gelesen wird das Progression-Format der `.ttp`: Version `03`, Level `uint16`, XP bis zum nächsten Level `int32`,
freie Skillpunkte `uint16`, Anzahl `int32`, danach je Eintrag `01 <len> <name> <level:byte> <int32>`.

## Mods

Stand der Recherche: 18.12.2026. „V3.5“ heißt, eine Version für V3.5 ist veröffentlicht. „V3.x“ heißt, eine
V3-Version existiert, der Test gegen 3.5 steht noch aus.

### Eigene Mods

| Mod | Art | Angriffspunkte in V3.5 | Bewertung |
|---|---|---|---|
| [CategorySorter](https://github.com/Jaydee94/7d2d-chest-organizer) 1.1.1.0 | DLL | Harmony auf `GameManager.TEUnlockServer` | neu bauen, Ziel prüfen |
| [TitlesSystem](https://github.com/Jaydee94/7d2d-titles-system) 1.1.0 | DLL | Harmony auf `EntityAlive.Kill`, eigene Chat-Befehle | neu bauen, Ziel prüfen; Rangdaten liegen pro Welt in `Saves/<Welt>/<Spiel>/TitlesSystem/` |
| [AutomatedWaterBarrel](https://github.com/Jaydee94/7d2d-water-barrel) 1.0.0 | DLL + XML | Harmony auf `TileEntityCollector.HandleUpdate`, XPath auf `cntDewCollector` | neu bauen, Block-Namen prüfen |
| [EasyHoney](https://github.com/Jaydee94/7d2d-easy-honey) 1.0.1 | XML | `treeStump`, `treeStumpPOI`, Lootgruppen `groupCupboard`, `groupGarbage` u. a. | XPath gegen die V3.5-XMLs prüfen |
| [SnapBounty](https://github.com/Jaydee94/7d2d-snap-bounty) | DLL + XML | `GameManager.SetBlocksRPC`, `TileEntityWorkstation.AddCraftComplete` | nicht installiert, nur bei Bedarf |

DLL-Mods aus V2.6 laden in V3 nicht. Sie werden gegen das publizierte `Assembly-CSharp.dll` von V3.5 neu gebaut,
Harmony bringt das Spiel über `0_TFP_Harmony` mit. Fehlt ein Patch-Ziel, steht ein Harmony-Fehler im Log. Die
`csproj`-Dateien referenzieren `Assembly-CSharp-firstpass.dll` und `LogLibrary.dll`. Ob es die in V3.5 noch gibt,
klärt der erste Build.

`zcpm-zombieland` ist die Beschreibungsseite des Servers und kein Mod.

### Fremd-Mods

| Mod (V2.6-Version) | Seite | Ergebnis |
|---|---|---|
| AGF HUDPlus 5.3.0 | client + server | V3.5: [AGF HUD Plus V3.5](https://www.nexusmods.com/7daystodie/mods/870) |
| AGF Backpack 120 1.2.1 | client + server | V3.x: [BackpackPlus 119 Slots](https://www.nexusmods.com/7daystodie/mods/11301) |
| zzRandomAffixesMod (RAM) 0.6.0 | client + server | V3.5: [RAM (3.5)](https://www.nexusmods.com/7daystodie/mods/9567) |
| CraftFromContainers 1.8.0 | client + server | V3.x: [aedenthorn 2.1.0 für 3.3](https://www.nexusmods.com/7daystodie/mods/2196); serverseitige Alternative mit EAC: [xDarksides Server Side Edition](https://www.nexusmods.com/7daystodie/mods/13922) (3.4) |
| khzmusik Quality of Life 2.0.1.2 | server | V3.x: [3.0.1.0](https://www.nexusmods.com/7daystodie/mods/10058) |
| HybridLearnByUse 1.0.0.1 | server | V3.x: [3.0-Update, getestet mit 3.3](https://community.thefunpimps.com/threads/hybrid-learn-by-use-action-skills-xml-modlet.35052/) |
| KitsuneFuelSaver 1.0.0 | server | V3.x: [v1.1.0 für 3.0](https://github.com/Kitsune-Den/KitsuneFuelSaver) |
| KitsuneKitchen 1.0.0 | server | V3.x: [v1.5.1 für 3.0 bis 3.3](https://github.com/Kitsune-Den/KitsuneKitchen7D/releases/tag/v1.5.1) |
| AEC Vehicles Serverside Megapack 2.6.0 | server | V3.x: [3.0.1 bzw. 3.1.0](https://www.nexusmods.com/7daystodie/mods/10646) |
| WMMStopBikesFallingOver 2.5.23.2 | server | V3.x: [Kickstand V3.0 b259](https://www.nexusmods.com/7daystodie/mods/9312) |
| Snufkin Autominer 1.2 | server | V3.x: [Autominer Mod V3](https://7daystodiemods.com/mods/autominer-mod-v3) (Port von Ja Piotr) |
| EurekaLootableZombieCorpse 0.35.7 | server | V3.x: [Eurekas V3-Version](https://7daystodiemods.com/mods/eurekas-lootable-zombie); in V2.6 lagen BONUS und NOBONUS parallel, geladen wurde nur eine |
| KHV2-HPBars 2.0.0.0 | server | entfällt: [„unneeded in 3.0“](https://www.nexusmods.com/7daystodie/mods/8063), Vanilla kann das |
| DMChatTeleport 1.0.7 | server | kein V3: [nicht mehr gepflegt](https://www.nexusmods.com/7daystodie/mods/9089), letzter Stand V2.5. Starter-Kits übernimmt die UI (siehe unten), Teleport bei Bedarf über [Kitsune Server Side Starter Kit](https://github.com/Kitsune-Den/KitsuneServerSideStarterKit) prüfen |
| PlayersUltimateAbilities 1.0.0 | server | unklar: [Nexus 10181](https://www.nexusmods.com/7daystodie/mods/10181) nennt V2 und „3.4“ widersprüchlich, im Test prüfen |
| Better loot 1.1 (Black Wolf) | server | unklar: keine V3-Seite gefunden |
| noSkills_StackSizeLarge 1.0 | server | kein V3 gefunden, Ersatz: [FullStack](https://www.nexusmods.com/7daystodie/mods/8851) (V3, EAC-kompatibel) |
| High Voltage Electric Bullets 1.0 | server | unklar: keine V3-Seite gefunden |
| Fluffy Panda Craftable Candy | server | unklar: [Mod-Seite](https://7daystodiemods.com/mods/fluffy-panda-craftable-candy) ohne Versionsangabe |
| Xample_MarkersMod, TFP_* | Stock | kommen mit V3.5 neu aus `serverfiles/Mods` |

„Client + server“ heißt, die Spieler müssen den Mod auch lokal installieren. Alle anderen laufen nur auf dem Server.

## Fortschritt in der neuen Welt

Vanilla-Konsolenbefehle (in V2.6 vorhanden, in V3.5 zu prüfen):

| Befehl | Zweck |
|---|---|
| `givexp <spieler> <xp>` | XP vergeben, das Level folgt daraus, Skillpunkte gibt es pro Level dazu |
| `give <spieler> <item> <anzahl> [qualität]` | Items und Magazine vor den Spieler legen |
| `cvar set -p <spieler> <cvar> <wert>` | CVars setzen |
| `buffplayer <spieler> <buff>` | Buffs vergeben |

Ein Befehl, der Crafting-Stände direkt setzt oder eine gefüllte Kiste an Koordinaten platziert, fehlt in Vanilla.
Beides deckt ein kleiner eigener Server-Mod ab, den die UI per Telnet aufruft.
