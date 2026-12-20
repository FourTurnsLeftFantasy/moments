// Feedback format: one entry per clip the person kept or dropped, with the
// label that picked it, so the scanner can learn which labels work.

export interface FeedbackEntry {
  /** YouTube video id, or `tw:` followed by a Twitch past-broadcast number. */
  id: string;
  /** Clip start, seconds. */
  start: number;
  /** Why the scanner picked it: 'loud' or a keyword phrase (the deck's `why`). */
  label: string;
  verdict: 'keep' | 'drop';
  /** Short note from the person, at most 200 characters. */
  reason: string;
}

export interface FeedbackFile {
  app: 'moments-feedback';
  v: 1;
  entries: FeedbackEntry[];
}

export const MAX_REASON_LENGTH = 200;

/** Same key as clipKey() in index.html: video id, then the start rounded to whole seconds. */
export function clipKey(m: { id: string; start: number }): string {
  return m.id + '@' + Math.round(m.start);
}

function cleanEntry(e: FeedbackEntry): FeedbackEntry {
  return {
    id: e.id,
    start: e.start,
    label: e.label,
    verdict: e.verdict,
    reason: e.reason.slice(0, MAX_REASON_LENGTH),
  };
}

export function makeFeedbackFile(entries: FeedbackEntry[]): FeedbackFile {
  return { app: 'moments-feedback', v: 1, entries: entries.map(cleanEntry) };
}

/** Accepts the parsed object or its JSON text. Throws 'Not a Moments feedback file' for anything else. */
export function parseFeedbackFile(input: unknown): FeedbackFile {
  const fail = () => new Error('Not a Moments feedback file');
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      throw fail();
    }
  }
  const f = data as Partial<FeedbackFile> | null;
  if (!f || typeof f !== 'object' || f.app !== 'moments-feedback' || f.v !== 1 || !Array.isArray(f.entries)) throw fail();
  return {
    app: 'moments-feedback',
    v: 1,
    entries: f.entries.map((e) => {
      if (
        !e ||
        typeof e.id !== 'string' ||
        typeof e.start !== 'number' ||
        typeof e.label !== 'string' ||
        (e.verdict !== 'keep' && e.verdict !== 'drop')
      ) {
        throw fail();
      }
      return cleanEntry({ ...e, reason: typeof e.reason === 'string' ? e.reason : '' });
    }),
  };
}
