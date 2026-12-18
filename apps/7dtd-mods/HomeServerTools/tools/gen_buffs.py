#!/usr/bin/env python3
"""Erzeugt Config/buffs.xml mit den Restore-Buffs aus der progression.xml des Spiels.

Je Crafting-Skill entstehen:
  hst_reset_<skill>      setzt den Skill auf 0
  hst_add_<skill>_<n>    addiert n Level (n = 1, 2, 4, ..., 64)

Die Gameserver-UI setzt einen Zielwert als Reset plus Binärzerlegung um, z. B. 70 = 64 + 4 + 2.
Aufruf: gen_buffs.py <Data/Config/progression.xml> > Config/buffs.xml
"""
import sys
import xml.etree.ElementTree as ET

STEPS = [1, 2, 4, 8, 16, 32, 64]


def buff(name, action):
    return (
        f'    <buff name="{name}" hidden="true" remove_on_death="false">\n'
        f'      <stack_type value="replace"/>\n'
        f'      <duration value="1"/>\n'
        f'      <effect_group>\n'
        f'        {action}\n'
        f'      </effect_group>\n'
        f'    </buff>\n'
    )


def main(path):
    skills = [(e.get("name"), int(e.get("max_level"))) for e in ET.parse(path).getroot().iter("crafting_skill")]
    out = ['<?xml version="1.0" encoding="UTF-8"?>\n',
           "<!-- Generiert von tools/gen_buffs.py, nicht von Hand ändern. -->\n",
           "<configs>\n", '  <append xpath="/buffs">\n']
    for name, max_level in skills:
        out.append(f"    <!-- {name} (max {max_level}) -->\n")
        out.append(buff(f"hst_reset_{name}",
                        f'<triggered_effect trigger="onSelfBuffStart" action="SetProgressionLevel" progression_name="{name}" level="0"/>'))
        for n in STEPS:
            if n > max_level:
                break
            out.append(buff(f"hst_add_{name}_{n}",
                            f'<triggered_effect trigger="onSelfBuffStart" action="AddProgressionLevel" progression_name="{name}" level="{n}"/>'))
    out += ["  </append>\n", "</configs>\n"]
    sys.stdout.write("".join(out))


if __name__ == "__main__":
    main(sys.argv[1])
