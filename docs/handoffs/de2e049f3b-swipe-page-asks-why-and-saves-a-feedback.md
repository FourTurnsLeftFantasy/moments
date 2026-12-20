# Handoff: Swipe page asks why, and saves a feedback file

Job de2e049f3b · epic emxv6mm40 · task t16

## What changed
index.html: a REASONS list and buildFeedback()/feedbackFileName() between /* feedback */ markers, a chip row (#reasons), a Save feedback button (#feedbackBtn) beside Share my keeps, and the download code. tests/reasons.test.ts is new, with 5 tests. README.md and docs/VERIFY.md are updated.

## Why
The scanner needs the person's reason for each keep or drop so it can learn which labels work. This task puts that in the swipe page and lets the person save it as a file.

## Done when
- On a laptop browser, opening a deck and pressing Archive shows reason chips labelled 'good moment', 'too quiet', 'nothing happens', 'cut off', 'wrong label', 'duplicate' and 'other' under the card.
- Pressing → or swiping to the next clip without picking a chip moves on normally, and that clip's reason is saved empty.
- After deciding every clip, the done screen shows a 'Save feedback' button next to 'Share my keeps'.
- Pressing 'Save feedback' downloads a file named `moments-feedback-<deck name>-<date>.json`. Its `kind` is 'moments-feedback', and it has one entry per decided clip with the clip's label, 'keep' or 'drop', and the chosen reason.
- 'Share my keeps' still produces the same keeps list as before.
- A deck opened before this change still shows its earlier Keep and Archive choices.
- On an iPad (or Safari's iPad view in responsive mode), the chips can be tapped and 'Save feedback' downloads the file.
- `npm test` exits 0, including the new test that checks the reason list in index.html matches REASONS, and allowlist.test.ts still passes.

## Decisions
- Me: chips are for the clip just decided, shown under the buttons, so Keep and Archive still move on at once.
- Me: reasons are stored apart from the decisions, so earlier decks and 'Share my keeps' are unaffected.
- Me: the file has `kind` as the brief says, plus the shared `app` and `v`.
- Me: file name uses the deck name with anything other than letters, digits, '.', '_' and '-' turned into '-', and 'Moments' when there is no name.
- Shton: yes to npm install in this worktree.

## Evidence
- npm test: Test Files 10 passed (10), Tests 49 passed (49). allowlist.test.ts is among them.
- tests/reasons.test.ts 'lists the same reasons, in order, as REASONS' covers the chip labels and the REASONS match.
- tests/reasons.test.ts 'has a chip row and a Save feedback button on the page' checks the chip row exists and that the Save feedback and Share my keeps buttons are on the page.
- tests/reasons.test.ts 'has one entry per decided clip…' covers the file contents: kind, label, keep/drop, and an empty reason when no chip was picked.
- tests/reasons.test.ts 'is readable by parseFeedbackFile' checks the file against the shared parser.
- tests/reasons.test.ts 'is named moments-feedback-<deck name>-<date>.json' covers the file name.
- Not run in a browser: the laptop walkthrough, the iPad check, the actual download, and that earlier decks still show their choices. Those are on the docs/VERIFY.md lines for Pip.

## Docs updated
- README.md
- docs/VERIFY.md

## Left open
- The chip row and download were not clicked through in a real browser or iPad view.
- The fail-first check was skipped, because the packages could not be installed until Shton said yes.
- The reason list is written twice: in index.html and in the test. It is not shared with packages/shared.
- The Share my keeps text was not changed, but only by reading the code, not by comparing output.

## For the next task
A later task can have the scanner or desktop app load these files with parseFeedbackFile() and use verdict and reason per label. If REASONS should be shared with packages/shared, index.html would need a copy kept in step, as with clipKey.
