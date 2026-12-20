import { describe, expect, it } from 'vitest';
import { clipKey, makeFeedbackFile, parseFeedbackFile, type FeedbackEntry } from './feedback';
import { packDeck } from './deck';

const kept: FeedbackEntry = { id: 'dQw4w9WgXcQ', start: 12.6, label: 'loud', verdict: 'keep', reason: 'big laugh' };
const dropped: FeedbackEntry = { id: 'tw:123456789', start: 300, label: 'keyword: insane', verdict: 'drop', reason: 'just talking' };

describe('feedback file', () => {
  it('round-trips a kept YouTube clip and a dropped Twitch clip', () => {
    const file = makeFeedbackFile([kept, dropped]);
    expect(parseFeedbackFile(JSON.parse(JSON.stringify(file))).entries).toEqual([kept, dropped]);
    expect(parseFeedbackFile(JSON.stringify(file)).entries).toEqual([kept, dropped]);
  });

  it('rejects a deck file and {}', () => {
    const deck = { v: 1, name: 'x', moments: [] };
    expect(() => parseFeedbackFile(deck)).toThrow('Not a Moments feedback file');
    expect(() => parseFeedbackFile({})).toThrow('Not a Moments feedback file');
    expect(() => parseFeedbackFile(packDeck(deck as never))).toThrow('Not a Moments feedback file');
  });

  it('cuts a reason longer than 200 characters to 200', () => {
    const file = makeFeedbackFile([{ ...kept, reason: 'x'.repeat(250) }]);
    expect(file.entries[0].reason).toHaveLength(200);
    const raw = JSON.parse(JSON.stringify(file));
    raw.entries[0].reason = 'y'.repeat(300);
    expect(parseFeedbackFile(raw).entries[0].reason).toHaveLength(200);
  });

  it('uses the same clip key as index.html', () => {
    expect(clipKey({ id: 'abc', start: 12.6 })).toBe('abc@13');
  });
});
