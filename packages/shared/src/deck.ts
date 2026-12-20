// Deck format shared by the desktop app and the swipe page. A deck holds
// timestamps and labels only: no media, no audio, no transcript.

export interface DeckMoment {
  /** YouTube video id, or `tw:` followed by a Twitch past-broadcast number. */
  id: string;
  /** Clip start, seconds. */
  start: number;
  /** Clip end, seconds. */
  end: number;
  title: string;
  /** Why it was picked: 'loud' or a keyword phrase. */
  why: string;
}

export interface Deck {
  v: 1;
  name: string;
  moments: DeckMoment[];
}

/** The compact form carried in a link. Titles are stored once and referenced by index. */
interface PackedDeck {
  v: 1;
  n: string;
  t: string[];
  m: Array<[id: string, start: number, end: number, titleIndex: number, why: string]>;
}

// A YouTube id, or a Twitch past-broadcast number written as tw:NUMBER.
const VIDEO_ID = /^(?:[\w-]{11}|tw:\d{6,12})$/;

function toBase64Url(text: string): string {
  let bin = '';
  for (const byte of new TextEncoder().encode(text)) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(data: string): string {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Deck to the text that goes after `#d=` in a share link. */
export function packDeck(deck: Deck): string {
  const titles: string[] = [];
  const packed: PackedDeck = {
    v: 1,
    n: deck.name,
    t: titles,
    m: deck.moments.map((m) => {
      let ti = titles.indexOf(m.title);
      if (ti < 0) ti = titles.push(m.title) - 1;
      return [m.id, Math.round(m.start * 10) / 10, Math.round(m.end * 10) / 10, ti, m.why];
    }),
  };
  return toBase64Url(JSON.stringify(packed));
}

export function unpackDeck(data: string): Deck {
  const p = JSON.parse(fromBase64Url(data)) as PackedDeck;
  if (p.v !== 1 || !Array.isArray(p.m)) throw new Error('Not a deck.');
  return {
    v: 1,
    name: String(p.n ?? ''),
    moments: p.m.map(([id, start, end, ti, why]) => {
      if (!VIDEO_ID.test(id) || !(end > start) || start < 0) throw new Error('Deck has a bad moment.');
      return { id, start, end, title: String(p.t?.[ti] ?? ''), why: String(why ?? '') };
    }),
  };
}

/** A link that carries the whole deck after `#`. Browsers do not send that part to the host. */
export function deckLink(pageUrl: string, deck: Deck): string {
  return `${pageUrl.replace(/#.*$/, '')}#d=${packDeck(deck)}`;
}
