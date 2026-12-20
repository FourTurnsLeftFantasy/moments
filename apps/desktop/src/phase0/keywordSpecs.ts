import type { KeywordSpec } from '@loudest/analyzer';

// The owner's keyword list (set 2026-12-09). This moves to the settings screen in M5.
// Everyday words are matched by spelling ('exact') and only label a loud moment they are said
// in ('loudOnly'); the catchphrase is matched by sound and can make a card of its own.
// Plain "alright" is deliberately not listed: on the trial video it only found the ordinary word.
export const KEYWORDS: KeywordSpec[] = [
  { label: 'chat', variants: ['chat', 'chad'], exact: true, loudOnly: true },
  { label: 'fuck', variants: ['fuck', 'fucking', 'fucked', 'fucks'], exact: true, loudOnly: true },
  { label: 'ba right', variants: ['ba right', 'bah right', 'ball right', 'ballrigh', 'bull ride'] },
];
