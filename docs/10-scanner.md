# Scanner und Paperless-Ingestion

Der Fujitsu-USB-Scanner hängt direkt am Home-Server. Ein Druck auf die Scan-Taste erzeugt ein PDF, das per REST-API in Paperless-NGX auf der UGREEN NAS landet. Jeder Scan meldet Erfolg oder Fehler per [Gotify](11-gotify.md).

| | |
|---|---|
| Rolle | [`ansible/roles/scanner/`](../ansible/roles/scanner/) |
| Make | `make scanner` |
| Konfiguration | [`ansible/group_vars/all.yml`](../ansible/group_vars/all.yml), Abschnitt „Scanner / Paperless Ingestion" |
| Ziel | Paperless-NGX `http://192.168.178.118:8000` ([Rolle `paperless`](../ansible/roles/paperless/README.md)) |

## Ablauf

```text
Scan-Taste ─> scanbd ─> scan_button.sh ─> touch /var/tmp/scanner/scan-pending
scanner-trigger.path ─> scanner-trigger.service ─> scan-trigger.sh
    stoppt scanbd (gibt USB frei), startet scan_to_pdf.sh als saned, startet scanbd neu
scan_to_pdf.sh: scanimage (ADF Duplex, TIFF) ─> mogrify/convert ─> PDF
    ├─ POST /api/documents/post_document/ (Paperless-NGX)
    └─ Gotify-Push (Erfolg/Fehler)
```

Der Fujitsu-ADF liefert jede Seite kopfüber und die Rückseite zuerst. `scan_to_pdf.sh` dreht deshalb alle Seiten um 180° und tauscht die Seitenpaare. Ein anderer Scanner kann eine Anpassung im Skript brauchen.

scanbd hält das USB-Interface exklusiv. Deshalb setzt `scan_button.sh` nur ein Flag, und der eigentliche Scan läuft außerhalb von scanbd in `scanner-trigger.service`.

Die Rolle installiert SANE, scanbd und ImageMagick. Sie legt die Gruppe `scanner` an (mit `saned` als Mitglied) und vergibt das USB-Gerät per udev-Regel an diese Gruppe (`MODE=0660`). scanbd läuft als `saned:scanner` in einer gehärteten systemd-Unit (`ProtectSystem=strict`, `MemoryDenyWriteExecute=true` u. a.). Außerdem gibt die Rolle in `/etc/ImageMagick-7/policy.xml` das Schreiben von PDF und TIFF frei. Jeder Fehler im Skript löst einen Gotify-Push aus, auch ein Scan ohne Seiten. Schlägt nur der Upload fehl (NAS aus, Token ungültig), bleibt das fertige PDF auf dem Server in `/var/lib/scanner/failed`; der Gotify-Push nennt den Pfad. Diese Dateien von Hand in Paperless hochladen und danach löschen, das räumt niemand automatisch auf.

`scanner-healthcheck.timer` prüft stündlich, ob der Scanner am USB hängt, und schreibt das Ergebnis ins Journal. Einen Alert gibt es dafür nicht, weil ein ausgeschalteter Scanner kein Fehler ist.

## Konfiguration

Werte aus `group_vars/all.yml`, sonst Default aus [`defaults/main.yml`](../ansible/roles/scanner/defaults/main.yml):

| Variable | Wert | Zweck |
|---|---|---|
| `scanner_usb_vendor_id` / `scanner_usb_product_id` | `04c5` / `132b` | USB-IDs aus `lsusb \| grep -i fujitsu`. Leere Product-ID bricht die Rolle ab |
| `scanner_paperless_api_url` | `http://192.168.178.118:8000` | Paperless-NGX auf der NAS |
| `scanner_paperless_api_token` | Vault | API-Token aus dem Paperless-Benutzerprofil |
| `scanner_gotify_enabled` / `scanner_gotify_url` / `scanner_gotify_token` | `true` / `http://gotify.homeserver` / Vault | Push-Benachrichtigungen, siehe [Gotify](11-gotify.md) |
| `scanner_resolution_dpi` / `scanner_mode` / `scanner_paper_source` | `300` / `Color` / `ADF Duplex` | Scan-Parameter |
| `scanner_healthcheck_oncalendar` | `hourly` | Intervall des Healthchecks |

Secrets werden mit Vault verschlüsselt und in `group_vars/all.yml` eingefügt:

```bash
ansible-vault encrypt_string '<wert>' --name 'scanner_paperless_api_token'
```

## Betrieb

```bash
make scanner

# Scan-Log live verfolgen (Taste drücken)
sudo journalctl -t scanbd-scan -t scanner-trigger -f

sudo systemctl status scanbd scanner-trigger.path --no-pager
sudo systemctl list-timers scanner-healthcheck.timer
sudo journalctl -t scanner-healthcheck --since today

# Scanner am USB sichtbar? (scanimage -L meldet bei laufendem scanbd BUSY)
lsusb -d 04c5:132b
```

## Fallstricke

- Lehnt ImageMagick die PDF-Erzeugung ab, fehlt der von Ansible verwaltete Block in `/etc/ImageMagick-7/policy.xml`. `make scanner` erneut ausführen.
- USB-Sperre durch scanbd und `SANE_CONFIG_DIR` beim Lauf als `saned`: siehe [gotchas.md](gotchas.md#scanner--sane).

## Siehe auch

- [Gotify](11-gotify.md)
- [Rolle `paperless`](../ansible/roles/paperless/README.md)
