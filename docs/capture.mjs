import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(here, "..", "app", "dist");
const shotsDir = path.join(here, "shots");
fs.mkdirSync(shotsDir, { recursive: true });

const require = createRequire("D:/code/alphalabs terminal vps/alphalabs-terminal-vps/vps-scraper/package.json");
const puppeteer = require("puppeteer");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wasm": "application/wasm",
  ".json": "application/json",
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  let filePath = path.join(distDir, urlPath === "/" ? "index.html" : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, "index.html");
  }
  const ext = path.extname(filePath);
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
  });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await puppeteer.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  args: ["--no-sandbox", "--force-color-profile=srgb"],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

const errors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("CONSOLE_ERR: " + m.text());
});

await page.goto(baseUrl, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 800));

// 1. Hero & before/after split above the fold
await page.screenshot({ path: path.join(shotsDir, "hero.png") });

// 2. Interactive simulator - Crossing Hit
await page.evaluate(() => {
  const el = document.querySelector(".tabs-bar");
  if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 72);
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: path.join(shotsDir, "simulator-hit.png") });

// 3. Interactive simulator - Underfunded Taker Grief preset
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Underfunded Taker Grief"));
  if (btn) btn.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: path.join(shotsDir, "simulator-grief.png") });

// 4. Live BSC Testnet Desk tab
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Live BSC Testnet Desk"));
  if (btn) btn.click();
});
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: path.join(shotsDir, "live-desk.png") });

// 5. Threat Model & Proof tab
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Threat Model"));
  if (btn) btn.click();
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: path.join(shotsDir, "threat-model.png") });

console.log("Captured 5 screenshots to:", shotsDir);
console.log("Runtime errors:", errors.length);
for (const e of errors) console.log(" ", e);

await browser.close();
server.close();
if (errors.length > 0) process.exit(1);
