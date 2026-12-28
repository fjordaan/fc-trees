// Camera and crown geometry, shared by the map and the calibration page.
//
// Positions are metres east, north and up from an origin in the cemetery.
// A camera is { E, N, U, yaw, pitch, roll, f }: its position, its direction in
// degrees (yaw clockwise from north, pitch down from the horizon) and its focal
// length in pixels of the photo it belongs to.
window.Geometry = (() => {
  const ORIGIN = { lat: 51.4802, lon: -0.2164 };
  const RAD = Math.PI / 180;
  const CROWN_CENTRE = 0.6; // height of the middle of a crown, as a share of tree height

  function toMetres(lat, lon, up = 0) {
    return [(lon - ORIGIN.lon) * 111320 * Math.cos(ORIGIN.lat * RAD), (lat - ORIGIN.lat) * 111250, up];
  }

  // Rows are the camera's right, down and forward axes.
  function axes({ yaw, pitch, roll }) {
    const y = yaw * RAD, p = pitch * RAD, r = roll * RAD;
    const forward = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), -Math.sin(p)];
    const right = [Math.cos(y), -Math.sin(y), 0];
    const down = [
      forward[1] * right[2] - forward[2] * right[1],
      forward[2] * right[0] - forward[0] * right[2],
      forward[0] * right[1] - forward[1] * right[0],
    ];
    const c = Math.cos(r), s = Math.sin(r);
    return [
      right.map((v, i) => c * v + s * down[i]),
      right.map((v, i) => -s * v + c * down[i]),
      forward,
    ];
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // Returns a function from metres to [x, y] in the photo, or null for points behind the camera.
  function projector(camera, width, height) {
    const R = axes(camera);
    return ([e, n, u]) => {
      const d = [e - camera.E, n - camera.N, u - camera.U];
      const z = dot(R[2], d);
      if (z < 1) return null;
      return [width / 2 + camera.f * dot(R[0], d) / z, height / 2 + camera.f * dot(R[1], d) / z];
    };
  }

  // The outline of a crown in the photo, as { x, y, a, b, c }: a centre and the
  // matrix [[a, b], [b, c]] of its ellipse. The crown is an ellipsoid as wide as
  // the measured spread. style: 'crown' (solid), 'flat' (a disc) or 'circle'.
  function crownEllipse(tree, camera, width, height, style = 'crown') {
    const [e, n] = toMetres(tree.lat, tree.lon);
    const radius = tree.spread / 2;
    const depth = style === 'flat' ? 0 : Math.min(tree.height * 0.35, radius);
    const R = axes(camera);
    const d = [e - camera.E, n - camera.N, tree.height * CROWN_CENTRE - camera.U];
    if (dot(R[2], d) < radius + 1) return null;
    // Project the dual quadric of the ellipsoid.
    const K = [
      R[0].map((v, i) => camera.f * v + width / 2 * R[2][i]),
      R[1].map((v, i) => camera.f * v + height / 2 * R[2][i]),
      R[2],
    ];
    const axis2 = [radius * radius, radius * radius, depth * depth];
    const centre = K.map(row => dot(row, d));
    const q = (i, j) => K[i][0] * K[j][0] * axis2[0] + K[i][1] * K[j][1] * axis2[1] + K[i][2] * K[j][2] * axis2[2] - centre[i] * centre[j];
    const w = q(2, 2);
    const x = q(0, 2) / w, y = q(1, 2) / w;
    let a = x * x - q(0, 0) / w, b = x * y - q(0, 1) / w, c = y * y - q(1, 1) / w;
    if (style === 'circle') { a = c = Math.max(a, c); b = 0; }
    return { x, y, a, b, c };
  }

  // Points round an ellipse, enlarged if need be so that it is never narrower than 2 * minRadius.
  function ellipsePolygon({ x, y, a, b, c }, minRadius = 0, steps = 48) {
    const small = Math.sqrt(Math.max(0, (a + c) / 2 - Math.hypot((a - c) / 2, b)));
    const k = small < minRadius ? minRadius / Math.max(small, 1e-6) : 1;
    if (k > 4) { a = c = minRadius * minRadius; b = 0; } else { a *= k * k; b *= k * k; c *= k * k; }
    const l1 = Math.sqrt(a), l2 = b / l1, l3 = Math.sqrt(Math.max(0, c - l2 * l2));
    return Array.from({ length: steps }, (_, i) => {
      const t = 2 * Math.PI * i / steps;
      return [x + l1 * Math.cos(t), y + l2 * Math.cos(t) + l3 * Math.sin(t)];
    });
  }

  // Where a calibration point is on the ground. Trees are marked at the middle of
  // the crown, or at the base of the trunk; other landmarks are at ground level.
  function pointPosition(point, treesByRef) {
    if (!point.ref) return toMetres(point.lat, point.lon, 0);
    const tree = treesByRef.get(point.ref);
    return tree ? toMetres(tree.lat, tree.lon, point.at === 'base' ? 0 : tree.height * CROWN_CENTRE) : null;
  }

  // Solves n linear equations in place (Gaussian elimination with pivoting).
  function solveLinear(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (Math.abs(A[p][i]) < 1e-14) return null;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let r = i + 1; r < n; r++) {
        const m = A[r][i] / A[i][i];
        for (let k = i; k < n; k++) A[r][k] -= m * A[i][k];
        b[r] -= m * b[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k];
      b[i] /= A[i][i];
    }
    return b;
  }

  const KEYS = ['E', 'N', 'U', 'yaw', 'pitch', 'roll', 'logf'];
  const STEP = [0.01, 0.01, 0.01, 0.001, 0.001, 0.001, 1e-5];
  const cameraFrom = v => ({ E: v[0], N: v[1], U: v[2], yaw: v[3], pitch: v[4], roll: v[5], f: Math.exp(v[6]) });

  // Finds the camera that best explains the marks: [{ world: [e, n, u], x, y }].
  // Needs at least four. Mild preferences for a level camera and an ordinary lens
  // keep the answer sensible when there are few marks.
  function solveCamera(marks, width, height) {
    if (marks.length < 4) return null;
    const unit = width / 1280, usualF = Math.log(0.8 * width);

    function residuals(v) {
      const project = projector(cameraFrom(v), width, height);
      const out = [];
      for (const m of marks) {
        const p = project(m.world);
        const dx = p ? (p[0] - m.x) / unit : 2000, dy = p ? (p[1] - m.y) / unit : 2000;
        // Huber weighting, so that one bad mark does not drag the rest
        const size = Math.hypot(dx, dy), w = size > 5 ? Math.sqrt((2 * 5 * size - 25)) / size : 1;
        out.push(dx * w, dy * w);
      }
      out.push(v[5] / 3, (v[6] - usualF) / 0.4);
      if (v[2] < 5) out.push((5 - v[2]) * 10); else out.push(0);
      return out;
    }
    const cost = r => r.reduce((s, x) => s + x * x, 0);

    function refine(v, rounds) {
      let r = residuals(v), best = cost(r), damping = 1e-2;
      for (let round = 0; round < rounds; round++) {
        const J = KEYS.map((_, k) => {
          const moved = v.slice(); moved[k] += STEP[k];
          return residuals(moved).map((x, i) => (x - r[i]) / STEP[k]);
        });
        const JTJ = J.map(a => J.map(b => a.reduce((s, x, i) => s + x * b[i], 0)));
        const JTr = J.map(a => -a.reduce((s, x, i) => s + x * r[i], 0));
        let improved = false;
        for (let attempt = 0; attempt < 8 && !improved; attempt++) {
          const step = solveLinear(JTJ.map((row, i) => row.map((x, j) => (i === j ? x * (1 + damping) + 1e-9 : x))), JTr.slice());
          const next = step && v.map((x, i) => x + step[i]);
          const nextR = next && residuals(next), nextCost = next ? cost(nextR) : Infinity;
          if (nextCost < best) {
            improved = best - nextCost > best * 1e-9;
            v = next; r = nextR; best = nextCost; damping = Math.max(damping / 5, 1e-9);
            if (!improved) return { v, cost: best };
          } else damping *= 6;
        }
        if (!improved) break;
      }
      return { v, cost: best };
    }

    const mid = [0, 1, 2].map(i => marks.reduce((s, m) => s + m.world[i], 0) / marks.length);
    const starts = [];
    for (let yaw = -180; yaw < 180; yaw += 45) {
      for (const pitch of [25, 50, 80]) {
        for (const distance of [80, 250, 500]) {
          const forward = axes({ yaw, pitch, roll: 0 })[2];
          starts.push(refine([...mid.map((x, i) => x - forward[i] * distance), yaw, pitch, 0, usualF], 12));
        }
      }
    }
    starts.sort((a, b) => a.cost - b.cost);
    const best = starts.slice(0, 5).map(s => refine(s.v, 200)).sort((a, b) => a.cost - b.cost)[0];
    const camera = cameraFrom(best.v);
    camera.yaw = ((camera.yaw + 180) % 360 + 360) % 360 - 180;
    return camera;
  }

  return { toMetres, projector, crownEllipse, ellipsePolygon, pointPosition, solveCamera };
})();
