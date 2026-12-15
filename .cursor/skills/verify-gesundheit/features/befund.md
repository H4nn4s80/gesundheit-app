# Befund

Befund shows an invented coach assessment in sample mode. It does not fetch `assessment.enc.json`.

## Sub-features

- `befund-open` opens the assessment from the tab bar.
- `befund-chart` draws at least one sample chart.

## How to get to it (user POV)

- Choose `Mit Beispieldaten ansehen`, then the `Befund` tab.

## Driving it with drive.mjs

Preconditions:

- Doctor succeeded for this URL.
- The run has not typed a password.

- **Open Befund.** Run `node .cursor/skills/verify-gesundheit/drive.mjs --url http://127.0.0.1:PORT --feature befund --out /tmp/gesundheit-verify/RUN`. Exit 0. `befund.txt` contains `Beurteilung`, `Mittel`, and `Beispiel`. `befund.png` shows that heading.

## Gotchas

- `Frühere Beurteilungen` is a second heading. The script waits for the exact heading `Beurteilung`.
- A missing `assessment.enc.json` on the real unlock path is normal. Sample mode does not read that file. Do not treat a 404 for it, if one appears in the network log, as a failed demo.
