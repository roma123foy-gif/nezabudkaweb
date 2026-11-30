// Статическая сборка для мобильного приложения (Capacitor).
// Серверный маршрут /api/alice внутри приложения не нужен (Алиса работает на сайте),
// поэтому на время сборки он убирается, а потом возвращается на место.
import { execSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";

const api = "app/api";
const hidden = "app/_api_hidden";
let moved = false;
try {
  if (existsSync(api)) {
    renameSync(api, hidden);
    moved = true;
  }
  execSync("npx next build", {
    stdio: "inherit",
    env: { ...process.env, STATIC_EXPORT: "1" },
  });
  console.log("\nГотово: статический сайт в папке out/");
} finally {
  if (moved) renameSync(hidden, api);
}
