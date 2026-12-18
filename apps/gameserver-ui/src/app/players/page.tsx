"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Table } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/feedback/ToastProvider";
import { useConfirm } from "@/components/feedback/ConfirmProvider";

interface Player { name: string; id: string; level: number; onlineSince: number | null; }

interface OldPlayer {
  eosId: string;
  name: string;
  oldLevel: number;
  craftingSkills: number;
  online: boolean;
  currentLevel: number | null;
  restored: { at: string; level: number } | null;
}

export default function PlayersPage() {
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [oldPlayers, setOldPlayers] = useState<OldPlayer[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  useEffect(() => {
    const load = () =>
      fetch("/api/progress")
        .then((res) => (res.ok ? res.json().then((d) => d.players as OldPlayer[]) : []))
        .then(setOldPlayers)
        .catch(() => setOldPlayers([]));
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  async function restore(p: OldPlayer) {
    const again = !!p.restored;
    const ok = await confirm({
      title: again ? `${p.name} erneut hochstufen?` : `Fortschritt für ${p.name} übernehmen?`,
      body: again
        ? `Die Crafting-Stände werden noch einmal auf den V2.6-Stand gesetzt (auch nach unten). XP gibt es nur, wenn ${p.name} unter Level ${p.oldLevel} liegt.`
        : `${p.name} bekommt Level ${p.oldLevel} (XP per givexp) und die Crafting-Stände aus V2.6. Die Skillpunkte verteilt ${p.name} danach selbst. Dauert bis zu einer halben Minute.`,
      danger: again,
    });
    if (!ok) return;
    setRestoring(p.eosId);
    const r = await fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eosId: p.eosId, force: again }),
    });
    const d = await r.json().catch(() => ({}));
    setRestoring(null);
    toast(r.ok ? "ok" : "error", r.ok ? `${p.name}: Level ${d.level} von ${d.targetLevel}, ${d.buffs} Buffs gesetzt` : (d.error ?? "Fehlgeschlagen"));
    fetch("/api/progress").then((res) => res.json()).then((x) => setOldPlayers(x.players ?? [])).catch(() => {});
  }

  useEffect(() => {
    // State wird nur asynchron (im .then) gesetzt, nie synchron im Effect-Body.
    const load = () =>
      fetch("/api/players")
        .then((res) => (res.ok ? res.json().then((d) => d.players as Player[]) : []))
        .then(setPlayers)
        .catch(() => setPlayers([]));
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  async function broadcast() {
    if (!message.trim()) return;
    setBusy(true);
    const r = await fetch("/api/players", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "broadcast", message }) });
    setBusy(false); setMessage("");
    toast(r.ok ? "ok" : "error", r.ok ? "Nachricht gesendet" : "Senden fehlgeschlagen");
  }

  return (
    <main style={{ display: "grid", gap: "var(--sp-4)" }}>
      <h1 style={{ fontSize: 20 }}>Spieler {players ? `(${players.length})` : ""}</h1>
      <Card>
        {!players ? <Skeleton height={80} /> : players.length === 0 ? <EmptyState>Keine Spieler online</EmptyState> : (
          <Table>
            <thead><tr><th>Name</th><th>Level</th><th>Online seit</th></tr></thead>
            <tbody>{players.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.level}</td>
              <td>{p.onlineSince ? new Date(p.onlineSince).toLocaleTimeString("de-DE") : "—"}</td></tr>)}</tbody>
          </Table>
        )}
      </Card>
      <Card title="Fortschritt aus V2.6 übernehmen">
        <p style={{ marginTop: 0, color: "var(--fg-muted)" }}>
          Setzt Level und Crafting-Stände (Magazine) eines Spielers auf den Stand der alten Welt. Der Spieler muss online sein.
          Inventar und Kisten werden nicht übernommen.
        </p>
        {!oldPlayers ? <Skeleton height={80} /> : oldPlayers.length === 0 ? <EmptyState>Kein V2.6-Export gefunden</EmptyState> : (
          <Table>
            <thead><tr><th>Spieler</th><th>V2.6-Level</th><th>Crafting-Skills</th><th>Jetzt</th><th>Übernommen</th><th></th></tr></thead>
            <tbody>{oldPlayers.map((p) => (
              <tr key={p.eosId}>
                <td>{p.name}</td>
                <td>{p.oldLevel}</td>
                <td>{p.craftingSkills}</td>
                <td>{p.online ? `online, Level ${p.currentLevel}` : "offline"}</td>
                <td>{p.restored ? `${new Date(p.restored.at).toLocaleString("de-DE")} (Level ${p.restored.level})` : "—"}</td>
                <td>
                  <Button variant={p.restored ? "secondary" : "primary"} disabled={!p.online || restoring !== null} onClick={() => restore(p)}>
                    {restoring === p.eosId ? "Läuft…" : p.restored ? "Erneut" : "Übernehmen"}
                  </Button>
                </td>
              </tr>
            ))}</tbody>
          </Table>
        )}
      </Card>
      <Card title="Broadcast an alle Spieler">
        <div style={{ display: "flex", gap: "var(--sp-2)" }}>
          <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Nachricht…"
            style={{ flex: 1, padding: "var(--sp-2) var(--sp-3)", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--fg)" }} />
          <Button variant="primary" disabled={busy || !message.trim()} onClick={broadcast}>📢 Senden</Button>
        </div>
      </Card>
    </main>
  );
}
