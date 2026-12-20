// Turns a deck file into a share link: `npm run deck -- <deck.json> <page url>`.
// With no arguments it uses the sample deck and the published swipe page.
import fs from 'node:fs';
import path from 'node:path';
import { deckLink, type Deck } from '../packages/shared/src/deck.ts';

const [file = path.join(import.meta.dirname, 'sample-deck.json'), page = 'https://fourturnsleftfantasy.github.io/moments/'] = process.argv.slice(2);
const deck = JSON.parse(fs.readFileSync(file, 'utf8')) as Deck;
const link = deckLink(page, deck);
console.log(link);
console.error(`${deck.moments.length} moments, link length ${link.length} characters`);
