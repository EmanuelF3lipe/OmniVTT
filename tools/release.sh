#!/usr/bin/env bash
# Gera OmniVTT.exe (com ícone) e OmniVTT-Setup.exe (instalador) na pasta do projeto.
# Uso (Git Bash):  bash tools/release.sh
set -e
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"
command -v dlltool >/dev/null || bash tools/setup-toolchain.sh   # PC novo: prepara a toolchain

cargo build --release                                              # 1) o programa
(cd installer && cargo build --release --bin seticon)             # 2) ferramenta de ícone
SETICON=installer/target/release/seticon.exe
"$SETICON" target/release/OmniVTT.exe branding/omni.ico           # 3) ícone no programa
touch installer/src/setup.rs                                     # o cargo não percebe que o .exe embutido mudou
(cd installer && cargo build --release --bin OmniVTT-Setup)       # 4) instalador (embute o programa já com ícone)
"$SETICON" installer/target/release/OmniVTT-Setup.exe branding/omni.ico
cp target/release/OmniVTT.exe OmniVTT.exe 2>/dev/null || cp target/release/OmniVTT.exe OmniVTT-novo.exe
cp installer/target/release/OmniVTT-Setup.exe OmniVTT-Setup.exe
ls -la OmniVTT*.exe
