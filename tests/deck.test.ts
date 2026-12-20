import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deckLink, packDeck, unpackDeck, type Deck } from '@loudest/shared';
import { ROOT } from './helpers';

const deck: Deck = {
  v: 1,
  name: 'Friday deck – “best of”',
  moments: [
    { id: 'bnoCNzqpfgw', start: 1105.5, end: 1125.5, title: 'A title with émojis 🎮 & <b>tags</b>', why: 'loud' },
    { id: 'bnoCNzqpfgw', start: 649.8, end: 669.8, title: 'A title with émojis 🎮 & <b>tags</b>', why: 'clutch' },
    { id: 'abcdefghijk', start: 0, end: 20, title: 'Other video', why: 'loud' },
    { id: 'tw:2950537378', start: 62, end: 82, title: 'A Twitch past broadcast', why: 'funny' },
  ],
};

describe('deck format', () => {
  it('survives a round trip through a link', () => {
    const link = deckLink('https://example.invalid/swipe/#old', deck);
    const data = link.split('#d=')[1]!;
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(unpackDeck(data)).toEqual(deck);
  });

  it('rejects a deck with a bad video id or times', () => {
    const bad = (m: Partial<Deck['moments'][0]>) => () =>
      unpackDeck(packDeck({ ...deck, moments: [{ ...deck.moments[0]!, ...m }] }));
    expect(bad({ id: 'javascript:alert(1)' })).toThrow();
    expect(bad({ start: 30, end: 10 })).toThrow();
  });

  it('is decoded identically by the swipe page', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const codec = html.split('/* deck-codec */')[1]!.split('/* end-deck-codec */')[0]!;
    const readDeck = new Function(`${codec}; return readDeck;`)() as (o: unknown) => Deck;
    const unpackOnPage = new Function(`${codec}; return unpackLink;`)() as (s: string) => Deck;
    expect(unpackOnPage(packDeck(deck))).toEqual(deck);
    expect(readDeck(JSON.parse(JSON.stringify(deck)))).toEqual(deck);
    expect(() => readDeck({ v: 1, name: 'x', moments: [{ id: 'nope', start: 0, end: 5 }] })).toThrow();
  });

  // Twitch was added as a second source by the owner on 2026-12-06.
  it('keeps the swipe page free of anything but the YouTube and Twitch players', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const hosts = [...html.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]!.replace(/\.+$/, ''));
    expect(new Set(hosts)).toEqual(new Set(['www.youtube.com', 'youtu.be', 'player.twitch.tv', 'www.twitch.tv']));
    expect(html).not.toMatch(/<link[^>]+href=["']https?:|<img[^>]+src=["']https?:|fetch\(|XMLHttpRequest|sendBeacon/);
  });
});
