#!/bin/sh
set -eu
exe="$1"
prefix="$2"
"$exe" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 8
kill -0 "$pid"
xdotool search --onlyvisible --name 'Osage AI'
import -window root "$prefix.png"
# Fixed 1280x1024 Xvfb screen, 1040x730 default window. Use the local preview only.
xdotool windowfocus "$(xdotool search --onlyvisible --name 'Osage AI' | head -1)"
xdotool mousemove --sync 983 744
sleep 1
xdotool click 1
sleep 7
kill -0 "$pid"
import -window root "$prefix-chat.png"
if [ "$3" = deb ]; then
  xdotool mousemove 635 696 click 1
  sleep 5
fi
if [ "$3" = appimage ] || [ "$3" = deb ]; then
  xdotool mousemove 650 790 click 1
  xdotool type --delay 36 'Local smoke test'
  xdotool key Return
  sleep 6
  kill -0 "$pid"
  import -window root "$prefix-reply.png"
  db="$XDG_DATA_HOME/io.github.flawnesk.osageai/sessions.sqlite3"
  test "$(sqlite3 -readonly "$db" "SELECT count(*) FROM mensagem WHERE papel='assistant' AND length(texto)>2;")" -ge 1
fi
