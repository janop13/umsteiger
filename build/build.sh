#!/bin/sh
# Fahrplan auffrischen: build.sh <gtfs-ordner> <arbeitsordner> (beide absolut). Straßen/Adressen werden nur gebaut, wenn graph.pkl fehlt.
set -e; cd "$(dirname "$0")/.."; R="$PWD"; PY="${PYTHON:-python3}"
if [ ! -f "$2/graph.pkl" ]; then
  mkdir -p "$2/ov"; for t in addr seg water land place infra luname; do (cd "$2" && "$PY" "$R/build/pull_overture.py" $t); done
  "$PY" build/build_graph.py "$2/ov" web/data "$2/graph.pkl"
  "$PY" build/build_places.py "$2/ov" web/data "$2/graph.pkl"; "$PY" build/build_platforms.py "$2/ov" build/bahnsteige.json
fi
"$PY" build/build_net.py "$1" web/data "$2/graph.pkl"
"$PY" build/linien.py "$1" web/data/linien.json
