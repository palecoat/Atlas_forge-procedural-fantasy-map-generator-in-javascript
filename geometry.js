// Paths are calculated once per scene, in map units. Only serializable inputs cross workers.
function mapGeometry(w, s, L, X, Y, unit) {
  const { W, H, p, z, realm, province, flow } = w,
    dx = p.width / W,
    dy = p.height / H;
  const point = (k) => [(k % (W + 1)) * dx, Math.floor(k / (W + 1)) * dy];
  const coast = [],
    borders = [],
    provinces = [],
    contours = [],
    lines = [],
    bridges = new Set();
  const rounded = (n) => Math.round(n * 100) / 100;
  function path(pts, closed = false) {
    if (pts.length < 2) return '';
    let pair = ([x, y]) => rounded(x) + ' ' + rounded(y);
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = 'M' + pair(closed ? mid(pts.at(-1), pts[0]) : pts[0]);
    for (let i = closed ? 0 : 1; i < pts.length - (closed ? 0 : 1); i++) {
      let a = pts[i],
        b = pts[(i + 1) % pts.length];
      d += 'Q' + pair(a) + ' ' + pair(mid(a, b));
    }
    return d + (closed ? 'Z' : 'L' + pair(pts.at(-1)));
  }
  // Join each shared edge exactly once and keep junctions anchored.
  function join(edges, decode) {
    let adj = new Map(),
      d = '';
    for (let edge of edges)
      for (let k of edge) {
        if (!adj.has(k)) adj.set(k, []);
        adj.get(k).push(edge);
      }
    function trace(start, e) {
      let k = start,
        pts = [];
      while (e && !e.used) {
        pts.push(decode(k));
        e.used = true;
        k = e[0] === k ? e[1] : e[0];
        if (adj.get(k).length !== 2) break;
        e = adj.get(k).find((a) => !a.used);
      }
      const closed = k === start;
      if (!closed) pts.push(decode(k));
      for (let pass = 0; pass < 2 && pts.length > 5; pass++) {
        pts = pts.map((a, i) =>
          !closed && (i === 0 || i === pts.length - 1)
            ? a
            : a.map((v, j) => 0.5 * v + 0.25 * (pts.at(i - 1)[j] + pts[(i + 1) % pts.length][j])),
        );
      }
      d += path(pts, closed);
    }
    for (let [k, links] of adj) if (links.length !== 2) for (let e of links) if (!e.used) trace(k, e);
    for (let e of edges) if (!e.used) trace(e[0], e);
    return d;
  }
  const samples = new Map();
  for (let i = 0; i < z.length; i++) {
    let a = i + Math.floor(i / W),
      b = a + W + 1;
    if (z[i])
      for (let [j, u, v] of [
        [i - W, a, a + 1],
        [i + 1, a + 1, b + 1],
        [i + W, b + 1, b],
        [i - 1, b, a],
      ]) {
        if (!z[j]) coast.push([u, v]);
        else if (j > i && L.Political) {
          if (realm[i] !== realm[j]) borders.push([u, v]);
          else if (s.mode === 3 && province[i] !== province[j]) provinces.push([u, v]);
        }
      }
    if (s.mode !== 4 || !L.Geography || i % W === W - 1 || i + W + 1 >= z.length) continue;
    // Marching squares with linear crossings and center-value saddle resolution.
    let corners = [i, i + 1, i + W + 1, i + W],
      values = corners.map((j) => z[j]);
    for (
      let level = Math.floor(Math.min(...values) * 10) + 1;
      level <= Math.max(...values) * 10;
      level++
    ) {
      let hits = [],
        h = level / 10;
      for (let k = 0; k < 4; k++) {
        let u = corners[k],
          v = corners[(k + 1) % 4];
        if (z[u] < h === z[v] < h) continue;
        let t = (h - z[u]) / (z[v] - z[u]),
          key = level * 2 * z.length + 2 * Math.min(u, v) + (Math.abs(u - v) > 1 ? 1 : 0);
        samples.set(key, [X(u) + t * (X(v) - X(u)), Y(u) + t * (Y(v) - Y(u))]);
        hits.push(key);
      }
      if (hits.length === 4 && values.reduce((a, b) => a + b) / 4 >= h !== z[i] >= h)
        hits.push(hits.shift());
      for (let j = 0; j < hits.length; j += 2) contours.push(hits.slice(j, j + 2));
    }
  }
  function record(d, color, size, dashed = false) {
    if (d) lines.push({ d, color, size, dashed, shape: new Path2D(d) });
  }
  let outline = join(coast, point);
  record(
    join(contours, (k) => samples.get(k)),
    '#62482a70',
    1,
  );
  record(join(provinces, point), '#4c334f66', 1);
  record(join(borders, point), s.border + (s.mode === 3 ? 'ff' : '95'), 2.3);
  const rivers = w.objects.filter((o) => o.path),
    waterCells = new Set(rivers.flatMap((o) => o.path)),
    junctions = new Set(rivers.map((o) => o.path.at(-1)));
  if (L.Geography)
    for (let o of rivers) {
      let pts = [];
      for (let i of o.path) {
        pts.push([X(i), Y(i)]);
        if (pts.length > 1 && (junctions.has(i) || pts.length >= 9)) {
          record(path(pts), s.water, unit * (1.15 + Math.min(3, Math.log2(1 + flow[i]) * 0.36)));
          pts = pts.slice(-1);
        }
      }
    }
  if (L.Roads)
    for (let o of w.roads) {
      record(
        path(o.path.map((i) => [X(i), Y(i)])),
        s.mode === 5 ? '#dfb892' : '#8c502f',
        1.65 * unit,
        true,
      );
      if (L.Geography) for (let i of o.path) if (waterCells.has(i)) bridges.add(i);
    }
  return { outline, shape: new Path2D(outline), lines, bridges };
}

// Catmull-Rom interpolation for the continuous terrain fields.
function terrainWash(w, field, im, s, L) {
  let { W, H, z, wet } = w;
  if (!L.Geography || s.mode === 2 || s.mode === 3) return field;
  const out = surface(W * 2, H * 2),
    c = out.getContext('2d'),
    image = c.createImageData(W * 2, H * 2);
  function cubic(a, b, c, d, t) {
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  function sample(data, stride, ch, i, x, y) {
    const row = (j) =>
      cubic(
        data[(j - 1) * stride + ch],
        data[j * stride + ch],
        data[(j + 1) * stride + ch],
        data[(j + 2) * stride + ch],
        x,
      );
    return cubic(row(i - W), row(i), row(i + W), row(i + 2 * W), y);
  }
  for (let v = 0; v < H * 2; v++)
    for (let u = 0; u < W * 2; u++) {
      const x = (u - 0.5) / 2,
        y = (v - 0.5) / 2,
        a = Math.floor(x),
        b = Math.floor(y),
        i = b * W + a,
        j = (v * 2 * W + u) * 4;
      if (a < 1 || b < 1 || a >= W - 2 || b >= H - 2) {
        let index = ((v >> 1) * W + (u >> 1)) * 4;
        image.data.set(im.data.subarray(index, index + 4), j);
        continue;
      }
      let h = sample(z, 1, 0, i, x - a, y - b),
        m = sample(wet, 1, 0, i, x - a, y - b);
      let shade = h > 0 ? Math.max(-10, Math.min(10, (h - z[i + W + 1]) * 32)) : 0;
      for (let k = 0; k < 3; k++)
        image.data[j + k] =
          sample(im.data, 4, k, i, x - a, y - b) + shade + (h > 0 ? (m - 0.5) * [-7, 4, 0][k] : 0);
      image.data[j + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return out;
}
