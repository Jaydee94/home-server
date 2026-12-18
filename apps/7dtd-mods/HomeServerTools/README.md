# HomeServerTools

Serverseitiger 7DTD-Mod (V3.5) für den Home-Server. Spieler brauchen nichts zu installieren.

| Teil | Zweck |
|---|---|
| Konsolenbefehl `sandboxinfo` | listet jede Sandbox-Option mit Index, aktuellem Wert-Index und Werteliste, Format `SBX\|index\|name\|wertindex\|wert\|liste` |
| `Config/buffs.xml` | versteckte Restore-Buffs: `hst_reset_<skill>` setzt einen Crafting-Skill auf 0, `hst_add_<skill>_<n>` addiert n Level (n = 1 … 64) |

Die Gameserver-UI nutzt die Buffs für „Fortschritt übernehmen“ ([Umstieg auf V3.5](../../../docs/30-7dtd-v35-migration.md)).

## Bauen

```bash
dotnet build -c Release -p:ManagedDir=<serverfiles>/7DaysToDieServer_Data/Managed
python3 tools/gen_buffs.py <serverfiles>/Data/Config/progression.xml > Config/buffs.xml   # nach Spiel-Updates
```

Ins Mods-Verzeichnis gehören `HomeServerTools.dll`, `ModInfo.xml` und `Config/`.
