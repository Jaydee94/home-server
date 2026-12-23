// Läuft im CronJob gameserver-ui-backup (templates/backup-cronjob.yaml).
// node:http statt fetch: fetch bricht nach 300 s ohne Antwort-Header ab, das
// Backup antwortet aber erst, wenn das ganze Archiv auf der NAS liegt.
const http = require("node:http");
const { UI_URL, ADMIN_PASSWORD } = process.env;

const request = (method, path, headers = {}, body = "") =>
  new Promise((resolve, reject) => {
    const req = http.request(UI_URL + path, { method, headers }, async (res) => {
      try {
        let text = "";
        for await (const chunk of res) text += chunk;
        resolve({ status: res.statusCode, headers: res.headers, text });
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
    req.end(body);
  });

async function main() {
  const login = await request(
    "POST", "/api/login", { "Content-Type": "application/json" },
    JSON.stringify({ password: ADMIN_PASSWORD }),
  );
  if (login.status !== 200) throw new Error(`Login: HTTP ${login.status} ${login.text}`);
  const cookie = login.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");

  const vm = await request("GET", "/api/vm", { Cookie: cookie });
  if (vm.status !== 200) throw new Error(`VM-Status: HTTP ${vm.status} ${vm.text}`);
  if (JSON.parse(vm.text).vmiPhase !== "Running") {
    console.log("VM läuft nicht, nichts zu sichern");
    return;
  }

  const backup = await request("POST", "/api/backups", { Cookie: cookie });
  if (backup.status !== 200) throw new Error(`Backup: HTTP ${backup.status} ${backup.text}`);
  console.log("Backup erstellt:", JSON.parse(backup.text).filename);
}

main().catch((err) => {
  console.error(String(err));
  process.exit(1);
});
