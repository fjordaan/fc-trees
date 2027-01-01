# Fulham Cemetery Treetops

An interactive map of the trees in Fulham Cemetery, drawn over an aerial photo.

- Map: [treetops.fulhamcemeteryfriends.org.uk](https://treetops.fulhamcemeteryfriends.org.uk/)
- Original hand-drawn version, kept as a backup: [treetops.fulhamcemeteryfriends.org.uk/original](https://treetops.fulhamcemeteryfriends.org.uk/original/)

## How it works

The shapes are generated from the tree database (a Google Sheet), using each tree's GPS position, spread and height. Every photo has a set of calibration points, from which the position and direction of its camera are worked out. Each crown is then projected into the photo as a solid of the measured width, so perspective is taken into account. Trees with the same name whose crowns touch are merged into one shape. The switch above the list chooses common or scientific names, for the list, the labels and the merging alike.

It is plain HTML, CSS and JavaScript with no build step, served by GitHub Pages. `index.html` can also be opened straight from disk.

## Updating the trees

    node tools/update-trees.mjs

This downloads the `trees_master` tab and rewrites `data/trees.js`. It needs a file called `.sheet-url` in this folder holding the sheet's address (it is not committed). You can also export the tab as CSV and pass the file: `node tools/update-trees.mjs trees.csv`.

- Trees marked Dead, or with a year died, are left out.
- "New trees" are those with a year planted.
- Existing trees with no measured spread are not drawn. They stay in the data, flagged `spreadEstimated`, because they can still serve as calibration points. Fill in the spread in the sheet and update, and they appear.
- New trees are always drawn, at a standard 2.5 m if they have no measured spread.

## Adding an aerial photo

Open `calibrate.html`, choose the photo, and mark trees or ground points you recognise. Outlines of all the trees appear once four are placed. Download the photo and `photos.js`, and put both in `photos/`. A photo menu appears on the map when there is more than one. The first entry in `photos.js` is the default.

Start the file name with a number to give the photo its place in the menu: `7-far-corner.jpg` is chosen with the key 7. A number with a letter, such as `7a`, puts the photo in the menu without a key.

## Link preview

`share.jpg` (1200 × 630) is the picture shown when the link is pasted into a chat or social media app. The title, description and picture address are in the `<head>` of `index.html`. The picture needs a full address, so change it there if the site moves.

## Shape styles

Add `?shape=flat` (flat discs) or `?shape=circle` (plain circles) to the address to compare with the default, `crown`.
