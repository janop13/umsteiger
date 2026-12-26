# Umsteiger
ÖPNV-Router für Berlin, der Roller, Auto und knappe Umstiege mitrechnet. Läuft komplett im Browser.

- `web/` – die App (statisch, kein Server nötig). `engine.js` ist der Router (Web Worker), `app.js` die Oberfläche.
- `web/data/` – `net.bin` (VBB-Fahrplan, Umstiegszeiten), `graph.bin` (Straßen), `addr.bin` (Adressen).
- `build/` – erzeugt die Daten. Python mit `numpy scipy pyarrow`. `sh build/build.sh <gtfs-ordner> <arbeitsordner>`
- `test/` – `node test/try.js`, `node test/guide.js`, `node test/sprint.js`, `node test/ui.js <bilderordner>`

Live-Daten: `v6.vbb.transport.rest`, bei Verzögerung zusätzlich `v6.bvg.transport.rest`, zuletzt Transitous (nur echte Live-Einträge). Fahrplan: VBB (CC BY 4.0). Straßen/Adressen: © OpenStreetMap-Mitwirkende, Overture Maps.
