# Trade window page script (M09b)

Copied unchanged by `sync.mjs` from the browser extension repository
`poe-trade2text` (Linux `~/git/poe-trade2text.git`, upstream
`Michael-crazy/poe-trade2text`, MIT, see LICENSE), commit:

    42f38d872490dd38ab3f36a836b1d37892540eff

`content.js`, `styles.css` and `LICENSE` there are upstream's
(`intGus/poe-trade2text`). They now come from upstream 1.3.3, commit:

    c675f0392f3e51005d19c07f8e11d7c377248c30

(content.js and LICENSE are unchanged; styles.css centres the Export button
on pathofexile2.com/trade). Merge the same commit into the extension branch
before the next sync.

Do not edit these files here; change them in the extension and run
`node trade-preview/sync.mjs <checkout>` again. The test
`renderer/specs/web/assistant/trade-window.test.ts` checks the hashes.

| file | sha256 |
| --- | --- |
| content.js | 2729977a242e0febdc5ce7fefd9e8935b52af828ffe6de7b78acaa27dec86294 |
| styles.css | 779f491b06e3328d13177dd3d49a59ead2e838493934686a506d942ef6df329a |
| assistant/preview.js | 1068f5f1c987f3e05435a54df92cc4c8318e6a745aaf84dc12dacfe326d09879 |
| assistant/preview.css | b4a77773bfa4c2d5942774278e7a3e95db5c51c113c1bd5e18069c4731430dc6 |
| LICENSE | 4287b15a22c9a13bc61d4ce6936af0e2072b120e5fe54cda1113612ba72d047c |
