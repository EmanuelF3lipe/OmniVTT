#!/usr/bin/env bash
# Prepara este PC para compilar o Omni VTT (toolchain GNU do Rust, sem MinGW nem Visual Studio).
# Uso (Git Bash):  bash tools/setup-toolchain.sh      — pode rodar de novo sem problema.
set -e
export PATH="$HOME/.cargo/bin:$PATH"
TC=stable-x86_64-pc-windows-gnu

rustup toolchain install "$TC"
rustup component add llvm-tools --toolchain "$TC"
rustup default "$TC"

# O rustc procura "dlltool.exe" no PATH. O llvm-ar faz esse papel quando o nome do arquivo contém
# "dlltool"; a cópia vai para ~/.cargo/bin, que já está no PATH e não some quando a toolchain atualiza.
BIN="$(rustc +"$TC" --print sysroot)/lib/rustlib/x86_64-pc-windows-gnu/bin"
cp "$BIN/llvm-ar.exe" "$HOME/.cargo/bin/dlltool.exe"
echo "Pronto: $(rustc +"$TC" -V), dlltool em $HOME/.cargo/bin/dlltool.exe"
