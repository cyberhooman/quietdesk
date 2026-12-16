// Frame-exact 60 fps renderer with 4x 180-degree shutter motion blur (ffmpeg tmix) for QuietDesk studio pitch film.
//   node render.mjs --at 2 12 24 ...   -> out/qa/at_*.jpg
//   node render.mjs --jobs 6           -> out/index_silent.mp4 + out/index_cues.json
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire('D:/code/alphalabs terminal vps/alphalabs-terminal-vps/vps-scraper/package.json');
const puppeteer = require('puppeteer');

const args = process.argv.slice(2);
const pI = args.indexOf('--page'), PAGE = pI >= 0 ? args[pI + 1] : 'index';
const atI = args.indexOf('--at'), AT = atI >= 0 ? args.slice(atI + 1).filter((a) => !isNaN(+a)).map(Number) : null;
const jI = args.indexOf('--jobs'), JOBS = jI >= 0 ? +args[jI + 1] : 6;
const kI = args.indexOf('--part'), PART = kI >= 0 ? +args[kI + 1] : -1;
const sI = args.indexOf('--sub'), SUB = sI >= 0 ? +args[sI + 1] : 2;
const FPS = 60;
const OUT = path.join(here, 'out');
fs.mkdirSync(path.join(OUT, 'qa'), { recursive: true });

if (JOBS > 1 && PART < 0 && !AT) {
  const t0 = Date.now(), kids = [];
  for (let k = 0; k < JOBS; k++) {
    kids.push(
      new Promise((r) =>
        spawn(
          process.execPath,
          [fileURLToPath(import.meta.url), '--page', PAGE, '--jobs', String(JOBS), '--part', String(k), '--sub', String(SUB)],
          { stdio: 'inherit' },
        ).on('close', r),
      ),
    );
  }
  const codes = await Promise.all(kids);
  if (codes.some((c) => c !== 0)) {
    console.error('part failed', codes);
    process.exit(1);
  }
  const list = path.join(OUT, PAGE + '_parts.txt');
  fs.writeFileSync(list, [...Array(JOBS).keys()].map((k) => `file '${PAGE}_silent_p${k}.mp4'`).join('\n'));
  await new Promise((r) =>
    spawn(
      'ffmpeg',
      ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', path.join(OUT, PAGE + '_silent.mp4')],
      { stdio: 'inherit' },
    ).on('close', r),
  );
  console.log('Joined', JOBS, 'parts in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  process.exit(0);
}

const browser = await puppeteer.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
page.on('console', (m) => console.log('[page]', m.text()));
page.on('pageerror', (e) => console.log('[page error]', e.message));

await page.goto(pathToFileURL(path.join(here, PAGE + '.html')).href, { waitUntil: 'load' });
await page.waitForFunction('window.READY === true', { timeout: 60000 });
const dur = await page.evaluate('window.DURATION');
if (PART <= 0) {
  fs.writeFileSync(path.join(OUT, PAGE + '_cues.json'), JSON.stringify(await page.evaluate('window.CUES'), null, 1));
}
const cdp = await page.createCDPSession();
const shot = async () =>
  Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, captureBeyondViewport: false })).data, 'base64');

if (AT) {
  for (const t of AT) {
    await page.evaluate((x) => window.seek(x), t);
    fs.writeFileSync(path.join(OUT, 'qa', `at_${t.toFixed(1).padStart(5, '0')}.jpg`), await shot());
  }
  console.log('duration', dur.toFixed(2), 's; stills:', AT.join(' '));
} else {
  const NT = Math.ceil(dur * FPS);
  const t0 = Date.now();
  const F0 = PART < 0 ? 0 : Math.floor((NT * PART) / JOBS);
  const N = PART < 0 ? NT : Math.floor((NT * (PART + 1)) / JOBS);
  const OUTF = path.join(OUT, PART < 0 ? PAGE + '_silent.mp4' : `${PAGE}_silent_p${PART}.mp4`);
  const vf =
    SUB > 1
      ? ['-vf', `tmix=frames=${SUB},select='eq(mod(n\\,${SUB})\\,${SUB - 1})',setpts=N/${FPS}/TB`, '-r', String(FPS)]
      : ['-r', String(FPS)];
  const ff = spawn(
    'ffmpeg',
    [
      '-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS * SUB), '-i', '-',
      ...vf,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUTF,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  for (let f = F0; f < N; f++) {
    for (let j = 0; j < SUB; j++) {
      const ts = f / FPS + (SUB > 1 ? j / (FPS * SUB * 2) : 0);
      await page.evaluate((x) => window.seek(x), ts);
      const buf = await shot();
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    if (f % 400 === 0) console.log(`[p${PART}] frame ${f}/${N} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log(`[p${PART}] rendered ${N - F0} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
await browser.close();
