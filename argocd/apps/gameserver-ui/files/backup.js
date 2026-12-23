// CronJob gameserver-ui-backup. Wiederholt selbst statt per backoffLimit: Ist die VM
// nach einem Fehlversuch aus, ist das ein verpasstes Backup und kein „nichts zu tun".
const ATTEMPTS = 3;
const RETRY_MS = Number(process.env.RETRY_MS ?? 30_000);

async function backup(attempt) {
  const headers = await login();
  const vm = await request("GET", "/api/vm", { headers });
  if (vm.status !== 200) throw new Error(`VM-Status: HTTP ${vm.status} ${vm.text}`);
  if (JSON.parse(vm.text).vmiPhase !== "Running") {
    if (attempt > 1) throw new Error("VM wurde vor einem erfolgreichen Backup gestoppt");
    return "VM läuft nicht, nichts zu sichern";
  }
  const res = await request("POST", "/api/backups", { headers, timeout: 0 });
  if (res.status !== 200) throw new Error(`Backup: HTTP ${res.status} ${res.text}`);
  return `Backup erstellt: ${JSON.parse(res.text).filename}`;
}

(async () => {
  for (let attempt = 1; ; attempt++) {
    try {
      console.log(await backup(attempt));
      return;
    } catch (err) {
      console.error(`Versuch ${attempt}/${ATTEMPTS}: ${err}`);
      if (attempt === ATTEMPTS) process.exit(1);
      await sleep(RETRY_MS);
    }
  }
})();
