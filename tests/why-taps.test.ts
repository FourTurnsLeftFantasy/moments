import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { deckLink, type Deck } from '@loudest/shared';
import { type Box, button, CHROME, openBrowser, type Page, wait } from './browser';

// Job 12, "Tap why, without squashing the card": the swipe page in a real browser.
// Skipped where no Chrome or Edge is installed, except on GitHub, where it must run.

const KEEP = ['Funny', 'Hype', 'Crazy play', 'Chill', 'Good talk'];
const ARCHIVE = ['Boring', 'Too loud', 'Cut off', 'No context', 'Seen it'];
const BLUE = 'rgb(122, 168, 255)';
const LONG = 'Jynxzi CaseOh & Joe Bart 3v3 vs EVERY Rank in Rainbow Six Siege while the whole chat argues about who is carrying the team and who is not';

const deck: Deck = {
  v: 1,
  name: 'Friday deck',
  moments: [10, 40, 70, 100].map((start) => ({ id: 'abcdefghijk', start, end: start + 20, title: 'Clip title', why: 'loud' })),
};
const hash = (d: Deck) => '#' + deckLink('http://x/', d).split('#')[1];

const CHIPS = `[...document.querySelectorAll('#reasons button')].filter((b) => b.offsetParent && getComputedStyle(b).visibility === 'visible')`;
const shown = (p: Page) => p.read<string[]>(`${CHIPS}.map((b) => b.textContent)`);
const blue = (p: Page) => p.read<string[]>(`${CHIPS}.filter((b) => getComputedStyle(b).backgroundColor === '${BLUE}').map((b) => b.textContent)`);
const progress = (p: Page) => p.read<string>(`document.getElementById('progress').textContent`);
const savedReasons = (p: Page) => p.read<Record<string, string>>(`JSON.parse(localStorage.getItem('lm:reasons') || '{}')`);
const settle = () => wait(400); // the card flies away in 230 ms

describe.skipIf(!CHROME && !process.env.CI)('why taps on the swipe page', { timeout: 30_000 }, () => {
  let page: Page;
  beforeAll(async () => { page = await openBrowser(); }, 60_000);
  afterAll(() => page?.close());
  beforeEach(async () => {
    await page.size(1180, 820);
    await page.goto(hash(deck));
  });

  it('shows the keep words after Keep and the archive words after Archive', async () => {
    expect(await shown(page)).toEqual([]);
    await page.click(button('Keep →'));
    await settle();
    expect(await shown(page)).toEqual(KEEP);
    await page.click(button('← Archive'));
    await settle();
    expect(await shown(page)).toEqual(ARCHIVE);
  });

  it('turns a tapped word blue, and clears it when tapped again', async () => {
    await page.click(button('Keep →'));
    await settle();
    expect(await blue(page)).toEqual([]);
    await page.click(button('Crazy play'));
    expect(await blue(page)).toEqual(['Crazy play']);
    expect(await savedReasons(page)).toEqual({ 'abcdefghijk@10': 'Crazy play' });
    await page.click(button('Crazy play'));
    expect(await blue(page)).toEqual([]);
    expect(await savedReasons(page)).toEqual({});
  });

  it('lets you swipe on without a tap', async () => {
    await page.swipe('right');
    await settle();
    await page.swipe('left');
    await settle();
    expect(await progress(page)).toBe('2 of 4');
    expect(await savedReasons(page)).toEqual({});
  });

  it('never files a keep word under an archived clip, even when tapped mid-swipe', async () => {
    await page.click(button('Keep →'));
    await settle();
    await page.click(button('← Archive'));
    expect(await shown(page)).toEqual(ARCHIVE);
  });

  // The job's four screens, then smaller ones so the words never cover the card there either.
  for (const [w, h] of [[1180, 820], [1440, 900], [820, 1180], [390, 844], [390, 664], [1280, 600], [844, 390], [667, 375]] as const) {
    for (const title of ['Clip title', LONG]) {
      it(`keeps title, time and swipe strip in full view at ${w}x${h} with a ${title === LONG ? 'long' : 'short'} title`, async () => {
        await page.size(w, h);
        // Two videos, so the row of tabs takes room as well.
        await page.goto(hash({ ...deck, moments: deck.moments.map((m, i) => ({ ...m, title: i === 3 ? 'Other video' : title })) }));
        const before = await page.read<Box>(`document.getElementById('stage').getBoundingClientRect().toJSON()`);
        for (const choice of ['Keep →', '← Archive']) {
          await page.click(button(choice));
          await settle();
          const box = await page.read<Record<string, Box>>(`Object.fromEntries(['stage', 'card', 'grip', 'title', 'range', 'hint', 'actions', 'reasons', 'tabs'].map((id) => [id, document.getElementById(id).getBoundingClientRect().toJSON()]))`);
          const inside = (a: Box, b: Box) => a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1;
          const apart = (a: Box, b: Box) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
          const screen = { left: 0, top: 0, right: w, bottom: h };
          for (const id of ['title', 'range', 'hint']) expect(inside(box[id]!, box.grip!), `${id} inside the strip`).toBe(true);
          expect(inside(box.grip!, box.card!), 'strip inside the card').toBe(true);
          for (const id of ['card', 'actions', 'reasons']) expect(inside(box[id]!, screen), `${id} on the screen`).toBe(true);
          for (const [a, b] of [['card', 'actions'], ['card', 'reasons'], ['actions', 'reasons'], ['card', 'tabs']] as const) expect(apart(box[a]!, box[b]!), `${a} clear of ${b}`).toBe(true);
          expect(await page.read<boolean>(`(() => { const t = document.getElementById('range'); return t.scrollWidth <= t.clientWidth || getComputedStyle(t).display === 'inline'; })()`)).toBe(true);
          // The video does not jump to a new size when the words appear.
          expect({ w: box.stage!.right - box.stage!.left, h: box.stage!.bottom - box.stage!.top }).toEqual({ w: before.right - before.left, h: before.bottom - before.top });
          // It keeps its 16:9 shape at the sizes the job names.
          if (h >= 820) expect((box.stage!.right - box.stage!.left) / (box.stage!.bottom - box.stage!.top)).toBeCloseTo(16 / 9, 1);
        }
      });
    }
  }

  it('still has the choices and reasons saved by the page before this change', async () => {
    // Exactly what the earlier page wrote: one kept clip, one archived with an old reason.
    await page.goto(hash(deck), {
      'lm:clips': '{"abcdefghijk@10":"keep","abcdefghijk@40":"archive"}',
      'lm:reasons': '{"abcdefghijk@40":"too quiet"}',
    });
    expect(await progress(page)).toBe('2 of 4');
    expect(await page.read(`document.getElementById('keepCount').textContent`)).toBe('1');
    await page.click(button('Keep →'));
    await settle();
    await page.click(button('Funny'));
    await page.reload();
    expect(await progress(page)).toBe('3 of 4');
    expect(await page.read(`document.getElementById('keepCount').textContent`)).toBe('2');
    expect(await savedReasons(page)).toEqual({ 'abcdefghijk@40': 'too quiet', 'abcdefghijk@70': 'Funny' });
  });
});
