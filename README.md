# The Daily Extra

The code behind [dailyextra.fun](https://dailyextra.fun/): short daily puzzles from Extra Credit Games. A new set appears at midnight, your time.

This repository is here so you can check what the site does. Each puzzle runs entirely in your browser. There are no accounts, ads, cookies, or tracking, and nothing you type or choose is sent anywhere. Your browser keeps a small note of your progress on each puzzle, which is deleted after two weeks. You can read exactly how that works in `src/core/store.js`. Each page's security policy, which blocks requests to any other site, is in `index.html` (the home page) and `scripts/pages.js` (the puzzle pages).

## What's here, and what isn't
- **Here:** the code that runs and builds the site, and its tests.
- **Not here:** the real puzzles. They belong to Extra Credit Games and aren't published ahead of their day. `content-sample/` holds a few sample puzzles, written only for this repository, so the code runs and the tests pass.

## Running it
You need Node 22 or later and Python 3.
```
npm ci
npx playwright install chromium webkit
npm run check     # unit tests, a build (which also makes a test site from the sample puzzles), and the browser tests
```

## Licence
The code is public under the [PolyForm Noncommercial License 1.0.0](LICENSE): you're free to use, change, and share it for any noncommercial purpose, including in schools. Commercial use needs a separate licence from Liz Sweigart.

The puzzles, the names "The Daily Extra" and "Extra Credit Games", and the logos and art aren't covered by that licence.

This repository is a published copy of the code, updated automatically, so it doesn't accept changes. To report a security problem, use GitHub's private vulnerability reporting on this repository. For anything else, write to feedback@extracredit.games.
