// Turns trees into the shapes drawn on a photo.
window.Shapes = (() => {
  const SMALLEST = 5; // half-width of the smallest shape, at a photo width of 1280

  // Existing trees are only drawn if their spread has been measured. New trees always are.
  const isDrawn = tree => Boolean(tree.planted) || !tree.spreadEstimated;

  const area = ring => Math.abs(ring.reduce((s, [x, y], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    return s + x * y2 - x2 * y;
  }, 0)) / 2;

  function inside([x, y], ring) {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  // One shape per tree, except that trees with the same name whose crowns touch in
  // the photo share one. Largest first, so that small trees end up on top.
  // naming is the kind of name to go by: 'name' (common) or 'scientific'.
  function build(trees, photo, style, naming = 'name') {
    const { width, height } = photo;
    const byName = new Map();
    for (const tree of trees.filter(isDrawn)) {
      const e = Geometry.crownEllipse(tree, photo.camera, width, height, style);
      if (!e || e.x < 0 || e.y < 0 || e.x > width || e.y > height) continue;
      const name = tree[naming];
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push({ centre: [e.x, e.y], ring: Geometry.ellipsePolygon(e, SMALLEST * width / 1280) });
    }
    const shapes = [];
    for (const [name, crowns] of byName) {
      for (const polygon of polygonClipping.union(...crowns.map(c => [c.ring]))) {
        const members = crowns.filter(c => inside(c.centre, polygon[0])).map(c => c.centre);
        const mean = [0, 1].map(k => members.reduce((s, m) => s + m[k], 0) / members.length);
        const away = m => Math.hypot(m[0] - mean[0], m[1] - mean[1]);
        const xs = polygon[0].map(p => p[0]), ys = polygon[0].map(p => p[1]);
        shapes.push({
          name,
          box: [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)],
          count: members.length,
          label: members.reduce((a, b) => (away(b) < away(a) ? b : a)), // the tree nearest the middle
          area: area(polygon[0]),
          path: polygon.map(ring => 'M' + ring.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z').join(''),
        });
      }
    }
    return shapes.sort((a, b) => b.area - a.area);
  }

  return { build, isDrawn };
})();
