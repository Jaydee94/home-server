import type { SshClient } from "@/lib/ssh";

export interface Player {
  name: string;
  id: string;
  health: number;
  level: number;
  ping: number;
  // EOS-ID (z. B. "EOS_0002…"), bleibt über Welten hinweg gleich.
  crossId?: string;
}

export function parseLp(output: string): Player[] {
  const players: Player[] = [];
  // Format seit 7DTD 2.x: "N. id=X, Name, pos=..., ..., health=H, ..., level=L, ..., ping=P"
  const lineRe = /^\d+\.\s+id=(\d+),\s*(.+?),\s+pos=.+?health=(\d+),.+?level=(\d+),.+?ping=(\d+)/;
  for (const line of output.split("\n")) {
    const m = line.match(lineRe);
    if (m) {
      const cross = line.match(/crossid=(EOS_[0-9a-fA-F]+)/);
      players.push({
        id: m[1],
        name: m[2].trim(),
        health: Number(m[3]),
        level: Number(m[4]),
        ping: Number(m[5]),
        ...(cross ? { crossId: cross[1] } : {}),
      });
    }
  }
  return players;
}

export interface TelnetOptions {
  port: number;
  password: string;
  timeoutMs?: number;
}

// 7DTD-Server-Logzeilen beginnen mit einem ISO-Zeitstempel (z. B.
// "2026-06-12T07:36:07 476.342 INF …"). Echte Befehlsausgaben (Spielerliste,
// "Day 2, 05:53", Config-Werte …) tun das nie. Da der Server sein Log an alle
// Telnet-Clients broadcastet — inkl. der jüngsten History an neu verbundene
// Clients — landet sonst Verbindungs-/Fehler-Rauschen in der Ausgabe.
const SERVER_LOG_LINE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\s/;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Am Zeilenanfang verankert: Chat-Nachrichten landen auch im Log und könnten den Text enthalten.
const markerPattern = (command: string) =>
  `^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\s+\\S+\\s+INF Executing command '${escapeRegExp(command)}' by Telnet`;

// 7DTD protokolliert "… INF Executing command '<cmd>' by Telnet from …" direkt vor
// dem eigentlichen Befehlsergebnis. Alles davor (Verbindungs-Banner ohne Zeitstempel
// wie "… to end session.", Broadcast-History älterer Verbindungen) ist Rauschen und
// wird abgeschnitten; der letzte Marker gewinnt (unsere eigene Ausführung). Fehlt der
// Marker, fällt die Funktion auf reines Log-Filtern zurück.
export function extractCommandOutput(raw: string, command: string): string {
  const marker = new RegExp(markerPattern(command));
  const lines = raw.split("\n");
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (marker.test(lines[i])) { start = i + 1; break; }
  }
  const body = start >= 0 ? lines.slice(start) : lines;
  return body.filter((line) => !SERVER_LOG_LINE.test(line)).join("\n").trim();
}

// saveworld antwortet erst, wenn die Welt geschrieben ist; bei großen Welten dauert das.
const SAVEWORLD_TIMEOUT_MS = 60_000;

