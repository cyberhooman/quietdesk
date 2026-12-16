// Frame-exact 30 fps 1920x1080 renderer for QuietDesk pitch video.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire("D:/code/alphalabs terminal vps/alphalabs-terminal-vps/vps-scraper/package.json");
const puppeteer = require("puppeteer");

const args = process.argv.slice(2);
const jI = args.indexOf("--jobs"), JOBS = jI >= 0 ? +args[jI + 1] : 4;
const kI = args.indexOf("--part"), PART = kI >= 0 ? +args[kI + 1] : -1;
const atI = args.indexOf("--at"), AT = atI >= 0 ? args.slice(atI + 1).filter((a) => !isNaN(+a)).map(Number) : null;

const FPS = 30;
const OUT = path.join(here, "out");
fs.mkdirSync(path.join(OUT, "qa"), { recursive: true });

if (JOBS > 1 && PART < 0 && !AT) {
  const t0 = Date.now();
  const kids = [];
  for (let k = 0; k < JOBS; k++) {
    kids.push(
      new Promise((r) =>
        spawn(process.execPath, [fileURLToPath(import.meta.url), "--jobs", String(JOBS), "--part", String(k)], {
          stdio: "inherit",
        }).on("close", r),
      ),
    );
  }
  const codes = await Promise.all(kids);
  if (codes.some((c) => c !== 0)) {
    console.error("part failed", codes);
    process.exit(1);
  }
  const list = path.join(OUT, "parts.txt");
  fs.writeFileSync(list, [...Array(JOBS).keys()].map((k) => `file 'index_silent_p${k}.mp4'`).join("\n"));
  await new Promise((r) =>
    spawn(
      "ffmpeg",
      ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", path.join(OUT, "index_silent.mp4")],
      { stdio: "inherit" },
    ).on("close", r),
  );
  console.log("Joined", JOBS, "parts in", ((Date.now() - t0) / 1000).toFixed(1), "s");
  process.exit(0);
}

const browser = await puppeteer.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  args: ["--no-sandbox", "--allow-file-access-from-files", "--hide-scrollbars", "--force-color-profile=srgb"],
});

const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(here, "index.html")).href, { waitUntil: "networkidle0" });
await page.waitForFunction("window.READY === true", { timeout: 60000 });
const dur = await page.evaluate("window.DURATION");
if (PART <= 0) {
  fs.writeFileSync(path.join(OUT, "index_cues.json"), JSON.stringify(await page.evaluate("window.CUES"), null, 1));
}
const cdp = await page.createCDPSession();
const shot = async () =>
  Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 94, captureBeyondViewport: false })).data, "base64");

if (AT) {
  for (const t of AT) {
    await page.evaluate((x) => window.seek(x), t);
    fs.writeFileSync(path.join(OUT, "qa", `at_${t.toFixed(1).padStart(5, "0")}.jpg`), await shot());
  }
  console.log("Duration:", dur.toFixed(2), "s; QA stills captured.");
} else {
  const NT = Math.ceil(dur * FPS);
  const F0 = PART < 0 ? 0 : Math.floor((NT * PART) / JOBS);
  const N = PART < 0 ? NT : Math.floor((NT * (PART + 1)) / JOBS);
  const OUTF = path.join(OUT, PART < 0 ? "index_silent.mp4" : `index_silent_p${PART}.mp4`);
  const ff = spawn(
    "ffmpeg",
    [
      "-y", "-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUTF,
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  for (let f = F0; f < N; f++) {
    await page.evaluate((x) => window.seek(x), f / FPS);
    const buf = await shot();
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(`[p${PART}] rendered ${N - F0} frames -> ${path.basename(OUTF)}`);
}
await browser.close();
