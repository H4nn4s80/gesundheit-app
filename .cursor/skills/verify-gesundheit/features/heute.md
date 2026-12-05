# Heute

Heute is the first screen after sample data loads. It shows the day, step and sleep rings, and the latest sample workout.

## Sub-features

- `heute-open` leaves the lock screen via the sample-data button.
- `heute-rings` shows a step count with a thousands separator.

## How to get to it (user POV)

- On the lock screen, choose `Mit Beispieldaten ansehen`.
- After the app is open, choose the `Heute` tab.

## Driving it with drive.mjs

Preconditions:

- Doctor succeeded for this URL.
- `--out` is an empty directory you created for this run.

- **Open sample data.** The script clicks `Mit Beispieldaten ansehen` and waits for the heading `Heute`.
- **See the rings.** Run `node .cursor/skills/verify-gesundheit/drive.mjs --url http://127.0.0.1:PORT --feature heute --out /tmp/gesundheit-verify/RUN`. Exit 0. `heute.txt` contains `Heute` and `Schritte`. `heute.png` shows the same heading.

## Gotchas

- The lock-screen heading is also `Gesundheit`, not `Heute`. Wait for `Heute`.
- A password unlock is a different path. This map does not cover it. If the demo button is absent, the run fails.
- Step counts use a thousands separator (`8.490`). Do not require a comma.
