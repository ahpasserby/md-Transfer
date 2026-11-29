#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")" && pwd -P)
die() { printf '%s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

# Bootstrap Python first so installation and runtime read exactly the same fields.
case "$(uname -s)" in
  Darwin) platform=mac ;;
  Linux) platform=linux ;;
  *) die "Native installer supports macOS and Debian Linux." ;;
esac
as_root() { if [[ $(id -u) == 0 ]]; then "$@"; else sudo "$@"; fi; }
if ! have python3; then
  if [[ $platform == mac ]]; then brew install python
  else as_root apt-get update && as_root apt-get install -y python3; fi
fi
setting() { python3 "$root/settings.py" "$1"; }
bindir=${MD_TRANSFER_BIN_DIR:-$(setting binDir)}
pandoc_bin=$(setting pandoc)
tex=$(setting xelatex)
browser=$(setting browserPath)
if [[ -n $browser && ! -x $browser ]]; then die "Configured browser does not exist: $browser"; fi
recent_node() { have node && node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 18 ? 1 : 0)' && have npm; }
recent_pandoc() {
  have "$pandoc_bin" && "$pandoc_bin" --version | python3 -c '
import re, sys
m = re.search(r"^pandoc (\d+)\.(\d+)(?:\.(\d+))?", sys.stdin.read())
sys.exit(0 if m and tuple(int(v or 0) for v in m.groups()) >= (3, 8, 3) else 1)'
}
# MacTeX may have just been installed in the current shell.
if [[ $platform == mac && -d /Library/TeX/texbin ]]; then export PATH="$PATH:/Library/TeX/texbin"; fi

if [[ $platform == mac ]]; then
  have fc-list || brew install fontconfig
  if [[ -z $(fc-list -f '%{family}' ':family=JetBrains Mono') ]]; then brew install --cask font-jetbrains-mono; fi
  if ! have soffice && [[ ! -x /Applications/LibreOffice.app/Contents/MacOS/soffice && ! -x ${SOFFICE_PATH:-} ]]; then
    brew install --cask libreoffice
  fi
  recent_node || brew install node
  recent_pandoc || brew install pandoc
  have "$tex" || brew install --cask mactex-no-gui
  if [[ -z $browser ]]; then
    found=''
    for app in 'Microsoft Edge' 'Google Chrome' Chromium Firefox; do
      if [[ -d "/Applications/$app.app" ]]; then found=yes; break; fi
    done
    if [[ -z $found ]]; then brew install --cask google-chrome; fi
  fi
  export PATH="$PATH:/Library/TeX/texbin"
else
  [[ -f /etc/debian_version ]] || die "The Linux installer requires Debian with apt."
  packages=()
  recent_node || packages+=(nodejs npm)
  for pkg in libreoffice-impress texlive-xetex texlive-lang-chinese texlive-latex-extra texlive-fonts-recommended lmodern fontconfig fonts-jetbrains-mono fonts-texgyre fonts-noto-cjk ca-certificates; do
    if [[ $(dpkg-query -W -f='${db:Status-Status}' "$pkg" 2>/dev/null || true) != installed ]]; then packages+=("$pkg"); fi
  done
  if [[ -z $browser ]] && ! have chromium && ! have google-chrome && ! have firefox; then packages+=(chromium); fi
  if ! have curl; then packages+=(curl); fi
  if (( ${#packages[@]} )); then
    as_root apt-get update
    as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "${packages[@]}"
  fi
  if ! recent_pandoc; then
    arch=$(dpkg --print-architecture)
    case "$arch" in
      amd64) checksum=d7fac78b58b8c8da39254955eff321233ab97d74e8b2d461c0f0719a1fb5f357 ;;
      arm64) checksum=566334d71769d15dfabf6514882ad6a41d57c0400ded1b6677bd72de7ec66a3d ;;
      *) die "Install Pandoc >= 3.8.3 for $arch and run install.sh again." ;;
    esac
    temp=$(mktemp -d)
    trap 'rm -rf "$temp"' EXIT
    deb="pandoc-3.8.3-1-$arch.deb"
    curl -fsSL --retry 3 "https://github.com/jgm/pandoc/releases/download/3.8.3/$deb" -o "$temp/$deb"
    printf '%s  %s\n' "$checksum" "$temp/$deb" | sha256sum -c -
    as_root apt-get install -y "$temp/$deb"
  fi
fi
recent_node || die "Node.js >= 18 and npm are required."
recent_pandoc || die "Set pandoc to an executable >= 3.8.3 in config.local.json."
have "$tex" || die "XeLaTeX is missing. Set xelatex in config.local.json."
if [[ $tex == */* ]]; then export PATH="$(dirname "$tex"):$PATH"; fi
if [[ $platform == mac ]] && have tlmgr; then
  tex_packages=()
  for pair in 'lmodern.sty:lm' 'xeCJK.sty:xecjk' 'fvextra.sty:fvextra' 'titlesec.sty:titlesec' 'tcolorbox.sty:tcolorbox' 'eso-pic.sty:eso-pic' 'FandolHei-Regular.otf:fandol' 'texgyretermes-regular.otf:tex-gyre'; do
    kpsewhich "${pair%:*}" >/dev/null || tex_packages+=("${pair#*:}")
  done
  if (( ${#tex_packages[@]} )); then as_root "$(command -v tlmgr)" install "${tex_packages[@]}"; fi
fi
missing=()
for file in lmodern.sty xeCJK.sty fvextra.sty titlesec.sty tcolorbox.sty eso-pic.sty FandolHei-Regular.otf texgyretermes-regular.otf; do
  kpsewhich "$file" >/dev/null || missing+=("$file")
done
if (( ${#missing[@]} )); then
  die "Your TeX installation is incomplete (${missing[*]}). Install full MacTeX or the TeX Live collections listed in README.md."
fi

mkdir -p "$bindir"
for cmd in md2ppt md2pdf; do
  dest="$bindir/$cmd"
  if [[ -L $dest && $dest -ef "$root/$cmd/$cmd" ]]; then continue; fi
  [[ ! -e $dest && ! -L $dest ]] || die "$dest already exists. Select a different MD_TRANSFER_BIN_DIR."
done
npm ci --prefix "$root/md2ppt" --no-audit --no-fund
for cmd in md2ppt md2pdf; do
  if [[ ! -L "$bindir/$cmd" ]]; then ln -s "$root/$cmd/$cmd" "$bindir/$cmd"; fi
done
printf 'Installed md2ppt and md2pdf in %s (Night Owl).\n' "$bindir"
case ":${PATH}:" in *":$bindir:"*) ;; *) printf 'Add to your shell: export PATH=%q:$PATH\n' "$bindir" ;; esac
