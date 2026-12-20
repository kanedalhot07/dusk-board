// End-to-end run of the demo board in headless Chromium.
// Builds the app, serves it, lets the simulated camera play a game, and checks
// that the app read every move and that Stockfish scored every position.
//   npm run e2e
import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Chess } from 'chess.js';

const PORT = 4179;
const APP_URL = `http://localhost:${PORT}/?speed=2`;
const OUT = new URL('./out/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name, OUT)) });

execSync('npx vite build', { stdio: 'inherit' });
const server = spawn(`npx vite preview --port ${PORT} --strictPort`, { shell: true, stdio: 'pipe' });
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && resolve());
  server.on('exit', () => reject(new Error('preview server exited')));
  setTimeout(() => reject(new Error('preview server did not start')), 30000);
});

const failures = [];
const browser = await chromium.launch();
try {
  // Landscape: the full game.
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => failures.push('page error: ' + e.message));
  await page.goto(APP_URL);
  await page.waitForTimeout(600);
  await shot(page, 'landscape-start.png');
  await page.getByRole('button', { name: 'Try demo board' }).click();
  await page.waitForTimeout(1200);
  await shot(page, 'landscape-align.png');
  await page.getByRole('button', { name: 'Set start' }).click();

  const demo = await page.evaluate(() => window.__duskDemo.moves);
  const t0 = Date.now();
  await page.waitForFunction(
    (n) => window.__dusk && window.__dusk.played.length >= n,
    demo.length,
    { timeout: 180000, polling: 250 },
  ).catch(() => {});
  const played = await page.evaluate(() => window.__dusk.played);
  console.log(`read ${played.length}/${demo.length} moves in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (JSON.stringify(played) !== JSON.stringify(demo)) {
    failures.push(`move list differs\n  demo: ${demo.join(' ')}\n  app:  ${played.join(' ')}`);
  }

  // Every position, start included, needs a best move and a score.
  const g = new Chess();
  const fens = [g.fen()];
  for (const m of demo) { g.move(m); fens.push(g.fen()); }
  await page.waitForFunction((f) => window.__duskEngine && window.__duskEngine[f], fens[fens.length - 1], { timeout: 15000 }).catch(() => {});
  const engine = await page.evaluate(() => window.__duskEngine || {});
  fens.forEach((f, i) => {
    const r = engine[f];
    if (!r || !r.bestMove || (r.cp == null && r.mate == null)) failures.push(`no engine result after ply ${i}: ${f}`);
  });
  const sample = engine[fens[fens.length - 1]];
  console.log('final position:', sample);

  await page.waitForTimeout(400);
  await shot(page, 'landscape-play.png');
  const best = page.locator('.chip-best');
  if (await best.count()) {
    await best.first().click();
    await page.waitForTimeout(300);
    if (!(await page.locator('.board-arrow').count())) failures.push('tapping a next move drew no arrow');
    await shot(page, 'landscape-arrow.png');
  } else failures.push('no next-move chips');

  // Manual correction: select a piece, see its legal moves.
  await page.locator('[data-square="a7"]').click({ force: true }).catch(() => {});
  await page.waitForTimeout(200);
  const dots = await page.locator('.board .dot').count();
  if (!dots) failures.push('selecting a7 (black to move) showed no legal moves');
  await shot(page, 'landscape-select.png');
  await page.close();

  // Portrait: start screen, align, and a few moves.
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  p2.on('pageerror', (e) => failures.push('page error (portrait): ' + e.message));
  await p2.goto(APP_URL);
  await p2.waitForTimeout(600);
  await shot(p2, 'portrait-start.png');
  await p2.getByRole('button', { name: 'Try demo board' }).click();
  await p2.waitForTimeout(1200);
  await shot(p2, 'portrait-align.png');
  await p2.getByRole('button', { name: 'Set start' }).click();
  await p2.waitForFunction(() => window.__dusk.played.length >= 7, null, { timeout: 60000 }).catch(() => failures.push('portrait run read fewer than 7 moves'));
  await p2.waitForTimeout(1500);
  const b2 = p2.locator('.chip-best');
  if (await b2.count()) await b2.first().click();
  await p2.waitForTimeout(300);
  await shot(p2, 'portrait-play.png');
} finally {
  await browser.close();
  server.kill();
  if (process.platform === 'win32') {
    try { execSync(`for /f "tokens=5" %a in ('netstat -ano ^| findstr :${PORT} ^| findstr LISTENING') do taskkill /F /PID %a`, { stdio: 'ignore', shell: 'cmd.exe' }); } catch {}
  }
}

if (failures.length) {
  console.error('\nFAILED\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('\nPASSED: every demo move was read and every position has a Stockfish best move and score');
console.log('Screenshots in e2e/out/');
