#!/usr/bin/env bash
# Subsets the self-hosted fonts to the characters the site uses.
# Requires: pip install fonttools brotli. Run after npm install.
set -euo pipefail
cd "$(dirname "$0")/.."
U="U+0020-007E,U+00A0,U+00A9,U+00B0,U+00B7,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2190-2193"
F=node_modules
sub() { pyftsubset "$1" --unicodes="$U" --flavor=woff2 --layout-features='kern,liga,calt,tnum' --output-file="public/fonts/$2"; }
sub $F/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2 inter-var.woff2
sub $F/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2 montserrat-var.woff2
sub $F/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2 plex-mono-400.woff2
sub $F/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2 plex-mono-500.woff2
sub $F/@fontsource/caveat/files/caveat-latin-500-normal.woff2 caveat-500.woff2
ls -la public/fonts
