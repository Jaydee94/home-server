// Zugriff auf die Gameserver-UI, den CronJob-Skripten daneben vorangestellt.
// node:http statt fetch: fetch bricht nach 300 s ohne Antwort-Header ab, ein
// Backup antwortet aber erst, wenn das ganze Archiv auf der NAS liegt.
const http = require("node:http");
const { UI_URL, ADMIN_PASSWORD } = process.env;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function request(method, path, { headers = {}, body = "", timeout = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(UI_URL + path, { method, headers, timeout }, async (res) => {
      try {
        let text = "";
        for await (const chunk of res) text += chunk;
        resolve({ status: res.statusCode, headers: res.headers, text });
      } catch (err) {
        reject(err);
      }
    });
    req.on("timeout", () => req.destroy(new Error(`${method} ${path}: Timeout`)));
    req.on("error", reject);
    req.end(body);
  });
}

async function login() {
  const res = await request("POST", "/api/login", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  if (res.status !== 200) throw new Error(`Login: HTTP ${res.status} ${res.text}`);
  return { Cookie: res.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ") };
}
