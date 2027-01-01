// Walks the swipe page like a person and the desktop window, and takes photos. See docs/VERIFY.md.
//   node scripts/check-photos.cjs swipe <folder>     (needs: node scripts/serve-swipe.mjs running)
//   xvfb-run -a node scripts/check-photos.cjs desktop <folder>     (needs: npm run build)
const { chromium, _electron } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const [what, out] = process.argv.slice(2);
const root = path.resolve(__dirname, '..');
let wrong = 0;
function expect(name, saw, want) {
  const ok = saw === want;
  if (!ok) wrong++;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${name}: ${saw}${ok ? '' : ` (should be ${want})`}`);
}

async function swipe() {
  const base = `http://localhost:${process.env.SWIPE_PORT || 5180}/`;
  const link = execSync('npm run -s deck', { cwd: root }).toString().trim().replace(/^.*#/, `${base}#`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, recordVideo: { dir: out } });
  const page = await context.newPage();
  const button = (name) => page.getByRole('button', { name });
  const photo = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const counts = async () => `${await page.locator('#progress').innerText()}, keeps ${await page.locator('#keepCount').innerText()}`;
  const step = async (name, want) => { await page.waitForTimeout(600); await photo(name); expect(name, await counts(), want); };

  await page.goto(base);
  await page.getByText('No deck yet').waitFor();
  await photo('0-no-deck');
  await page.goto(link);
  await page.reload(); // only the part after # changed, so the page needs a reload
  await button('Keep this clip').waitFor();
  await step('1-deck', '0 of 10, keeps 0');
  await button('Keep this clip').click();
  await page.waitForTimeout(600);
  await button('good moment').click();
  await step('2-kept', '1 of 10, keeps 1');
  await button('Archive this clip').click();
  await step('3-archived', '2 of 10, keeps 1');
  await button('Undo last choice').click();
  await step('4-undone', '1 of 10, keeps 1');
  await page.reload();
  await step('5-reloaded', '1 of 10, keeps 1');
  for (let i = 0; i < 20 && (await button('Keep this clip').isVisible()); i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400); }
  await step('6-done', '10 of 10, keeps 1');
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save feedback').click()]);
  const { entries } = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect('feedback file', `${entries.length} clips, ${entries.filter((e) => e.verdict === 'keep').length} kept, ${entries[0].reason}`, '10 clips, 1 kept, good moment');
  await context.close();
  await browser.close();
}

async function desktop() {
  const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', path.join(root, 'apps/desktop')] });
  const page = await app.firstWindow();
  await page.getByRole('heading', { name: 'Moments' }).waitFor();
  await page.screenshot({ path: path.join(out, 'desktop.png') });
  expect('window title', await page.title(), 'Moments');
  await app.close();
}

const run = { swipe, desktop }[what];
if (!run || !out) { console.error('Usage: node scripts/check-photos.cjs swipe|desktop <folder>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
run().then(() => process.exit(wrong ? 1 : 0), (e) => { console.error(e); process.exit(1); });
