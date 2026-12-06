# Körper

Körper shows the sample weight and a 90-day chart.

## Sub-features

- `koerper-open` opens the body tab from the sample day.
- `koerper-weight` shows a weight in kilograms.

## How to get to it (user POV)

- Choose `Mit Beispieldaten ansehen`, then the `Körper` tab.

## Driving it with drive.mjs

Preconditions:

- Doctor succeeded for this URL.

- **Open Körper.** Run `node .cursor/skills/verify-gesundheit/drive.mjs --url http://127.0.0.1:PORT --feature koerper --out /tmp/gesundheit-verify/RUN`. Exit 0. `koerper.txt` contains `Körper` and `kg`. `koerper.png` shows the weight.

## Gotchas

- The tab name is `Körper` with ö. A search for `Korper` does not match the accessible name.
- The kilograms line uses a decimal comma (`79,6 kg`). Do not require a dot.
