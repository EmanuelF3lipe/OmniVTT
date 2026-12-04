#!/usr/bin/env bash
# Monta o ícone e o logo do Omni (marca "Noite índigo", 3.0) a partir de branding/icon-{16,24,32,48,64,256}.png:
# branding/omni.ico, branding/logo.png, web/logo.png e web/favicon.png.
# Os PNGs saem de tools/brand-icon.html (abra no navegador e clique em "Baixar todos"; salve em branding/).
# Uso (Git Bash):  bash tools/brand-icons.sh
set -e
cd "$(dirname "$0")/.."
for s in 16 24 32 48 64 256; do [ -f "branding/icon-$s.png" ] || { echo "falta branding/icon-$s.png (gere com tools/brand-icon.html)"; exit 1; }; done
cp branding/icon-256.png branding/logo.png
cp branding/icon-256.png web/logo.png
cp branding/icon-64.png web/favicon.png
node tools/make-ico.js branding/omni.ico branding/icon-16.png branding/icon-24.png branding/icon-32.png branding/icon-48.png branding/icon-64.png branding/icon-256.png
echo "omni.ico, logo.png e favicon.png prontos — rode bash tools/release.sh para pôr o ícone nos .exe"
