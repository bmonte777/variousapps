# Data cleanup (December 2026)

`web/data/castles.json` was cleaned once, by hand-checked script, before the app was published. Every change is listed row by row in [`data-changes.csv`](data-changes.csv) (587 changes, with the value before, the value after and where it came from).

| Problem | Rows | Fix |
|---|---|---|
| Name was just "Castillo" | 51 | Named after the town (`Utrera Castle`); local name from the Spanish Wikidata label, or `Castillo de <town>` |
| Name was "Unnamed castle" | 24 | Basque/Galician Wikidata label where one exists (5); otherwise `Castle in <town>` (19) |
| Cut-off or garbled local name (`Siruela.. Castillo de Almag...`, `MUNERA. Castillo`) | 24 | Rewritten by hand (`Castillo de Almaguer (Siruela)`) |
| Local name starting lower-case (`castillo de Arévalo`) | 214 | First letter capitalised |
| No province / district, or a region in its place (`Andalusia`, `Extremadura`) | 56 | Reverse-geocoded with OpenStreetMap (ISO province code) |
| Spanish row with no autonomous community | 20 | Taken from the province |
| Town empty (118) or holding a province/region name (62) | 177 | Reverse-geocoded with OpenStreetMap; one (Cantillana) from Wikidata |

Notes

- Towns from OpenStreetMap are the locality at the castle's coordinates. For castles in a hamlet this can be the hamlet rather than the municipality.
- A few rows whose town changed point to coordinates in a neighbouring town in Wikidata (for example *Castillo de Villanueva del Fresno* sits at coordinates inside Segura de León). The coordinates were not changed.
- Two pairs of castles share identical coordinates and were left as they are: *Castillo de Bayas* / *Castle of Miranda de Ebro*, and *Castillo de Eván de Abajo* / *Castillo de Eván de Arriba*.
- Portugal has no autonomous communities, so that field stays empty for Portuguese rows.
