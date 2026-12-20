# Handoff: Feedback record format for keep/drop learning

Job 4f912e635d · epic emxv6mm40 · task t15

## What changed
New packages/shared/src/feedback.ts with FeedbackEntry, FeedbackFile, clipKey(), makeFeedbackFile(), parseFeedbackFile() and MAX_REASON_LENGTH. New feedback.test.ts with 4 tests. index.ts now re-exports feedback. docs/VERIFY.md has the test count updated to 9 and a Feedback format line.

## Why
The scanner needs a stored keep/drop verdict per clip, with the label that picked it, so it can learn which labels work.

## Done when
- `npm test` at the root exits 0, and its summary lists packages/shared/src/feedback.test.ts.
- feedback.test.ts checks that makeFeedbackFile() then parseFeedbackFile() returns the same entries for one kept YouTube clip and one dropped Twitch clip (id starting `tw:`).
- feedback.test.ts checks that parseFeedbackFile() throws an error with the message 'Not a Moments feedback file' when given a deck file or `{}`.
- feedback.test.ts checks that a note longer than 200 characters is cut to 200.
- feedback.test.ts checks that the clip key for { id: 'abc', start: 12.6 } is 'abc@13', the same as clipKey() in index.html.
- `git diff` for this PR shows index.html unchanged.

## Decisions
- Me: field names id, start, label, verdict, reason, and the file marker app 'moments-feedback' with v 1.
- Me: clipKey() copies index.html's rule (id + '@' + Math.round(start)). index.html was not touched, so the two copies must be kept in step by hand.
- Me: reason is cut to 200 characters both when a file is made and when one is parsed.
- Me: parseFeedbackFile also accepts JSON text, and a bad JSON string gives the same 'Not a Moments feedback file' error.
- Shton: yes to npm install in this worktree.

## Evidence
- npm test at the root: 9 files, 44 tests passed.
- Test 'round-trips a kept YouTube clip and a dropped Twitch clip' covers done-when 2 (one YouTube keep, one tw: drop).
- Test 'rejects a deck file and {}' covers done-when 3. It also checks a packed deck string.
- Test 'cuts a reason longer than 200 characters to 200' covers done-when 4, on both make and parse.
- Test 'uses the same clip key as index.html' checks that { id: 'abc', start: 12.6 } gives 'abc@13'. It covers done-when 5.
- Done-when 6: I did not edit index.html, and git status showed only the shared files and docs changed.

## Docs updated
- docs/VERIFY.md

## Left open
- Nothing in the app writes or reads feedback files yet; this is only the format.
- Tests were not run before the code existed, so the 'fail first' check was skipped. Both were written in one step.
- The default vitest summary doesn't name test files. If Pip needs to see feedback.test.ts listed, run npx vitest run --reporter=verbose.

## For the next task
A later task can have the swipe page or desktop app build FeedbackEntry records from a deck's moments (label = the moment's why) and the person's keep or drop. Use makeFeedbackFile() to save them and parseFeedbackFile() to load them.
