#!/bin/sh
# dazy installer for macOS and Linux -- https://github.com/rschleitzer/dazy
#
#   curl -fsSL https://raw.githubusercontent.com/rschleitzer/dazy/main/install.sh | sh
#
# Installs the editor into ~/.dazy with NO sudo and nothing built: the
# program that serves the editor's page to a browser of this machine, the
# page itself (the editor, the engine that sets the pages, the outfit for
# DocBook), and a command `dazy`. It takes the archive of the newest release
# for this system --
#   macOS on Apple silicon (darwin-arm64),
#   Linux on x86-64 (linux-x86_64) and on arm64 (linux-aarch64)
# (for a Mac with an Intel processor the release 2026-12-29-e93ed2b is the
# last; the script says so there, with the line that installs it)
# -- holds it against the checksum published beside it, starts the program
# once to see that it runs here, and only then puts it in the place of an
# older one. Nothing is changed outside that directory: the line that puts
# `dazy` on the PATH is SAID, not written anywhere.
#
# Then:
#   ~/.dazy/bin/dazy <directory>      the editor at a directory; it says an
#                                     address of this machine to open in a
#                                     browser. In an empty directory the
#                                     page offers "begin a book here".
#
# Environment:
#   DAZY_PREFIX         where it is installed (default ~/.dazy)
#   DAZY_VERSION        the release to take, by its name (2026-12-24-0123abc);
#                       default: the newest
#   DAZY_INSTALL_BASE   where the archive and its checksum lie, in place of
#                       the releases on GitHub: a directory of this machine,
#                       or an address under which they lie side by side
#                       (with a file `latest` that names the newest)
#
# Uninstall:
#   curl -fsSL https://raw.githubusercontent.com/rschleitzer/dazy/main/install.sh | sh -s -- uninstall
#   (or remove ~/.dazy by hand; what the program keeps for you -- the
#   directories opened last -- lies in ~/.config/dazy and is said, not removed)
#
# Layout:  <prefix>/app      the archive as it unpacks: dazy-serve, page/,
#                            the licences, VERSION
#          <prefix>/bin/dazy the command
#
# The programs are not signed. Fetched by this script they start as any
# program of yours does; an archive fetched with a browser is held back by
# macOS until it is allowed (the README says how).
set -eu

REPOSITORY="rschleitzer/dazy"
say() { printf 'dazy-install: %s\n' "$*"; }
fail() { printf 'dazy-install: error: %s\n' "$*" >&2; exit 1; }

PREFIX="${DAZY_PREFIX:-${HOME:?no HOME}/.dazy}"
kept="${XDG_CONFIG_HOME:-$HOME/.config}/dazy"

# ---- uninstall
if [ "${1:-}" = uninstall ] || [ "${DAZY_UNINSTALL:-}" = 1 ]; then
  if [ ! -d "$PREFIX/app" ] && [ ! -e "$PREFIX/bin/dazy" ]; then say "nothing is installed in $PREFIX"; exit 0; fi
  rm -rf "$PREFIX/app" "$PREFIX/app.new" "$PREFIX/app.old"
  rm -f "$PREFIX/bin/dazy"
  rmdir "$PREFIX/bin" 2> /dev/null || true
  rmdir "$PREFIX" 2> /dev/null || true
  say "removed from $PREFIX"
  [ ! -d "$kept" ] || say "what the program kept for you is still there: $kept  (rm -r it, if you want it gone)"
  say "a line that put $PREFIX/bin on your PATH is yours to take out"
  exit 0
fi

# ---- the system, and the machine -- not the shell's: a shell run by
# Rosetta on Apple silicon says x86_64
case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "there is no archive for $(uname -s): on Windows install.ps1 installs it; elsewhere dazy is built from its sources (README)" ;;
esac
machine="$(uname -m)"
if [ "$os" = darwin ] && [ "$(sysctl -n sysctl.proc_translated 2> /dev/null || echo 0)" = 1 ]; then machine=arm64; fi
case "$machine" in
  arm64|aarch64) if [ "$os" = linux ]; then arch=aarch64; else arch=arm64; fi ;;
  x86_64|amd64) arch=x86_64 ;;
  *) fail "there is no archive for a $machine machine: dazy is built from its sources there (README)" ;;
esac
SYSTEM="$os-$arch"

# ---- what fetches, and what counts
if command -v curl > /dev/null 2>&1; then
  # (there are curls that say 0 of a file that is not there when they were
  # told to try again: what came is asked too)
  fetch() { curl -fsSL --retry 3 -o "$2" "$1" && [ -s "$2" ]; }
  redirected() { curl -fsSLI -o /dev/null -w '%{url_effective}' "$1"; }
elif command -v wget > /dev/null 2>&1; then
  fetch() { wget -q -O "$2" "$1"; }
  redirected() { wget -q -S --spider "$1" 2>&1 | sed -n 's/^ *[Ll]ocation: *//p' | tail -1 | tr -d '\r'; }
else
  fetch() { fail "neither curl nor wget is here to fetch with"; }
  redirected() { fetch; }
fi
command -v tar > /dev/null 2>&1 || fail "no tar to unpack with"
if command -v sha256sum > /dev/null 2>&1; then sha() { sha256sum "$1" | cut -d' ' -f1; }
elif command -v shasum > /dev/null 2>&1; then sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
else fail "neither sha256sum nor shasum is here to check the archive with"; fi

BASE="${DAZY_INSTALL_BASE:-}"
VERSION="${DAZY_VERSION:-}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/dazy-install.XXXXXX")"
trap 'rm -rf "$WORK"; [ -z "${NEW:-}" ] || rm -rf "$NEW"' EXIT

