#!/usr/bin/env bash
# Stage but do not deploy an exact tracked Site revision plus verified catalog assets.
set -euo pipefail
if [[ $# -ne 5 ]]; then echo 'Usage: package-release.sh SOURCE_REPO COMMIT PRIVATE_CATALOG CHECKSUM_LIST NEW_STAGE' >&2; exit 2; fi
repo=$(realpath "$1"); revision=$2; catalog=$(realpath "$3"); sums=$(realpath "$4"); stage=$5
[[ "$revision" =~ ^[0-9a-f]{40}$ && ! -e "$stage" && -d "$(dirname "$stage")" ]]
[[ -f "$catalog/manifest.json" && -f "$sums" ]]
[[ $(wc -l < "$sums") -eq 2710 ]]
[[ $(sha256sum "$sums" | cut -d' ' -f1) = 6b46bdd6e3feb21b8a80803efa63b84e0d0a02b2954d26e4495ef46731c60ff0 ]]
[[ $(sha256sum "$catalog/manifest.json" | cut -d' ' -f1) = 26cd9958bf31b538314b65f7e22420f7cde8fface65aeca51e295a070956f0ee ]]
(cd "$catalog" && sha256sum --quiet -c "$sums")
[[ $(find "$catalog" -type f | wc -l) -eq 2710 ]]
[[ -z $(find "$catalog" -type l -print -quit) ]]
mkdir -m 700 "$stage"; mkdir -m 700 "$stage/public"
# Only previously served static paths, not private source/runtime/tests or .git.
git -C "$repo" archive "$revision" _headers assets community.html community diamond-favicon-frames.json icons index.html jeffrey-gustave.html manifest.webmanifest private.html profile-photo robots.txt site-chat sitemap.xml sw.js | tar -x -C "$stage/public"
git -C "$repo" archive "$revision" functions | tar -x -C "$stage"
mkdir "$stage/public/assets/discovery-v2"
cp -a "$catalog/." "$stage/public/assets/discovery-v2/"
(cd "$stage/public/assets/discovery-v2" && sha256sum --quiet -c "$sums")
printf 'Stage prepared: %s\nSource commit: %s\nPublic static assets: %s\n' "$stage" "$revision" "$(find "$stage/public" -type f | wc -l)"
# No deployment call is made by this script. The functions/ tree remains
# adjacent to public/ for the existing verified Pages Functions deploy path.
