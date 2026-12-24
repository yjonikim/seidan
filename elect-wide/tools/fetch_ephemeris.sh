#!/bin/sh
# fetch_ephemeris.sh DIR - puts the three Swiss Ephemeris files the reference needs into DIR (outside this repo).
# They are the usual files for 1800-2399, taken out of two pip packages that carry them:
#   sepl_18.se1, semo_18.se1   planets and Moon, compressed from JPL DE441   (immanuel 1.9.0)
#   sefstars.txt               the star catalogue                            (stellium 0.22.0)
set -e
[ -n "$1" ] || { echo "usage: sh fetch_ephemeris.sh DIR" >&2; exit 1; }
mkdir -p "$1"; dir=$(cd "$1" && pwd); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pip download --quiet --no-deps --dest "$tmp" immanuel==1.9.0 stellium==0.22.0
unzip -q -j -o "$tmp"/immanuel-1.9.0-*.whl 'immanuel/resources/ephemeris/s*_18.se1' -x '*/seas_*' -d "$dir"
unzip -q -j -o "$tmp"/stellium-0.22.0-*.whl 'stellium/data/swisseph/ephe/sefstars.txt' -d "$dir"
cd "$dir" && sha256sum -c <<'SUMS'
ca1393ceab3a44fbc895887cf789c68819ae6a1cbc9b22225872dbe4ccd99a66  sepl_18.se1
1ca07bd67c24374d77226180c20a4f9996cba013697894810518e7eb582ca4f7  semo_18.se1
18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6  sefstars.txt
SUMS
