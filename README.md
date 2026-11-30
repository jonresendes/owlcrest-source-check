# OwlCrest Source Check

© 2026 Jon Resendes. All rights reserved, except the CRAAP material below. See `LICENCE`.

**CRAAP material.** The CRAAP questions and category descriptions are adapted from
["Evaluating Information – Applying the CRAAP Test"](https://library.csuchico.edu/sites/default/files/craap-test.pdf)
by Sarah Blakeslee, Meriam Library, California State University, Chico, licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: lightly edited for Grade 9 to 12
students and turned into automated checks. This app is not made or endorsed by CSU Chico.
The credit appears in the app's footer, Guide and every source report. Keep it there if you
change the app; the licence requires it.

A CRAAP method source evaluator for Grade 9 to 12 students. It flags every question on the CRAAP
handout (Strong, Adequate, Weak, Missing, or Your call), shows the evidence, asks the student to
finish the judgement, and builds MLA 9, APA 7 and Chicago 17 citations with a double-check prompt.

## Put it on GitHub Pages (same as Summitide)

1. Create a new repository, for example `owlcrest-source-check`.
2. Upload every file in this folder into the repository root (Add file → Upload files).
3. Settings → Pages → Source: Deploy from a branch → main / (root).
4. The app is live at `https://jonresendes.github.io/owlcrest-source-check/`.

On its own, the site works in **paste mode**: the student pastes the link and the article text.
Nothing leaves the device in that mode.

## Turn on link reading (the "crawl")

A page on GitHub Pages is not allowed to read other websites; browsers block it. Reading a link
needs a small helper that runs somewhere else. One is included: `reader/worker.js`, for Cloudflare
Workers (free plan: 100,000 requests a day at the time of writing; check Cloudflare's current terms).

1. Create a free account at cloudflare.com → Workers & Pages → Create → Worker ("Hello World").
2. Name it (for example `source-check-reader`) and Deploy.
3. Edit code → delete what is there → paste the whole of `reader/worker.js` → Deploy.
4. Copy the worker's address (it looks like `https://source-check-reader.<your-name>.workers.dev`).
5. In this folder open `config.js`, put that address in `reader: '…'`, upload `config.js` to GitHub,
   and raise the version in `sw.js`. (This package already has Jon's reader address filled in.)

The reader only answers `https://jonresendes.github.io` (and localhost for testing). If the app
moves to another address, add it to `ALLOWED_ORIGINS` at the top of the reader code, or add a
Worker variable named `ALLOWED_ORIGINS`.

The reader only fetches pages and hands the text back; the CRAAP analysis runs in the student's
browser. (Version 1.1 analysed on Cloudflare and went over the free plan's processing limit.)
The app and `worker.js` must come from the same package.

The reader was tested here by calling the built file directly. It has not been deployed to
Cloudflare or run against live websites, so check a few real sources after step 5.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The app. Colours are in `:root` at the top of `styles.css`. |
| `cite.js` | MLA, APA and Chicago formatting. The patterns it follows are written at the top. |
| `engine.js` | The CRAAP checks, built from `source/lib` (do not edit by hand). |
| `config.js` | Reader address, owner name, optional "Back to Summitide" link. |
| `crest.png`, `icon-192.png`, `icon-512.png` | The OwlCrest crest and icons, copied unchanged from Summitide. |
| `manifest.json`, `sw.js` | Install and offline support. Raise `VERSION` in `sw.js` on every upload. |

## Running beside Summitide

It is a separate site with its own storage; no Summitide account is used.
- Link to it from Summitide, optionally pre-filled:
  `…/owlcrest-source-check/?project=CHC2D%20Essay&question=…&student=Name&class=CHC2D`
- Set `owlcrestUrl` in `config.js` to show a "Back to Summitide" button.
- Shown inside Summitide in a frame (`?embed=1`), each report has a "Send to Summitide" button that
  posts the report to the page around it (`type: 'owlcrest:source-check:report'`). Summitide does
  not listen for that yet.

## Privacy

Sources, notes, the student's name and class stay in the browser on that device (local storage).
With link reading on, only the links to fetch go to the reader, which stores nothing; the research
question, notes and the student's name are never sent. Clearing browser data erases the student's work,
so reports should be printed or saved as PDF. This is a new tool holding student work on a device,
and a new third party (Cloudflare) if link reading is on: add both to the data inventory.

## Limits

- The checks gather evidence; they cannot tell whether a claim is true. The report says so and
  sends students off the site to verify.
- Relevance, purpose, tone, fact/opinion and spelling are estimates and are labelled as such.
- Sites that block automated tools, need a login, forbid crawling in robots.txt, are PDFs, or build
  their text with scripts cannot be read from a link; the student is told to paste the text.
- Citations cover a page on a website. Journal articles, books and videos need their own formats.
