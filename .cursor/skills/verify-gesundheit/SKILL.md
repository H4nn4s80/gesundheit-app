---
name: verify-gesundheit
description: Drive the Gesundheit static web app in demo mode through headless Chrome. Use when changing the lock screen, Heute, Befund, Körper, or any shared layout those screens render.
---

# Verify Gesundheit

The app is a static site. A person opens `index.html`, unlocks with a password, or looks at invented sample data. Verification uses only the sample-data button. It does not type a password and does not decrypt `data.enc.json`.

Two runs need two ports. Do not point a second drive at a server you did not start.

## Launch

From the repo root, pick a free port and remember the pid:

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Ready means `curl -sf -o /dev/null -w '%{http_code}' http://127.0.0.1:4173/index.html` prints `200` and the body of `http://127.0.0.1:4173/` contains `Mit Beispieldaten ansehen`. No migration and no seed file. The sample data is inside `app.js`.

Install the driver once next to this skill if `playwright-core` is not already resolvable from the skill directory:

```bash
npm install --prefix .cursor/skills/verify-gesundheit playwright-core@1.49.1
```

`google-chrome` must be on `PATH` or at `/usr/local/bin/google-chrome`.

## Doctor

```bash
curl -sf http://127.0.0.1:4173/index.html | grep -q 'id="demoBtn"'
curl -sf http://127.0.0.1:4173/app.js | grep -o "APP_VERSION = '[^']*'"
```

The first command exits 0 only when this server is the Gesundheit lock screen. The second prints the version the server is actually serving. If either fails, do not drive the page.

## Drive

```bash
node .cursor/skills/verify-gesundheit/drive.mjs --url http://127.0.0.1:4173 --feature heute --out /tmp/gesundheit-verify/$RUN
```

`--feature` is `heute`, `befund`, or `koerper`. The script opens a fresh browser profile, clicks `Mit Beispieldaten ansehen`, then opens that tab. Exit 0 means the feature text was present and the page raised no error. It writes `$OUT/<feature>.txt`, `$OUT/<feature>.aria.txt`, `$OUT/<feature>.png`, and `$OUT/<feature>.json`.

## Evidence

Keep the four files above. The text file is the visible result after the click. The png shows the same screen. A proof that only screenshots the lock screen is not a proof. Demo mode must not write `data.enc.json` or `assessment.enc.json`; those files stay as they were before launch.

## Cleanup

Stop the server with the pid you started (`kill $PID`). Do not kill every `python3`. Do not delete `/tmp/gesundheit-verify/$RUN`.

## Helpers

`drive.mjs` is the only helper. Invocation is the command in Drive.
