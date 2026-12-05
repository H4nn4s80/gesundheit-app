#!/usr/bin/env python3
"""Die Tab-Leiste ist der Flex-Fuß .tabDock. Auf .tabDock, .tabs und .tabs::before kein position (außer static), kein transform und kein backdrop-filter."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = ROOT / 'app.css'
SELECTORS = {'.tabDock', '.tabs', '.tabs::before'}
PROVE = ('ff65852', 'dd63a4f')
POSITION_OK = {'static'}
OFF_OK = {'none'}
POSITION_PROPS = {'position'}
TRANSFORM_PROPS = {'transform', '-webkit-transform'}
BLUR_PROPS = {'backdrop-filter', '-webkit-backdrop-filter'}


def strip_comments(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def rules(css):
    css = strip_comments(css)
    found = []
    i, n = 0, len(css)
    while True:
        j = css.find('{', i)
        if j < 0:
            break
        selector = ' '.join(css[i:j].split())
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == '{':
                depth += 1
            elif css[k] == '}':
                depth -= 1
            k += 1
        body = css[j + 1:k - 1]
        if selector.startswith('@'):
            found.extend(rules(body))
        else:
            found.append((selector, body))
        i = k
    return found


def violations(css):
    out = []
    for selector, body in rules(css):
        exact = [part.strip() for part in selector.split(',')]
        if not any(part in SELECTORS for part in exact):
            continue
        for raw in body.split(';'):
            if ':' not in raw or '{' in raw:
                continue
            prop, _, value = raw.partition(':')
            prop, value = prop.strip().lower(), ' '.join(value.lower().split())
            bad = (
                (prop in POSITION_PROPS and value not in POSITION_OK)
                or (prop in TRANSFORM_PROPS and value not in OFF_OK)
                or (prop in BLUR_PROPS and value not in OFF_OK)
            )
            if bad:
                out.append(
                    f'{selector} setzt {prop}: {value}. '
                    'Die Tab-Leiste bleibt der Flex-Fuß .tabDock, ohne position, ohne transform und ohne backdrop-filter. '
                    'iOS löst die Leiste sonst vom unteren Rand.'
                )
    return out


def show(rev):
    return subprocess.check_output(['git', 'show', f'{rev}:app.css'], cwd=ROOT, text=True)


def main():
    if '--prove' in sys.argv:
        missed = []
        for rev in PROVE:
            found = violations(show(rev))
            if not found:
                missed.append(rev)
            else:
                print(f'Beweis {rev}: {len(found)} Treffer. {found[0]}')
        if missed:
            print('Die Prüfung erkennt den alten Stand nicht: ' + ', '.join(missed))
            return 1
        return 0
    found = violations(CSS.read_text(encoding='utf-8'))
    if found:
        print('app.css')
        print('\n'.join(found))
        return 1
    print('ok app.css')
    return 0


if __name__ == '__main__':
    sys.exit(main())
