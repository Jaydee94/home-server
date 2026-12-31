# Tapsi

Mini-Spiele für Kinder ab 3 Jahren im Browser, gemacht für das iPad.

| | |
|---|---|
| URL | http://tapsi.homeserver |
| Namespace | `tapsi` |
| Quelle | [`argocd/apps/tapsi/`](../argocd/apps/tapsi/) (Wrapper-Chart, Werte unter `tapsi:`) |
| Chart | `oci://ghcr.io/jaydee94/charts/tapsi` 1.0.0, Code: [Jaydee94/tapsi](https://github.com/Jaydee94/tapsi) |

## Aufbau

```text
iPad ──→ Traefik (Ingress tapsi.homeserver) ──→ tapsi Pod :8080 ──→ tapsi-postgres-0 (PVC local-path 1Gi)
```

Es gibt keinen Login, wer im LAN oder Tailnet ist, kann spielen. Postgres speichert nur die Sterne. Fällt es aus,
läuft das Spiel weiter und reicht die Sterne später nach. Die NetworkPolicy `tapsi-namespace-isolation` lässt nur den
eigenen Namespace und Traefik zu ([NetworkPolicies](23-network-policies.md)).

## GHCR-Pakete

ArgoCD, der Cluster, Renovate und die CI laden Chart und Image ohne Login. Die Pakete `tapsi` und `charts/tapsi`
müssen auf GHCR deshalb öffentlich sein, auch wenn das Repository privat ist.

## Postgres-Passwort

Das SealedSecret `tapsi-postgres` hat den Key `password`. Der Wert entsteht auf dem Server in einer Pipe:

```bash
ssh -i ~/.ssh/id_ed25519 jaydee@192.168.178.127 \
  'openssl rand -hex 24 | tr -d "\n" | sudo kubeseal --raw --namespace tapsi --name tapsi-postgres \
     --controller-name sealed-secrets-controller --controller-namespace sealed-secrets --from-file=/dev/stdin'
```

Die Ausgabe kommt in `values.yaml` unter `sealedSecret.encryptedPassword`. Solange der Wert leer ist, bricht das
Rendern ab. Postgres liest das Passwort nur beim ersten Start. Ein neues muss zusätzlich per
`\password tapsi` in `psql` gesetzt werden.

## Betrieb

- Renovate hebt die Chart-Version in `Chart.yaml` per PR an.
- Das restic-Backup sichert das Volume nur auf Dateiebene, einen Datenbank-Dump gibt es nicht ([Backup](26-backup.md)).
