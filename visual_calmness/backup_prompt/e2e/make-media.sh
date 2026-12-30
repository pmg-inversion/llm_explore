#!/bin/sh
# Turns the raw clips from record.mjs into MP4 (H.264, for players) and GIF (plays inline in Markdown).
# Run inside the Playwright image, from this folder: needs ffmpeg (installed here if missing).
set -e
DIR=${OUT:-../examples}/motion
command -v ffmpeg >/dev/null || { apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg >/dev/null; }
while read -r name ss; do
  [ -f "$DIR/raw/$name.webm" ] || continue
  ffmpeg -nostdin -loglevel error -y -ss "$ss" -i "$DIR/raw/$name.webm" -c:v libx264 -pix_fmt yuv420p -crf 31 -preset slow -movflags +faststart -an "$DIR/$name.mp4"
  ffmpeg -nostdin -loglevel error -y -ss "$ss" -i "$DIR/raw/$name.webm" \
    -vf "fps=8,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" \
    "$DIR/$name.gif"
  echo "$name: $(du -h "$DIR/$name.gif" | cut -f1) gif, $(du -h "$DIR/$name.mp4" | cut -f1) mp4"
done < "$DIR/raw/trim.txt"
rm -rf "$DIR/raw"
