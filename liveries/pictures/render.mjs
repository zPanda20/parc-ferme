/**
 * `npm run car-pictures [shot] [team or all] [chassis]`: takes the lobbies' pictures of the cars again, after a change to
 * a livery, a number, the car or shots.ts. The low downforce cars go in a folder of their own, `low-downforce`. It needs Playwright with Chromium, which the game itself doesn't.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , onlyShot, onlyTeam, onlyChassis] = process.argv;
const root = fileURLToPath(new URL('.', import.meta.url));
const server = await createServer({ root, configFile: `${root}vite.config.ts` });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error.message));
await page.goto(server.resolvedUrls.local[0]);
await page.waitForFunction(() => window.pictures, null, { timeout: 60_000 });
const shots = await page.evaluate(() => window.pictures.shots);
for (const { name: shot, teams } of shots.filter(({ name }) => !onlyShot || name === onlyShot)) {
  for (const [chassis, folder] of [['high-downforce', shot], ['low-downforce', `${shot}/low-downforce`]]) {
    // The whole grid has no chassis of its own.
    if ((onlyChassis && chassis !== onlyChassis) || (shot === 'grid' && chassis === 'low-downforce')) continue;
    mkdirSync(`${root}${folder}`, { recursive: true });
    for (const team of teams.filter((t) => !onlyTeam || onlyTeam === 'all' || t === onlyTeam)) {
      const data = await page.evaluate((of) => window.pictures.take(...of), [shot, team, chassis]);
      writeFileSync(`${root}${folder}/${team}.webp`, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
      console.log(folder, team);
    }
  }
}
await browser.close();
await server.close();
