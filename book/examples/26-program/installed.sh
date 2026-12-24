# installed.sh <scenario> -- the installation script of this tree
# (install.sh, named by DAZY_INSTALL) tried without the network and
# without touching anything of this machine's: in a directory of its own,
# which goes again, with a home directory of its own in it (home/), and
# with a stand-in for what a release holds -- the application as
# app/build.sh built it (DAZY_APP), packed and named as an archive of a
# release is, its checksum beside it (fetched/). What differs from machine
# to machine is taken out of what is said: that directory, the name of the
# system, the port.
set -e
world="$(mktemp -d)"
running=
trap '[ -z "$running" ] || kill "$running" 2> /dev/null; rm -rf "$world"' EXIT
export HOME="$world/home"
unset DAZY_PREFIX DAZY_VERSION DAZY_UNINSTALL XDG_CONFIG_HOME
mkdir -p "$HOME" "$world/fetched"
cd "$world"

# (which system an archive must be named for is asked of the script)
system="$(DAZY_INSTALL_BASE=fetched sh "$DAZY_INSTALL" 2>&1 | sed -n 's/.*holds no archive for \([^ ]*\)$/\1/p')"
plain() { sed -e "s|$world/||g" -e "s|$world||g" -e "s/$system/SYSTEM/g" -e 's/127\.0\.0\.1:[0-9]*/127.0.0.1:PORT/'; }
# pack <release>: the archive of a release of that name, and its checksum
pack() {
  name="dazy-$1-$system"
  mkdir -p "packing/$name"
  cp "$DAZY_APP/dazy-serve" "packing/$name/"
  cp -R "$DAZY_APP/page" "packing/$name/page"
  echo "dazy $1, a stand-in for a release ($system)" > "packing/$name/VERSION"
  tar -czf "fetched/$name.tar.gz" -C packing "$name"
  rm -rf packing
  ( cd fetched && if command -v sha256sum > /dev/null 2>&1; then sha256sum "$name.tar.gz"; else shasum -a 256 "$name.tar.gz"; fi > "$name.tar.gz.sha256" )
}
install() { DAZY_INSTALL_BASE="$world/fetched" sh "$DAZY_INSTALL" "$@" 2>&1 | plain; }
there() {
  if [ ! -d home/.dazy ]; then echo "    (no home/.dazy)"
  elif [ -z "$(ls home/.dazy)" ]; then echo "    (home/.dazy is empty)"
  else ( cd home/.dazy && find . -maxdepth 2 | sort | sed 's|^\./||; /^\.$/d; s|^|    |' ); fi
}
version() { echo "\$ home/.dazy/bin/dazy --version"; home/.dazy/bin/dazy --version 2>&1 | plain; }

case "$1" in
  install)
    pack 2026-01-31-0123abc
    echo "\$ sh install.sh"
    install
    echo "-- in home/.dazy, two levels deep:"
    there
    version
    ;;
  started)
    pack 2026-01-31-0123abc
    install > /dev/null
    mkdir mybook
    echo "\$ mkdir mybook && home/.dazy/bin/dazy mybook"
    DAZY_DIALOG= home/.dazy/bin/dazy mybook > said 2>&1 &
    running=$!
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do grep -q 'dazy: http' said 2> /dev/null && break; sleep 0.25; done
    plain < said
    address="$(sed -n 's/^dazy: //p' said | head -1)"
    node -e 'fetch(process.argv[1]).then(answer => answer.text()).then(text => console.log("-- the page at that address:", /<title>(.*?)<\/title>/.exec(text)[1], "|", /begin a book/.test(text) || /local\.mjs/.test(text) ? "the page of the application" : "another page"))' "$address"
    kill "$running"; wait "$running" 2> /dev/null || true; running=
    echo "-- what the program kept for its user:"
    ( cd home/.config/dazy && ls | sed 's|^|    home/.config/dazy/|' )
    echo "\$ sh install.sh uninstall"
    install uninstall
    echo "-- left in home:"
    ( cd home && find . -maxdepth 2 | sort | sed 's|^\./||; /^\.$/d; s|^|    home/|' )
    ;;
  newer)
    pack 2026-01-31-0123abc
    install > /dev/null
    version
    pack 2026-02-28-4567def
    echo "-- a newer release lies beside it; \$ sh install.sh"
    install | sed -n '/done:/p'
    version
    echo "\$ DAZY_VERSION=2026-01-31-0123abc sh install.sh"
    DAZY_VERSION=2026-01-31-0123abc install | sed -n '/done:/p'
    version
    ;;
  refused)
    pack 2026-01-31-0123abc
    echo more >> "fetched/dazy-2026-01-31-0123abc-$system.tar.gz"
    echo "-- an archive that is not the one its checksum was made of:"
    install || true
    there
    rm fetched/*; pack 2026-01-31-0123abc; rm fetched/*.sha256
    echo "-- an archive without a checksum beside it:"
    install || true
    there
    rm fetched/*
    name="dazy-2026-01-31-0123abc-$system"; mkdir -p "packing/$name"; echo text > "packing/$name/README"
    tar -czf "fetched/$name.tar.gz" -C packing "$name"; rm -rf packing
    ( cd fetched && if command -v sha256sum > /dev/null 2>&1; then sha256sum "$name.tar.gz"; else shasum -a 256 "$name.tar.gz"; fi > "$name.tar.gz.sha256" )
    echo "-- an archive that holds something else:"
    install || true
    there
    rm fetched/*; pack 2026-01-31-0123abc; install > /dev/null
    pack 2026-02-28-4567def; echo more >> "fetched/dazy-2026-02-28-4567def-$system.tar.gz"
    echo "-- a damaged newer one, with an older one installed:"
    install || true
    version
    ;;
  lacking)
    # a release that came out without this system: the newest by its
    # name, with an archive for another system alone -- asked the way the
    # releases of the repository are, by an address (RELEASES in what is
    # said), not as a directory
    asked() { DAZY_INSTALL_BASE="file://$world/fetched" sh "$DAZY_INSTALL" "$@" 2>&1 | grep -v "^curl: " | sed "s|file://$world/fetched|RELEASES|g" | plain; }
    pack 2026-01-31-0123abc
    echo 2026-02-28-4567def > fetched/latest
    : > fetched/dazy-2026-02-28-4567def-another-system.tar.gz
    echo "-- the newest release has no archive for this system yet; \$ sh install.sh"
    asked || true
    there
    echo "\$ DAZY_VERSION=2026-01-31-0123abc sh install.sh"
    DAZY_VERSION=2026-01-31-0123abc asked | sed -n '/done:/p'
    version
    pack 2026-02-28-4567def
    echo "-- the archive for this system was handed in; \$ sh install.sh"
    asked | sed -n '/done:/p'
    version
    ;;
  *) echo "installed.sh: install, started, newer, refused or lacking"; exit 2 ;;
esac
