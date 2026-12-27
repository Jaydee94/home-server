// Init-Container des CronJobs gameserver-ui-stop: stoppt die VM über die UI und wartet,
// solange dort Backup, Restore oder Neustart die Sperre hält (HTTP 409).
//   Exit 0: gestoppt, oder UI wiederholt nicht nutzbar. Danach setzt der
//           kubectl-Container Halted, die VM geht also auch ohne UI aus.
//   Exit 1: Sperre nach MAX_WAIT_MS noch belegt. Die VM bleibt an, der Job schlägt fehl.
const POLL_MS = Number(process.env.POLL_MS ?? 15_000);
const MAX_WAIT_MS = Number(process.env.MAX_WAIT_MS ?? 2 * 60 * 60_000);
const MAX_ERRORS = 5;

(async () => {
  const deadline = Date.now() + MAX_WAIT_MS;
  let errors = 0;
  let headers = null;
  for (;;) {
    try {
      headers ??= await login();
      const res = await request("POST", "/api/vm", { headers, body: JSON.stringify({ action: "stop" }) });
      if (res.status === 200) {
        console.log("VM über die UI gestoppt");
        return;
      }
      if (res.status !== 409) throw new Error(`Stopp: HTTP ${res.status} ${res.text}`);
      errors = 0;
      console.log(`Warte: ${res.text}`);
    } catch (err) {
      headers = null;
      errors += 1;
      console.error(`Fehler ${errors}/${MAX_ERRORS}: ${err}`);
      if (errors === MAX_ERRORS) {
        console.error("UI nicht nutzbar, kubectl stoppt die VM direkt");
        return;
      }
    }
    if (Date.now() >= deadline) {
      console.error("Sperre ist immer noch belegt, VM bleibt an");
      process.exit(1);
    }
    await sleep(POLL_MS);
  }
})();