# ---- a Mac with an Intel processor: one release is the last for it. A
# release that is named, or a place of one's own, is taken as it is said
if [ "$SYSTEM" = darwin-x86_64 ] && [ -z "$VERSION" ] && [ -z "$BASE" ]; then
  fail "there is no archive for Macs with an Intel processor any more; 2026-12-29-e93ed2b is the last release that has one:
  curl -fsSL https://raw.githubusercontent.com/$REPOSITORY/main/install.sh | DAZY_VERSION=2026-12-29-e93ed2b sh"
fi

# ---- which release: the one named, else the newest
if [ -z "$VERSION" ]; then
  if [ -z "$BASE" ]; then
    # (the address the newest release is shown at ends with its name)
    at="$(redirected "https://github.com/$REPOSITORY/releases/latest" || true)"
    VERSION="${at##*/tag/}"
    [ -n "$at" ] && [ "$VERSION" != "$at" ] || fail "cannot read which release is the newest (https://github.com/$REPOSITORY/releases) -- set DAZY_VERSION to its name"
  elif [ -d "$BASE" ]; then
    if [ -f "$BASE/latest" ]; then VERSION="$(tr -d '[:space:]' < "$BASE/latest")"
    else
      newest="$(ls "$BASE" | sed -n "s/^dazy-\(.*\)-$SYSTEM\.tar\.gz\$/\1/p" | sort | tail -1)"
      VERSION="$newest"
    fi
    [ -n "$VERSION" ] || fail "$BASE holds no archive for $SYSTEM"
  else
    fetch "$BASE/latest" "$WORK/latest" || fail "cannot read which release is the newest ($BASE/latest) -- set DAZY_VERSION to its name"
    VERSION="$(tr -d '[:space:]' < "$WORK/latest")"
  fi
fi
ARCHIVE="dazy-$VERSION-$SYSTEM.tar.gz"

# ---- the archive and its checksum
if [ -n "$BASE" ] && [ -d "$BASE" ]; then
  [ -f "$BASE/$ARCHIVE" ] || fail "no $BASE/$ARCHIVE"
  [ -f "$BASE/$ARCHIVE.sha256" ] || fail "no $BASE/$ARCHIVE.sha256: an archive is not installed unchecked"
  cp "$BASE/$ARCHIVE" "$BASE/$ARCHIVE.sha256" "$WORK/"
else
  from="${BASE:-https://github.com/$REPOSITORY/releases/download/$VERSION}"
  say "fetching $from/$ARCHIVE"
  fetch "$from/$ARCHIVE" "$WORK/$ARCHIVE" \
    || fail "the release $VERSION has no archive for $SYSTEM ($from/$ARCHIVE): a release before the application was handed out, a name that is none, or a release this system's archive is still to be handed in to -- then run this again later, or take the release before it with DAZY_VERSION=<its name>; https://github.com/$REPOSITORY/releases lists them"
  fetch "$from/$ARCHIVE.sha256" "$WORK/$ARCHIVE.sha256" || fail "no checksum beside the archive ($from/$ARCHIVE.sha256): it is not installed unchecked"
fi
want="$(cut -d' ' -f1 < "$WORK/$ARCHIVE.sha256" | tr -d '[:space:]')"
got="$(sha "$WORK/$ARCHIVE")"
[ -n "$want" ] && [ "$got" = "$want" ] || fail "checksum mismatch for $ARCHIVE -- the download is damaged, or not the one published (nothing was installed)"

# ---- unpacked beside the place it goes to, and started once
mkdir -p "$PREFIX"
NEW="$PREFIX/app.new"
rm -rf "$NEW"
mkdir -p "$NEW"
# (-o: the files are the user's who installs, whoever packed them)
tar -xzof "$WORK/$ARCHIVE" -C "$NEW" || fail "$ARCHIVE did not unpack"
# (the archive holds one directory, named as it is)
inner="$NEW/dazy-$VERSION-$SYSTEM"
[ -x "$inner/dazy-serve" ] && [ -f "$inner/page/index.html" ] || fail "the archive is not the application: no dazy-serve with its page"
said="$("$inner/dazy-serve" --version 2>&1)" || fail "the program does not start on this machine: $said"

# ---- into place: only now is what was installed touched
rm -rf "$PREFIX/app.old"
[ ! -d "$PREFIX/app" ] || mv "$PREFIX/app" "$PREFIX/app.old"
mv "$inner" "$PREFIX/app"
rm -rf "$NEW" "$PREFIX/app.old"
NEW=""
mkdir -p "$PREFIX/bin"
cat > "$PREFIX/bin/dazy" <<'SH'
#!/bin/sh
# dazy [<directory> [document [stylesheet [declaration]]]] -- the editor at a
# directory of this machine; it says the address to open in a browser.
here="$(cd "$(dirname "$0")/.." && pwd)"
exec "$here/app/dazy-serve" --page "$here/app/page" "$@"
SH
chmod +x "$PREFIX/bin/dazy"

shown="$PREFIX"
case "$PREFIX" in "$HOME"/*) shown="~${PREFIX#"$HOME"}" ;; esac
echo
say "done: $said"
echo "  installed in $shown (the licences and VERSION lie in $shown/app)"
echo
echo "  Begin:      mkdir mybook && $shown/bin/dazy mybook"
echo "              open the address it says in a browser, and there: \"begin a book here\""
echo "  On PATH:    export PATH=\"$PREFIX/bin:\$PATH\"      (a line for your shell's profile; then: dazy mybook)"
echo "  Again:      this script, to take a newer release"
echo "  Uninstall:  curl -fsSL https://raw.githubusercontent.com/$REPOSITORY/main/install.sh | sh -s -- uninstall"
