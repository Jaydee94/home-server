# Eufy Mega Security (eufyCam C37)

Die eufyCam C37 (T814XS, Solar-Variante, Mega-Typ 10039) hängt ohne HomeBase direkt im WLAN. Home Assistant bindet sie über [Eufy Mega Security](https://github.com/mscodemonkey/eufy-mega-security) an. Das Projekt besteht aus zwei Teilen, die immer dieselbe Version haben müssen:

1. **Gateway** (Node.js, dieses Chart): meldet sich mit einem Eufy-Gastkonto an, empfängt Push-Events und holt Snapshots und Live-Video über Eufys PPCS-Protokoll von der Kamera.
2. **Integration** `eufy_event_gateway` (Init-Container in [`home-assistant/values.yaml`](../argocd/apps/home-assistant/values.yaml)): macht daraus Kamera-, Binary-Sensor- und Sensor-Entitäten und holt Daten per REST und SSE vom Gateway.

| | |
|---|---|
| Namespace | `eufy-mega-security` |
| Quelle | [`argocd/apps/eufy-mega-security/`](../argocd/apps/eufy-mega-security/) |
| Image | `ghcr.io/jaydee94/eufy-mega-security-gateway:<version>`, gebaut von [`.github/workflows/eufy-gateway.yml`](../.github/workflows/eufy-gateway.yml) |
| Gateway (Login-Seite für CAPTCHA/E-Mail-Code) | http://192.168.178.127:3218, nur LAN und Tailnet |
| Cluster-intern (URL für HA) | `http://eufy-mega-security.eufy-mega-security.svc.cluster.local:3218` |
| Daten | PVC `eufy-mega-security-data` (1Gi, local-path): Eufy-Session, API-Token, Snapshots |

## Was funktioniert

Laut Upstream-Gerätekatalog (`device_catalogue/devices/t814x-eufycam-c37.yaml`) und README sind für die Solar-Variante ohne HomeBase bestätigt: Erkennung, Personen-Events, frische Snapshots und Live-Video. Die experimentellen Kamera-Steuerungen (AI-Tracking, Spotlight, Schwenken) gelten nur für T814X/Typ 10037 mit Eigentümer-Konto und sind hier nicht verfügbar.

Upstream ist jung (erste Tests September 2026, mehrere Releases pro Tag) und schreibt selbst, es solle nicht das einzige Sicherheitssystem sein.

## Architektur

```text
eufy-mega-security (Deployment, hostNetwork, Recreate)
 ├─ /data                 <- PVC eufy-mega-security-data
 └─ /data/options.json    <- SealedSecret eufy-mega-security-options (subPath, read-only)
        │  UDP-Broadcast + Eufy-Rendezvous (UDP 32100) -> Kamera im LAN
        │  HTTPS / Push -> Eufy-Cloud
        ▼
Service eufy-mega-security:3218 (Endpoint = Node-IP)
        ▲  REST + SSE (/api/events), Stream-URLs mit Bearer-Token
home-assistant-0 (Integration eufy_event_gateway)
```

**Warum `hostNetwork`:** PPCS sucht die Kamera per UDP-Broadcast im LAN und über Eufys Rendezvous-Server. Aus dem Pod-Netz (Flannel mit NAT) erreicht kein Broadcast das LAN. Upstream setzt im HA-App deshalb ebenfalls `host_network: true`. Folgen:

- Port 3218 ist auf dem Node offen. UFW lässt nur LAN, Tailnet und das Pod-Netz durch ([`common`-Rolle](../ansible/roles/common/tasks/main.yml)).
- NetworkPolicies greifen für diesen Pod nicht. Die API verlangt den Bearer-Token; ohne Token startet das Gateway auf `0.0.0.0` gar nicht. Die Login-Seite `/` ist ohne Token erreichbar, sie nimmt nur CAPTCHA-Antworten und E-Mail-Codes an.
- `strategy: Recreate`: Zwei Pods können Port 3218 nicht gleichzeitig binden, ein RollingUpdate bliebe hängen.

## Einrichtung

### 1. Eufy-Gastkonto

1. In der Eufy-App ein zweites Konto anlegen (eigene E-Mail-Adresse). Nicht das Konto verwenden, mit dem die App angemeldet ist: gleichzeitige Sitzungen stören sich.
2. Mit dem Hauptkonto die Kamera für das Gastkonto freigeben.
3. Mit dem Gastkonto einmal in der App anmelden und prüfen, dass die Kamera sichtbar ist.
4. Push-Benachrichtigungen der Kamera eingeschaltet lassen: Ohne sie gibt es keine Events, das Gateway hat keinen lokalen Event-Weg.

### 2. Zugangsdaten sealen

Die Zugangsdaten landen als eine JSON-Datei im Secret, weil das Upstream-Startskript genau `/data/options.json` liest. `country` ist das Land, mit dem das Gastkonto registriert wurde. Auf einem Rechner mit `kubeseal`, `jq` und Cluster-Zugriff:

```bash
read -rp 'Eufy-Gastkonto (E-Mail): ' EUFY_USER
read -rsp 'Passwort: ' EUFY_PASS; echo
jq -nc --arg u "$EUFY_USER" --arg p "$EUFY_PASS" '{username: $u, password: $p, country: "DE"}' \
  | kubeseal --raw --namespace eufy-mega-security --name eufy-mega-security-options \
      --controller-name sealed-secrets-controller --controller-namespace sealed-secrets \
      --from-file=/dev/stdin
unset EUFY_USER EUFY_PASS
```

Die Ausgabe als `sealedSecret.encryptedOptions` in [`values.yaml`](../argocd/apps/eufy-mega-security/values.yaml) eintragen, PR öffnen, mergen. Erst dann rendert das Chart SealedSecret, PVC und Deployment. Vorher besteht die App nur aus dem Service.

Weitere Optionen des Upstream-Apps (z. B. `verification_code`, `experimental_*`) gehören in dasselbe JSON, die Namen stehen in `eufy_event_gateway/config.yaml` upstream. Nach dem erneuten Sealen den Pod neu starten, `subPath`-Mounts folgen Secret-Änderungen nicht.

### 3. Image

Der Workflow `eufy-gateway` baut beim Merge das Image für die gepinnte Version. ArgoCD ist oft schneller: Der Pod steht dann ein paar Minuten in `ImagePullBackOff` und startet, sobald der Push fertig ist. Das Paket erbt die Sichtbarkeit dieses (öffentlichen) Repos; ist der Pull trotzdem `unauthorized`, unter GitHub > Packages > `eufy-mega-security-gateway` > Package settings die Sichtbarkeit auf Public stellen.

### 4. Anmeldung bei Eufy

```bash
sudo kubectl -n eufy-mega-security logs deploy/eufy-mega-security -f
```

Erwartet ist `event=connection_connected`. Fordert Eufy ein CAPTCHA oder einen sechsstelligen E-Mail-Code an, http://192.168.178.127:3218 öffnen und dort eingeben, ohne den Pod neu zu starten. Die Session bleibt im PVC, spätere Neustarts melden sich nicht erneut an.

### 5. Integration in Home Assistant

Die Integration installiert der Init-Container `install-eufy-mega-security` beim nächsten Start von `home-assistant-0`. Danach:

```bash
sudo kubectl -n eufy-mega-security exec deploy/eufy-mega-security -- cat /data/api_token; echo
```

In HA unter Einstellungen > Geräte & Dienste > Integration hinzufügen > **Eufy Mega Security**:

- URL: `http://eufy-mega-security.eufy-mega-security.svc.cluster.local:3218`
- API-Token: Ausgabe von oben

Supervisor-Discovery gibt es im Cluster nicht, die Integration wird immer von Hand verbunden. Token und URL liegen danach nur in `/config/.storage`.

### 6. Prüfen

1. Die Kamera erscheint als Gerät mit Kamera-, Bewegungs- und Personen-Entitäten.
2. Vor die Kamera treten: `binary_sensor.<kamera>_person` geht für einige Sekunden auf `on`.
3. Aktion `eufy_event_gateway.capture_snapshot` auf die Kamera-Entität: liefert ein frisches Bild.
4. Live-Bild öffnen, schließen, erneut öffnen.

Kommen Events, aber kein Snapshot und kein Live-Bild, liegt es fast immer an PPCS: Kamera nicht im selben LAN, Gateway nicht im Host-Netz oder Kamera schläft. Im Log nach `PpcsLookupTimeoutError` oder `first_frame_timeout` suchen.

## Betrieb

```bash
sudo kubectl -n eufy-mega-security get pods -o wide
sudo kubectl -n eufy-mega-security logs deploy/eufy-mega-security --tail=100
# installierte Integrationsversion
sudo kubectl -n home-assistant exec home-assistant-0 -- cat /config/.extension-versions/eufy_event_gateway
```

- **Akku:** Jeder Snapshot und jedes Live-Bild weckt die Solar-Kamera. Keine zyklischen Snapshots in Automationen.
- **Logs** enthalten keine Passwörter, aber Kontodetails können vorkommen. In GitHub-Issues upstream nur die angefragten Zeilen posten.

## Updates

Renovate fasst Gateway-Image und Integration in einem wöchentlichen PR `eufy-mega-security` zusammen, ohne Automerge. Der Workflow `eufy-gateway` schlägt fehl, wenn beide Versionen auseinanderlaufen. Nach dem Merge:

1. Workflow `eufy-gateway` abwarten (Image-Push).
2. Gateway-Pod läuft mit der neuen Version (`kubectl -n eufy-mega-security get pods`).
3. HA vollständig neu starten, damit der Init-Container die neue Integration installiert und HA sie lädt: `sudo kubectl -n home-assistant rollout restart statefulset/home-assistant`.

Ein Rollback ist ein Revert des PRs. Das ältere Image liegt weiter in GHCR, ein bestehender Tag wird nie neu gebaut.

## Fallstricke

- Kein fertiges Upstream-Image: Ohne den Workflow gibt es kein Gateway. Ein neuer Upstream-Tag, dessen Dockerfile nicht baut, fällt im PR-Build auf.
- `hostNetwork` und `Recreate` gehören zusammen, siehe oben.
- Der Init-Container lädt `archive/refs/tags/v<version>.tar.gz`. Upstream hat Tags, aber keine GitHub-Releases; Renovate nutzt deshalb `github-tags`.
- Gateway neu installiert oder PVC verloren: neuer API-Token, in HA unter der Integration „Neu konfigurieren“ eintragen.
