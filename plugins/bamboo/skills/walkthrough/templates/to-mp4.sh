#!/usr/bin/env bash
# Turns each recording (test-results/<test>/video.webm) into videos/<test>.mp4, H.264, which plays
# on phones and in browsers. From the bamboo `walkthrough` skill. Needs ffmpeg.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p videos
found=0
while IFS= read -r -d '' webm; do
  name="$(basename "$(dirname "$webm")")"
  # -nostdin: ffmpeg would otherwise read the list of recordings, and skip some.
  ffmpeg -nostdin -loglevel error -y -i "$webm" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "videos/$name.mp4"
  echo "videos/$name.mp4"
  found=1
done < <(find test-results -name '*.webm' -print0 | sort -z)
[ "$found" = 1 ] || { echo "no recordings in test-results/" >&2; exit 1; }
