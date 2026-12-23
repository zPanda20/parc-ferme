/**
 * `npm run car-pictures [shot] [team]`: takes the lobbies' pictures of the cars again, after a change to
 * a livery, a number, the car or shots.ts. It needs Playwright with Chromium, which the game itself doesn't.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , onlyShot, onlyTeam] = process.argv;
const root = fileURLToPath(new URL('.', import.meta.url));
const server = await createServer({ root, configFile: `${root}vite.config.ts` });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => window.pictures, null, { timeout: 60_000 });
const { shots, teams } = await page.evaluate(() => ({ shots: window.pictures.shots, teams: window.pictures.teams }));
for (const shot of shots.filter((s) => !onlyShot || s === onlyShot)) {
  mkdirSync(`${root}${shot}`, { recursive: true });
  for (const team of teams.filter((t) => !onlyTeam || t === onlyTeam)) {
    const data = await page.evaluate(([s, t]) => window.pictures.take(s, t), [shot, team]);
    writeFileSync(`${root}${shot}/${team}.webp`, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    console.log(shot, team);
  }
}
await browser.close();
await server.close();
