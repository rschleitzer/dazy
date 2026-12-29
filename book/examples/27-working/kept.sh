# kept.sh <scenario> -- what the program keeps and reads for its user,
# asked of the application itself (DAZY_APP) without touching anything of
# this machine's: in a directory of its own, which goes again, with a home
# directory of its own in it (home/), so that the configuration directory
# is home/.config/dazy. What differs from machine to machine is taken out
# of what is said: that directory (/somewhere in its place), the port, the
# number of font files.
set -e
world="$(cd "$(mktemp -d)" && pwd -P)"
running=
trap '[ -z "$running" ] || kill "$running" 2> /dev/null; rm -rf "$world"' EXIT
export HOME="$world/home"
unset XDG_CONFIG_HOME
mkdir -p "$HOME" "$world/mybook"
cd "$world"

plain() { sed -e "s|$world/home|home|g" -e "s|$world|/somewhere|g" -e 's/127\.0\.0\.1:[0-9]*/127.0.0.1:PORT/'; }
# started <arguments>: the program started at mybook, its address in $address
started() {
  echo "\$ dazy $* mybook" | sed 's/  */ /g' | plain
  DAZY_DIALOG= "$DAZY_APP/dazy" "$@" mybook > said 2>&1 &
  running=$!
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do grep -q 'dazy: http' said 2> /dev/null && break; sleep 0.25; done
  plain < said
  address="$(sed -n 's/^dazy: //p' said | head -1)"
}
stopped() { kill "$running"; wait "$running" 2> /dev/null || true; running=; }
# asked <path> <what to say of the answer, as JavaScript of `answer`>
asked() { node -e 'fetch(process.argv[1] + process.argv[2]).then(got => got.json()).then(answer => console.log(eval(process.argv[3])))' "$address" "$1" "$2"; }

case "$1" in
  kept)
    started
    stopped
    echo "-- in home/.config/dazy:"
    ( cd home/.config/dazy && ls | sed 's/^/    /' )
    # (the rights of a file, as ls says them: nothing for the group and the others)
    case "$(ls -l home/.config/dazy/instance | cut -c5-10)" in ------) echo "-- instance can be read by: you alone" ;; *) echo "-- instance can be read by: others too" ;; esac
    echo "-- directories:"
    sed 's/^/    /' home/.config/dazy/directories | plain
    ;;
  settings)
    mkdir -p home/.config/dazy words patterns
    # (a dictionary of three words and a file of one pattern, made up)
    printf 'SET UTF-8\n' > words/en_XX.aff
    printf '3\nharbour\ntide\nquay\n' > words/en_XX.dic
    printf 'har1bour\n' > patterns/hyph-en.pat.txt
    printf '{\n  "dictionaries": {\n    "en": "%s/words/en_XX"\n  },\n  "hyphenation": ["%s/patterns"]\n}\n' "$world" "$world" > home/.config/dazy/settings.json
    echo "\$ cat home/.config/dazy/settings.json"
    plain < home/.config/dazy/settings.json
    started
    echo "-- the languages it has a dictionary for: $(asked config 'answer.dictionaries.join(" ")')"
    echo "-- the pattern files it hands to the page: $(asked hyphenation 'answer.map(file => file[0]).join(" ")')"
    stopped
    mkdir more
    printf 'SET UTF-8\n' > more/de_XX.aff
    printf '1\nHafen\n' > more/de_XX.dic
    started --dictionary "de=$world/more/de_XX"
    echo "-- the languages it has a dictionary for: $(asked config 'answer.dictionaries.join(" ")')"
    stopped
    ;;
  fonts)
    started
    echo "-- font files of this machine handed to the page: $(asked fonts 'answer.length > 0 ? "some" : "none"')"
    stopped
    started --no-fonts
    echo "-- font files handed to the page: $(asked fonts 'answer.length')"
    stopped
    mkdir faces
    started --fonts "$world/faces"
    echo "-- font files handed to the page, of a directory that holds none: $(asked fonts 'answer.length')"
    stopped
    ;;
  *) echo "kept.sh: kept, settings or fonts"; exit 2 ;;
esac
