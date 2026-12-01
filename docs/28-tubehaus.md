# TubeHaus

[TubeHaus](https://github.com/biolend83/tubehaus) ist ein selbst gehosteter YouTube-Client (AGPL-3.0, unabhängig von Google). Erreichbar unter http://tubehaus.homeserver.

## Aufbau

Ein Pod (`argocd/apps/tubehaus`) mit zwei Containern, beide auf dieselbe Version gepinnt (`appVersion` in `Chart.yaml`):

| Container | Image | Aufgabe |
|---|---|---|
| `server` | `ghcr.io/biolend83/tubehaus` | API, YouTube-Engine, Bibliothek, Streams (Port 3010) |
| `web` | `ghcr.io/biolend83/tubehaus-web` | Web-App und Caddy davor (Port 8080), fragt für jede Anfrage den Server, wer hinein darf |

Der Ingress (Traefik) und der Service zeigen auf den `web`-Container, Caddy erreicht den Server über `127.0.0.1:3010`. Der Server bindet nur an `127.0.0.1` (`HT_BIND`) und ist darum nicht über die Pod-IP erreichbar, sodass niemand Caddys Anmeldeprüfung umgehen kann. Einen `containerPort` setzt das Chart nicht, er wäre aber ohnehin nur Metadaten. Seine Probes laufen deshalb per `exec`, die Readiness-Probe des Pods geht über Caddy. Das PVC `tubehaus-data` (10 Gi, `local-path`) liegt unter `/data`: Bibliothek, Einstellungen (`config.json`), Untertitel-Cache, Offline-Speicherungen. Es wird wie alle `local-path`-Volumes vom nächtlichen restic-Backup erfasst ([Backup](26-backup.md)).

Cloudflare WARP ist aus (`HT_WARP=0`): Es bräuchte `NET_ADMIN`, und im Heimnetz braucht YouTube keinen Umweg. Sperrt YouTube die Adresse, `HT_PROXY` auf `host:port` eines eigenen Proxys setzen.

## Erste Einrichtung

Ein neuer Server fragt zuerst nach einem 6-stelligen Setup-Code und dann, wie er genutzt wird (allein, Familie, öffentlich, ohne Anmeldung). Der Code steht im Log:

```bash
kubectl -n tubehaus logs deploy/tubehaus -c server | grep -i -B1 -A1 code
```

Bis die Einrichtung abgeschlossen ist, kann jeder im LAN die Seite öffnen. Der Code verhindert, dass er sie übernimmt. Mit „ohne Anmeldung“ teilen sich alle im Netz eine Bibliothek, die Wahl „nur ich“ oder „Familie“ ist sicherer. Alles Weitere steht unter **Einstellungen → Server settings**; ein in `values.yaml` unter `env:` gesetzter Wert hat Vorrang vor dieser Seite.

## Updates

Beide Image-Tags und `appVersion` gemeinsam erhöhen, in einem PR. Die Tags heißen `X.Y.Z` ohne `v` (`latest` wird bewusst nicht verwendet). Der Pod nutzt `Recreate`, weil das PVC `ReadWriteOnce` ist: Beim Update gibt es kurz keine Instanz.
