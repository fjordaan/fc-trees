# Fulham Cemetery Treetops

Interactive tree map over aerial photos. Plain HTML, CSS and classic scripts with no build step, so it works from GitHub Pages and from `file://` (no `fetch`, no ES modules in the page). See README.md for how to update the data and add photos.

- `index.html`, `style.css`, `js/app.js`: the map page
- `js/shapes.js`: crowns to merged SVG shapes
- `js/geometry.js`: camera model, crown projection, camera solver (shared with the calibration page)
- `calibrate.html`, `js/calibrate.js`: marks calibration points on a photo
- `tools/update-trees.mjs`: tree database to `data/trees.js`
- `data/trees.js`, `photos/photos.js`: generated, do not edit by hand
- `share.jpg`: the link preview picture, named in the `og:` tags in `index.html`
- `original/`: the first version, drawn by hand in Figma. It is a backup: do not change anything in it.

The repository is public. The sheet holds volunteers' names, so write only the columns the map needs to `data/trees.js`, and keep the sheet's address in `.sheet-url` (ignored by git).
