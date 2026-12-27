import type { BackupMeta } from "./backups";

// Nur selbst erzeugte Backups. Von Hand abgelegte Archive haben keinen Zeitstempel im
// Namen, würden als „neueste" sortieren und echte Backups verdrängen.
const OWN_BACKUP = /^backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.tar\.gz$/;

export function backupsToPrune(backups: BackupMeta[], keepN: number): BackupMeta[] {
  if (keepN <= 0) return [];
  const sorted = backups
    .filter((b) => OWN_BACKUP.test(b.filename))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return sorted.slice(keepN);
}