export async function telnetCommand(ssh: SshClient, opts: TelnetOptions, command: string): Promise<string> {
  const isSaveworld = command === "saveworld";
  const { port, password, timeoutMs = isSaveworld ? SAVEWORLD_TIMEOUT_MS : 10000 } = opts;
  const { channel, close } = await ssh.forwardOut(port);
  return new Promise((resolve, reject) => {
    let buf = "";
    let authed = false;
    let result: string | null = null;
    let settled = false;
    let markersSeen = 0;

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(outputTimer);
      clearTimeout(exitTimer);
      close();
      fn();
    };
    const timer = setTimeout(() => {
      channel.destroy();
      if (isSaveworld && result === null && markersSeen > 0) {
        console.warn(`[telnet] saveworld ohne "World saved" nach ${timeoutMs} ms — mache weiter`);
        result = extractCommandOutput(buf, command);
      }
      settle(() => (result !== null ? resolve(result) : reject(new Error("Telnet timeout"))));
    }, timeoutMs);
    let outputTimer: ReturnType<typeof setTimeout>;
    let exitTimer: ReturnType<typeof setTimeout>;

    channel.setEncoding("utf8");
    channel.on("data", (chunk: string) => {
      buf += chunk;
      if (!authed && buf.includes("Please enter password:")) {
        channel.write(password + "\r\n");
        buf = "";
        return;
      }
      if (!authed && (buf.includes("Logon successful") || buf.includes("Press 'help'"))) {
        authed = true;
        buf = "";
        channel.write(command + "\r\n");
        return;
      }
      if (authed && result === null) {
        // Fremde Log-Zeilen und Marker aus der History können vor der eigenen Antwort
        // kommen: erst ab dem Marker warten, und mit jedem weiteren Marker neu.
        const markers = buf.match(new RegExp(markerPattern(command), "gm"))?.length ?? 0;
        if (markers === 0 || (markers === markersSeen && !isSaveworld)) return;
        markersSeen = markers;
        if (isSaveworld && !/World saved/i.test(extractCommandOutput(buf, command))) return;
        // Kurz auf den vollständigen Output warten, dann per 7DTD-`exit` sauber
        // abmelden: der Server schließt den Socket selbst und sein Writer-Thread
        // endet ohne den "socket has been shut down"-IOException, den ein abruptes
        // channel.destroy() auslöst.
        clearTimeout(outputTimer);
        outputTimer = setTimeout(() => {
          result = extractCommandOutput(buf, command);
          channel.end("exit\r\n");
          // Fallback, falls der Server nach `exit` nicht zeitnah schließt.
          exitTimer = setTimeout(() => { channel.destroy(); settle(() => resolve(result as string)); }, 1500);
        }, 300);
      }
    });
    channel.on("error", (e) => settle(() => reject(e)));
    channel.on("close", () =>
      settle(() => (result !== null ? resolve(result) : reject(new Error("Telnet closed before response")))),
    );
  });
}

// Schickt mehrere Befehle in einer Telnet-Sitzung, mit Pause dazwischen, und meldet sich
// danach per `exit` ab. Die Ausgaben werden nicht ausgewertet; Rückgabe ist die Anzahl
// gesendeter Befehle. Gedacht für Serien wie buffplayer, bei denen eine eigene Sitzung je
// Befehl zu langsam wäre.
export async function telnetBatch(
  ssh: SshClient,
  opts: TelnetOptions,
  commands: string[],
  delayMs = 150,
): Promise<number> {
  if (commands.some((c) => /[\r\n\x00]/.test(c))) throw new Error("Ungültiger Befehl im Batch");
  const { port, password, timeoutMs = 10000 } = opts;
  const { channel, close } = await ssh.forwardOut(port);
  return new Promise((resolve, reject) => {
    let buf = "";
    let started = false;
    let sent = 0;
    let settled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      close();
      fn();
    };
    // Sicherheitsnetz: Login plus alle Befehle müssen in diese Zeit passen.
    timers.push(setTimeout(() => {
      channel.destroy();
      settle(() => reject(new Error("Telnet timeout")));
    }, timeoutMs + commands.length * delayMs + 2000));

    const sendNext = () => {
      if (sent < commands.length) {
        channel.write(commands[sent] + "\r\n");
        sent++;
        timers.push(setTimeout(sendNext, delayMs));
        return;
      }
      // Kurz warten, damit der Server den letzten Befehl verarbeitet, dann sauber abmelden.
      timers.push(setTimeout(() => {
        channel.end("exit\r\n");
        timers.push(setTimeout(() => { channel.destroy(); settle(() => resolve(sent)); }, 1500));
      }, 500));
    };

    channel.setEncoding("utf8");
    channel.on("data", (chunk: string) => {
      if (started) return;
      buf += chunk;
      if (buf.includes("Please enter password:")) {
        channel.write(password + "\r\n");
        buf = "";
        return;
      }
      if (buf.includes("Logon successful") || buf.includes("Press 'help'")) {
        started = true;
        sendNext();
      }
    });
    channel.on("error", (e) => settle(() => reject(e)));
    channel.on("close", () =>
      settle(() => (started && sent === commands.length ? resolve(sent) : reject(new Error("Telnet closed early")))),
    );
  });
}

export function telnetOptsFromEnv(): TelnetOptions {
  return {
    port: Number(process.env.VM_TELNET_PORT ?? "8081"),
    password: process.env.TELNET_PASSWORD ?? "",
  };
}
