import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";

const product = "../../apps/kuwi/public";
if (process.argv[2] !== "export") {
  const require = createRequire(import.meta.url);
  const sqlite = dirname(require.resolve("@sqlite.org/sqlite-wasm/package.json"));
  await mkdir("public/vendor", { recursive: true });
  const worker = await readFile(join(product, "db-worker.js"), "utf8");
  await writeFile("public/db-worker.js", worker.replaceAll("kuwi-product-", "kuwi-next-prototype-"));
  await cp(join(product, "budget-calculations.mjs"), "public/budget-calculations.mjs");
  await cp(join(product, "icon-192.png"), "public/icon-192.png");
  await cp(join(product, "icon-512.png"), "public/icon-512.png");
  await cp(join(sqlite, "dist/index.mjs"), "public/vendor/sqlite3.mjs");
  await cp(join(sqlite, "dist/sqlite3.wasm"), "public/vendor/sqlite3.wasm");
  await writeFile("public/manifest.webmanifest", JSON.stringify({
    name: "Kuwi expense prototype", short_name: "Kuwi demo",
    start_url: "/", display: "standalone", background_color: "#f4f5ee",
    icons: [192, 512].map(size => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
  }));
} else {
  const files = (await readdir("out", { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => "/" + join(entry.parentPath, entry.name).slice(4).replaceAll("\\", "/"));
  const hash = createHash("sha256");
  for (const file of files.sort()) hash.update(await readFile("out" + file));
  await writeFile("out/sw.js", `
const cache = "kuwi-expense-prototype-${hash.digest("hex").slice(0, 12)}";
self.addEventListener("install", event => event.waitUntil(caches.open(cache).then(store => store.addAll(${JSON.stringify(["/", ...files])}))));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith("kuwi-expense-prototype-") && key !== cache) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  if (event.request.method === "GET" && new URL(event.request.url).origin === self.location.origin) {
    event.respondWith(caches.open(cache).then(async store => (await store.match(event.request)) ?? fetch(event.request)));
  }
});
`);
}
