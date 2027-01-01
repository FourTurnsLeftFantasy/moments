import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFeedbackFile } from '@loudest/shared';
import { ROOT } from './helpers';

// index.html is one file with no imports, so the reason list and the feedback
// builder live between /* feedback */ and /* end-feedback */ and are run from here.
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const block = html.match(/\/\* feedback \*\/([\s\S]*?)\/\* end-feedback \*\//)?.[1] ?? '';

const REASONS = {
  keep: ['Funny', 'Hype', 'Crazy play', 'Chill', 'Good talk'],
  archive: ['Boring', 'Too loud', 'Cut off', 'No context', 'Seen it'],
};

interface Api {
  REASONS: { keep: string[]; archive: string[] };
  buildFeedback: (deck: unknown, decisions: unknown[], reasons: Record<string, string>) => any;
  feedbackFileName: (name: string, date: Date) => string;
}
function api(): Api {
  return new Function(block + '; return { REASONS: REASONS, buildFeedback: buildFeedback, feedbackFileName: feedbackFileName };')();
}

const deck = {
  v: 1,
  name: 'Friday deck',
  moments: [
    { id: 'abcdefghijk', start: 12.6, end: 30, title: 'A', why: 'loud' },
    { id: 'tw:2950537378', start: 62, end: 82, title: 'B', why: 'funny' },
    { id: 'abcdefghijk', start: 90, end: 110, title: 'A', why: '' },
  ],
};

describe('reason chips in index.html', () => {
  it('lists the same reasons, in order, as REASONS', () => {
    expect(block).not.toBe('');
    expect(api().REASONS).toEqual(REASONS);
  });

  it('has a chip row and a Save feedback button on the page', () => {
    expect(html).toMatch(/id="reasons"/);
    expect(html).toMatch(/id="feedbackBtn"[^>]*>\s*Save feedback/);
    expect(html).toMatch(/id="shareBtn"[^>]*>\s*Share my keeps/);
  });
});

describe('feedback file from index.html', () => {
  it('has one entry per decided clip with label, keep/drop and reason, and empty when none picked', () => {
    const f = api().buildFeedback(deck, ['archive', 'keep', null], { 'abcdefghijk@13': 'too quiet' });
    expect(f.kind).toBe('moments-feedback');
    expect(f.entries).toEqual([
      { id: 'abcdefghijk', start: 12.6, label: 'loud', verdict: 'drop', reason: 'too quiet' },
      { id: 'tw:2950537378', start: 62, label: 'funny', verdict: 'keep', reason: '' },
    ]);
  });

  it('is readable by parseFeedbackFile', () => {
    const f = api().buildFeedback(deck, ['archive', 'keep', 'keep'], {});
    expect(parseFeedbackFile(JSON.parse(JSON.stringify(f))).entries).toHaveLength(3);
  });

  it('is named moments-feedback-<deck name>-<date>.json', () => {
    const { feedbackFileName } = api();
    expect(feedbackFileName('Friday deck', new Date(2026, 11, 20))).toBe('moments-feedback-Friday-deck-2026-12-20.json');
    expect(feedbackFileName('', new Date(2026, 11, 20))).toBe('moments-feedback-Moments-2026-12-20.json');
  });
});
