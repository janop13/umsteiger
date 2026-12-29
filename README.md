# Wohin?
ÖPNV-Router für Berlin, der Roller, Auto und knappe Umstiege mitrechnet. Läuft komplett im Browser.

- `web/` – die App (statisch, kein Server nötig). `engine.js` ist der Router (Web Worker), `app.js` die Oberfläche.
- `web/data/` – `net.bin` (VBB-Fahrplan, Umstiegszeiten), `graph.bin` (Straßen), `addr.bin` (Adressen), `places.bin` (rund 73.000 Orte).
- `build/` – erzeugt die Daten. Python mit `numpy scipy pyarrow`. `sh build/build.sh <gtfs-ordner> <arbeitsordner>`
- `test/` – `node test/try.js`, `node test/guide.js`, `node test/sprint.js`, `node test/ui.js <bilderordner>`

Live-Daten: `v6.vbb.transport.rest`, bei Verzögerung zusätzlich `v6.bvg.transport.rest`, zuletzt Transitous (nur echte Live-Einträge). Fahrplan: VBB (CC BY 4.0). Straßen/Adressen: © OpenStreetMap-Mitwirkende, Overture Maps.

Die Geschäftsgebiete von Dott und Nextbike kommen über Transitous (`/api/v1/rentals`). Für Lime, Bolt, Miles und Emmy gibt es in Berlin keine offene Quelle, dort gelten Ortsteil-Listen aus den Einstellungen. Preise spielen bei der Suche keine Rolle. Das Wetter (Open-Meteo) stellt bei Regen Scooter, Moped und Rad nach hinten.

Tests: `test/fahrt.js` simuliert eine Fahrt mit GPS, Tunnel, Verspätung und verpasstem Ausstieg, `test/gebiet.js` prüft Geschäftsgebiete, `test/ausfall.js` ausgefallene Live-Dienste, `test/fahrzeuge.js` den Umschalter, `test/balken.js` die Minuten in den Balken, `test/menue.js` Einstellungen, Orte und Standort, `test/start.js` Bereiche, Vorlieben, spätere Fahrten und gemerkte Routen, `test/extra.js` Treffpunkt, letzte Fahrt und Regen.

`test/start.js` prüft Startseite, Ortssuche, gemerkte Routen, andere Bahnen und das Umstellen einzelner Stücke. Direkt öffnen mit Strecke: `#von=…&nach=…&an=2027-01-13T12:30`.

„Vorne, Mitte, hinten aussteigen“ kommt aus der Lage der Treppen und Aufzüge auf dem Bahnsteig (VBB-Wegedaten, Bahnsteigumrisse aus OpenStreetMap in `build/bahnsteige.json`).
