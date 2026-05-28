# PVR Runner · Ticket Chaser

Static UI screens plus a **Three.js** runner on `site/pages/gameplay.html` (in progress).

## Folder layout

```
index.html               ← intro entry (repo root)
site/
├── css/
│   ├── base.css
│   ├── experience-shared.css   ← app shell, image-CTA sizing, text CTAs, visually-hidden
│   └── pages/
│       ├── intro.css
│       ├── registration.css
│       ├── how-to-play.css
│       ├── leaderboard.css
│       ├── win.css
│       ├── lose.css            ← load after win.css
│       ├── gameplay.css
│       └── desktop.css
├── assets/
│   └── ticket-chaser/   ← WebP UI + 3d/ GLBs for Three.js (see assets/ticket-chaser/README.md)
└── pages/
    ├── registration.html
    ├── how-to-play.html
    ├── gameplay.html
    ├── win.html
    ├── lose.html
    ├── leaderboard.html
    └── desktop.html
```

## Local preview

From the repo root (so `/` serves `index.html` and `site/` paths resolve):

```bash
npx serve .
```

## Deploy (Vercel)

Use the **repository root** as the project root (no “Root Directory” override, or set it to `.`). No build command.

## Firestore indexes (leaderboard global rank)

Global rank uses `getCountFromServer` on `scores` (`score` + `timestamp`). Deploy indexes once per project:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:indexes --project pvr-runner
```

Or open the **Create index** link from the browser console when Firestore returns `failed-precondition`. Indexes can take a few minutes to build.
