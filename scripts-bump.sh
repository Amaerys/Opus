#!/bin/sh
# Before every deploy, AFTER THE LAST EDIT: write every file of the app with the start of its SHA-256 into the service worker, name its
# cache after them, and write the release's name into the page. The worker takes a release over only when each file it fetched
# matches (docs/sw.js), so a release bumped before its last edit is never accepted by any device.
cd "$(dirname "$0")" || exit 1
LIST=$(cd docs && for f in css/app.css $(ls js/*.js) $(ls icons/*) manifest.webmanifest manifest-kit.webmanifest vendor/reader/reader.bin; do printf "'./%s': '%s', " "$f" "$(sha256sum "$f" | cut -c1-16)"; done)
H=$( (cat docs/js/*.js docs/css/app.css docs/manifest.webmanifest docs/manifest-kit.webmanifest docs/icons/* docs/vendor/reader/reader.bin; grep -v 'name="release"' docs/index.html) | sha256sum | cut -c1-10)
sed -i "s|<meta name=\"release\" content=\"[^\"]*\">|<meta name=\"release\" content=\"$H\">|" docs/index.html
sed -i "s|^const FILES = {.*};|const FILES = { './': 'has:content=\"$H\"', ${LIST%, } };|" docs/sw.js
sed -i "s/^const CACHE = 'mandarin-[^']*';/const CACHE = 'mandarin-$H';/" docs/sw.js
echo "sw cache: mandarin-$H"
