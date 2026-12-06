# Gesundheit verification map

Read this index, then the feature file. Verification stays on invented sample data.

## Baseline preconditions

- Serve this checkout with `python3 -m http.server PORT --bind 127.0.0.1` on a port no other run uses.
- Run the Doctor commands in the skill against that exact URL.
- Do not type the app password. Do not call the Garmin or Withings export.
- Each drive uses its own browser profile. The script already does that.

## Driving conventions

- Start from the lock screen. The script clicks `Mit Beispieldaten ansehen` itself.
- Prefer the role and the German accessible name in the feature file.
- Treat the `drive.mjs` command as the harness. Do not click through a different URL.
- Leave proof files in the `--out` directory.

## Proof and skip reporting

- The text file must contain the words named in the feature, and the png must show the same screen.
- Record the feature id and the URL.
- If the demo button is missing, stop and say the doctor failed. Do not unlock with a password instead.

## Features

- [Heute](./heute.md) is the sample day after the demo button.
- [Befund](./befund.md) is the invented coach assessment.
- [Körper](./koerper.md) is the sample weight chart.
