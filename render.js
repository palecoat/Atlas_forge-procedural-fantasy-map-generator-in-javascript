const engine = AtlasEngine();
const styles = [
  ['Classic Fantasy Atlas', '#76abb0', '#ebdba6', '#496f43', '#443322', '#397d98', 'Georgia'],
  ['Medieval Cartography', '#9da997', '#e6c286', '#646b32', '#492611', '#3d6175', 'Palatino Linotype'],
  ['Minimalist', '#cce6ef', '#f6f1db', '#81b698', '#263e47', '#4085ab', 'Segoe UI'],
  ['Political', '#a4bdcf', '#ece2cd', '#b9c196', '#312f41', '#4e819c', 'Cambria'],
  ['Topographic', '#739dba', '#a8c788', '#509768', '#302e21', '#2567a2', 'Arial'],
  ['Dark Fantasy', '#182535', '#554e46', '#263b34', '#edd8ae', '#689cba', 'Garamond'],
  ['Hand-Drawn', '#ded9c8', '#f5eede', '#878a75', '#433c35', '#616574', 'Comic Sans MS'],
  ['High Fantasy', '#409dba', '#f4e3ac', '#238566', '#442c50', '#2197b2', 'Book Antiqua'],
].map(([title, sea, land, forest, ink, water, font], mode) => ({
  title,
  mode,
  sea,
  land,
  forest,
  ink,
  water,
  font,
  texture: [85, 100, 0, 20, 30, 95, 60, 65][mode],
  symbols: 100,
  labels: 100,
  border: '#9b493e',
}));
const layers = {
  Geography: true,
  Political: true,
  Settlements: true,
  Roads: true,
  Labels: true,
  POIs: true,
  Population: false,
};
function surface(width, height) {
  let c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}
function rgb(s) {
  return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function drawMap(w, s, L, detail = 1, vector = false, tile = null, cache = {}) {
  let { W, H, p, z, bio, realm, province, objects } = w,
    { width, height } = p,
    { ink, sea, land, forest, water, mode: m, font } = s;
  let { left = 0, top = 0, scale = 1, pw = width, ph = height } = tile || {};
  const bounds = { left, top, right: left + pw / scale, bottom: top + ph / scale };
  let canvas = surface(pw, ph),
    c = canvas.getContext('2d', { willReadFrequently: true }),
    r = engine.random(p.seed + 'art'),
    X = (i) => (((i % W) + 0.5) * width) / W,
    Y = (i) => ((((i / W) | 0) + 0.5) * height) / H;
  c.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  c.imageSmoothingQuality = 'high';
  let flat = m >= 2 && m <= 4,
    dark = m === 5,
    sketch = m === 6,
    magic = m === 7,
    stroke = dark ? '#1f1b1b' : ink,
    unit = Math.sqrt((width * height) / 2800000),
    geo = L.Geography;
  let labels = [],
    svg = [],
    boxes = [];
  function line(points, color = ink, size = 1, fill = '') {
    c.beginPath();
    for (let j = 0; j < points.length; j += 2) c.lineTo(points[j], points[j + 1]);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (size) {
      c.strokeStyle = color;
      c.lineWidth = size;
      c.stroke();
    }
  }
  function circle(x, y, a, fill, color = ink, size = 1) {
    c.beginPath();
    c.arc(x, y, a, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    c.lineWidth = size;
    c.strokeStyle = color;
    c.stroke();
  }
  c.lineJoin = c.lineCap = 'round';
  if (!cache.scene) {
    // Distance to land for graduated shallows and wave placement.
    let depth = new Float32Array(z.length).fill(1000);
    for (let i = 0; i < z.length; i++)
      depth[i] = z[i]
        ? 0
        : Math.min(
            1000,
            (depth[i - 1] ?? 999) + 1,
            (depth[i - W] ?? 999) + 1,
            (depth[i - W - 1] ?? 999) + 1.4,
            (depth[i - W + 1] ?? 999) + 1.4,
          );
    for (let i = z.length - 1; i >= 0; i--)
      depth[i] = Math.min(
        depth[i],
        (depth[i + 1] ?? 999) + 1,
        (depth[i + W] ?? 999) + 1,
        (depth[i + W + 1] ?? 999) + 1.4,
        (depth[i + W - 1] ?? 999) + 1.4,
      );
    let field = surface(W, H),
      f = field.getContext('2d'),
      im = f.createImageData(W, H);
    let palette = [sea, land, land, forest, forest, '#edc586', forest, '#e4e3ce', land, land, water].map(
      rgb,
    );
    let colors = Array.from({ length: Math.max(...objects.map((o) => o.id), 1) + 1 }, (_, i) =>
      rgb(['#ba85ae', '#ecae6d', '#75ad97', '#dc8472', '#92a9dc', '#ccbb67', '#8fc7c8'][i % 7]),
    );
    for (let i = 0; i < z.length; i++) {
      let b = geo ? bio[i] : z[i] ? 1 : 0,
        h = z[i],
        d = depth[i],
        t = palette[b],
        a = b === 3 || b === 4 || b === 6 ? 0.38 : b === 2 ? 0.13 : 0;
      let grain = r() * 14 - 7;
      let shade = geo && h && !flat ? (h - (z[i + W + 1] || 0)) * 95 + grain : 0;
      for (let j = 0; j < 3; j++) {
        let v = t[j];
        if (h) {
          if (a) v = palette[1][j] * (1 - a) + palette[3][j] * a;
          if (dark || sketch) v = palette[1][j] * (1 - a) + palette[3][j] * a;
          if (geo && m === 4) v = h > 0.68 ? 230 : palette[1][j] + [110, 12, 10][j] * h;
          if (L.Political && m === 3 && realm[i]) v = colors[realm[i]][j] + (province[i] % 4) * 5;
        } else if (!flat) v += (dark ? 26 : 64) * Math.exp(-d / 11) - Math.min(9, d * 0.24);
        let fade = Math.max(0, 1 - Math.min(i % W, W - 1 - (i % W), i / W, H - 1 - i / W) / 9);
        im.data[i * 4 + j] = !h && !b ? v * (1 - fade) + palette[0][j] * fade : v + shade;
      }
      im.data[i * 4 + 3] = 255;
    }
    f.putImageData(im, 0, 0);

    let boats = [];
    for (let j = 0; j < 2; j++) {
      let best = -1;
      for (let i = 0; i < depth.length; i++)
        if (
          Math.abs((i % W) / W - (j ? 0.8 : 0.21)) < 0.17 &&
          Math.abs(i / depth.length - (j ? 0.76 : 0.32)) < 0.18 &&
          depth[i] > (depth[best] ?? 0)
        )
          best = i;
      if (best >= 0 && depth[best] >= 16) boats.push(best);
    }
    cache.scene = {
      depth,
      field: terrainWash(w, field, im, s, L),
      boats,
      marks: terrainMarks(w, depth, X, Y),
      geometry: mapGeometry(w, s, L, X, Y, unit),
    };
  }
  let { depth, field, boats, marks, geometry } = cache.scene,
    outline = geometry.shape;
  c.drawImage(field, 0, 0, width, height);
  const pen = 1 / Math.pow(detail, 0.43);
  function emitPath(d, color, weight, dash = false) {
    if (vector)
      svg.push(
        '<path d="' +
          d +
          '" stroke="' +
          color +
          '" stroke-width="' +
          weight +
          '" fill="none" stroke-linecap="round"' +
          (dash ? ' stroke-dasharray="5 5"' : '') +
          '/>',
      );
  }
  emitPath(geometry.outline, ink, (flat ? 1 : 2.7) * unit * pen);
  if (!flat) {
    c.save();
    let ocean = new Path2D(outline);
    ocean.rect(0, 0, width, height);
    c.clip(ocean, 'evenodd');
    for (let [size, color] of [
      [35, '#f9f0c255'],
      [32, '#44838c45'],
      [23, '#fff5cf88'],
      [20, '#35677555'],
      [13, '#fff6cfaa'],
      [10, '#42656c66'],
      [6, land],
    ]) {
      c.lineWidth = size * unit * Math.pow(pen, 0.78);
      c.strokeStyle = color;
      c.globalAlpha = Math.max(0.39, 1 / Math.sqrt(detail));
      c.stroke(outline);
    }
    if (detail >= 2) {
      c.globalAlpha = 0.58;
      c.strokeStyle = dark ? '#93abb9' : '#265f68';
      c.setLineDash([0.6 * unit, 1.4 * unit, 2 * unit, 1 * unit]);
      c.lineWidth = 7 * pen * unit;
      c.stroke(outline);
    }
    c.restore();
  }
  c.strokeStyle = ink;
  c.lineWidth = (flat ? 1 : 2.7) * unit * pen;
  c.stroke(outline);
  if (sketch) {
    c.translate(2, -2);
    c.lineWidth = 1;
    c.stroke(outline);
    c.translate(-2, 2);
  }

  for (let item of geometry.lines) {
    c.strokeStyle = item.color;
    c.lineWidth = item.size * pen;
    if (item.dashed) c.setLineDash([5 * pen, 5 * pen]);
    c.stroke(item.shape);
    if (item.dashed) c.setLineDash([]);
    emitPath(item.d, item.color, item.size * pen, item.dashed);
  }
  if (detail >= 4)
    for (let i of geometry.bridges) {
      let x = X(i),
        y = Y(i);
      line([x - 2, y - 1, x + 2, y - 1, x + 2, y + 1, x - 2, y + 1, x - 2, y - 1], ink, 0.4, land);
      line([x, y - 1, x, y + 1], ink, 0.25);
    }
  if (geo && !flat) drawMarks(c, marks, bounds, detail, s, unit, line, circle, mountain);
  function mountain(x, y, a, tall) {
    let top = y - a * 1.65;
    line(
      [
        x - a,
        y,
        x - a * 0.55,
        y - a * 0.68,
        x - a * 0.45,
        y - a * 0.66,
        x,
        top,
        x + a * 0.48,
        y - a * 0.66,
        x + a * 0.6,
        y - a * 0.59,
        x + a,
        y,
      ],
      stroke,
      1.8,
      dark ? '#807067' : sketch ? land : '#e4c997',
    );
    line(
      [
        x,
        top,
        x + a * 0.53,
        y - a * 0.62,
        x + a,
        y,
        x + a * 0.12,
        y - a * 0.32,
        x - a * 0.12,
        y - a * 0.55,
        x + a * 0.08,
        y - a * 0.9,
        x,
        top,
      ],
      stroke,
      1,
      dark ? '#2f2832' : '#867258',
    );
    for (let j = 1; j < 7; j++)
      line(
        [
          x + a * j * 0.065,
          y - a * (1.46 - j * 0.16),
          x + a * (j * 0.09 + 0.18),
          y - a * (1 - j * 0.15),
        ],
        stroke,
        0.95,
      );
    if (tall)
      line(
        [
          x - a * 0.39,
          y - a * 0.8,
          x,
          top,
          x + a * 0.45,
          y - a * 0.75,
          x + a * 0.11,
          y - a * 0.96,
          x - a * 0.05,
          y - a * 0.77,
          x - a * 0.16,
          y - a,
        ],
        stroke,
        1,
        '#fff6dc',
      );
  }
  if (s.texture) {
    // Grain is anchored to the global pixel lattice at this resolution.
    let ox = Math.round(left * scale),
      oy = Math.round(top * scale),
      seed = (engine.random(p.seed + 'grain')() * 4294967296) | 0;
    let pixels = c.getImageData(0, 0, pw, ph),
      a = pixels.data;
    for (let i = 0; i < a.length; i += 4) {
      let u = ox + ((i / 4) % pw),
        v = oy + Math.floor(i / 4 / pw);
      let h = (Math.imul(u, 374761393) + Math.imul(v, 668265263) + seed) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      let d =
        (((((h & 255) + ((h >>> 8) & 255)) / 255 - 1) * 21 * s.texture) / 100) *
        Math.max(
          0,
          Math.min(
            1,
            u / (32 * scale),
            (width - u / scale) / 32,
            v / (32 * scale),
            (height - v / scale) / 32,
          ),
        );
      a[i] += d;
      a[i + 1] += d;
      a[i + 2] += d;
    }
    c.putImageData(pixels, 0, 0);
  }

  if (L.Population)
    for (let o of objects)
      if (o.pop) {
        let x = X(o.i),
          y = Y(o.i),
          a = 15 + Math.sqrt(o.pop) * 0.6,
          g = c.createRadialGradient(x, y, 0, x, y, a);
        g.addColorStop(0, '#ff154ada');
        g.addColorStop(0.55, '#ff992588');
        g.addColorStop(1, '#ffea0000');
        c.fillStyle = g;
        c.fillRect(x - a, y - a, 2 * a, 2 * a);
      }
  function visible(o) {
    return {
      town: L.Settlements,
      poi: L.POIs,
      realm: L.Political,
      province: L.Political,
      area: geo,
      water: geo,
      region: geo,
      label: true,
    }[o.group];
  }
  for (let o of objects)
    if (visible(o) && ['town', 'poi'].includes(o.group)) {
      let { i, type: t } = o,
        x = X(i),
        y = Y(i),
        capital = t === 'Capital',
        keep = ['Castle', 'Fort'].includes(t),
        a =
          (((capital ? 11 : t === 'City' ? 7 : t === 'Village' || t === 'Hamlet' ? 3 : 5) * s.symbols) /
            100) *
          unit;
      c.save();
      c.translate(x, y);
      c.scale(a, a);
      if (!flat && detail >= 4 && (o.group === 'town' || t === 'Ruins')) {
        village(c, o, s, line, circle, detail, p.seed);
      } else if (o.group === 'poi') {
        if (t === 'Volcano') mountain(0, 0, 2, true);
        else if (t === 'Temple' || t === 'Ruins') {
          line(
            [-1.5, 1.3, 1.5, 1.3, -1.5, 1.3, -1.5, -0.4, 1.5, -0.4, 0, -1.6, -1.5, -0.4],
            ink,
            0.32,
            land,
          );
          line([0, -0.3, 0, 1.3, 1.3, 1.3, 1.3, t === 'Ruins' ? 0.6 : -0.3], ink, 0.38);
        } else if (t === 'Dungeon')
          line([-1.4, 1, -1.4, -0.3, 0, -1.5, 1.4, -0.3, 1.4, 1, -1.4, 1], ink, 0.25, ink);
        else if (t === 'Cliffs' || t === 'Canyon')
          line([-2, 1, -1, -1, 0.3, 1, 1, -0.8, 2, 1], ink, 0.52);
        else if (t === 'Magic site') {
          circle(0, 0, 1.2, magic ? '#c963ff' : land, ink, 0.25);
          line([-1.8, 0, 1.8, 0, 0, 0, 0, -1.8, 0, 1.8], ink, 0.25);
        } else if (t === 'Reef') line([-2, 0, -1, -1, 0, 0, 1, -1, 2, 0], ink, 0.4);
        else line([0, -1.7, 1.3, 0, 0, 1.3, -1.3, 0, 0, -1.7], ink, 0.35, magic ? '#c963ff' : '#f6c371');
      } else if (keep || (capital && m === 1)) {
        line(
          [
            -1.6, 1, -1.6, -1, -1, -1, -1, -0.4, -0.5, -0.4, -0.5, -1.8, 0.5, -1.8, 0.5, -0.4, 1, -0.4,
            1, -1, 1.6, -1, 1.6, 1, -1.6, 1,
          ],
          ink,
          0.3,
          ink,
        );
        line([0, 1, 0, 0.2], land, 0.5);
      } else if (m === 4) {
        line([-1, 1, 0, -1.2, 1, 1, -1, 1], ink, 0.3, land);
      } else if (m === 2) {
        c.fillStyle = ink;
        c.fillRect(-1, -1, 2, 2);
      } else {
        if (m === 7) {
          circle(0, 0, 1.6, '', '#ffeb98', 0.23);
        }
        if (m === 5) {
          line([-1.55, 0, 0, -1.55, 1.55, 0, 0, 1.55, -1.55, 0], ink, 0.22, land);
        }
        circle(0, 0, 1, capital ? '#963a2d' : ink, land, 0.35);
        if (capital || t === 'City') circle(0, 0, 1.24, '', ink, 0.19);
        if (capital) {
          let pts = [];
          for (let j = 0; j < 10; j++) {
            let v = j % 2 ? 0.33 : 0.83;
            pts.push(Math.sin(j * 0.628) * v, -Math.cos(j * 0.628) * v);
          }
          line(pts, land, 0, '#ffe9a4');
        }
        if (t === 'Port') line([0, -2, 0, 1, -1, 0, 0, 1, 1, 0], water, 0.42);
      }
      c.restore();
    }
  // Compass rose and engraved sailing vessels
  if (!flat && geo) {
    c.save();
    c.translate(55 * unit, height - 54 * unit);
    c.scale(unit, unit);
    c.fillStyle = ink;
    c.font = '18px Georgia';
    c.textAlign = 'center';
    c.fillText('100 km', 100, -9);
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.strokeRect(0, 0, 100, 6);
    c.fillRect(0, 0, 50, 6);
    c.restore();
    c.save();
    c.translate(width - 120 * unit, 135 * unit);
    c.scale(unit, unit);
    for (let a of [43, 49, 62, 65]) circle(0, 0, a, '', ink, 1.6);
    for (let j = 0; j < 64; j++) {
      line([0, 49, 0, j % 4 ? 54 : 62], ink, 1.5);
      c.rotate(Math.PI / 32);
    }
    c.textAlign = 'center';
    c.font = 'bold 23px Georgia';
    for (let j = 0; j < 16; j++) {
      let a = j % 2 ? 40 : j % 4 ? 61 : 84;
      line([0, -a, -10, -10, 0, 0, 10, -10, 0, -a], ink, 1.7, land);
      line([0, -a, 10, -10, 0, 0], ink, 1, ink);
      if (j % 4 === 0) {
        c.save();
        c.translate(0, -99);
        c.rotate((-j * Math.PI) / 8);
        c.fillStyle = ink;
        c.fillText('NESW'[j / 4], 0, 7);
        c.restore();
      }
      c.rotate(Math.PI / 8);
    }
    circle(0, 0, 9, land);
    circle(0, 0, 5, ink);
    c.restore();
    if (m === 1 || magic) {
      c.strokeStyle = ink;
      for (let d of [9, 13, 22]) c.strokeRect(d, d, width - 2 * d, height - 2 * d);
    }
    for (let best of boats) {
      c.save();
      c.translate(X(best), Y(best));
      c.scale(unit, unit);
      line([-43, -8, -25, 7, 23, 7, 42, -10, 12, -4, -43, -8], ink, 2, '#825336');
      for (let x of [-18, 8, 27]) {
        let y = x === 8 ? -70 : -51;
        line([x, 0, x, y, x + 15, y + 4, x, y + 7], ink, 2, '#9b4129');
        line(
          [x, y + 10, x - 14, y + 11, x - 20, -17, x + 5, -12, x + 11, y + 10, x, y + 10],
          ink,
          2,
          land,
        );
        line([x - 9, y + 13, x - 13, -19], ink, 1);
      }
      if (detail >= 4)
        for (let x of [-18, 8, 27]) {
          for (let j = 1; j <= 4; j++) line([x - 13 + j * 3, -38, x - 17 + j * 3, -17], ink, 0.44);
          line([x, -47, -35, -8], ink, 0.5);
        }
      for (let a = 0; a < 5; a++) line([-44 + a * 8, 10 + a * 3, 40 - a * 10, 10 + a * 3], ink, 1.2);
      c.restore();
    }
  }
  if (L.Labels && cache.text?.detail === detail) {
    labels = cache.text.labels;
    boxes = cache.text.boxes;
  } else if (L.Labels) {
    const symbols =
      detail >= 2
        ? objects
            .filter((o) => visible(o) && ['town', 'poi'].includes(o.group))
            .map((o) => ({
              x: X(o.i),
              y: Y(o.i),
              a: ((o.type === 'Capital' ? 17 : o.type === 'City' ? 11 : 8) * unit * s.symbols) / 100,
            }))
        : [];
    let rank = (o) =>
      o.group === 'label'
        ? 0
        : o.group === 'realm'
          ? 1
          : o.type === 'Capital'
            ? 2
            : o.type === 'City'
              ? 3
              : o.group === 'area'
                ? 4
                : o.group === 'region'
                  ? 5
                  : o.group === 'town'
                    ? 6
                    : 7;
    for (let o of objects.filter(visible).sort((a, b) => rank(a) - rank(b))) {
      let k = rank(o),
        big = k === 1,
        ocean = o.type === 'Ocean',
        town = o.group === 'town',
        i = o.label ?? o.i;
      if (o.label == null && k !== 0) {
        if (k === 4 && !ocean && o.type !== 'Sea' && detail < 2) continue;
        if (k === 5 && o.size < 820 / detail) continue;
        if (k === 6 && detail < (o.pop < 1000 ? 2.5 : 1.35)) continue;
        if (k === 7 && detail < 2) continue;
      }
      let x = X(i),
        y = Y(i),
        size =
          ((big ? 37 : ocean ? 37 : k === 2 ? 26 : k === 3 ? 22 : k === 5 ? 23 : k === 0 ? 28 : 18) *
            unit *
            s.labels) /
          100 /
          Math.pow(detail, 0.76);
      if (o.type === 'Sea') size = (((27 * unit) / Math.pow(detail, 0.76)) * s.labels) / 100;
      let title = big ? o.name.toUpperCase() : o.name;
      if (big || ocean) c.letterSpacing = size * 0.11 + 'px';
      c.font =
        (ocean || o.type === 'Sea' || k === 5 || sketch ? 'italic ' : k === 2 ? 'bold ' : '') +
        size +
        'px "' +
        font +
        '",serif';
      let a = c.measureText(title).width / 2 + 5,
        b = size * 0.64;
      if (ocean && o.label == null) {
        let best = -Infinity;
        for (let j = 0; j < depth.length; j += 3) {
          let score =
            Math.min(depth[j], Math.min(X(j), width - X(j), Y(j), height - Y(j)) / 4) -
            Math.max(0, a - X(j), X(j) + a - width, 100 - Y(j), Y(j) + 100 - height) * 2;
          if (score > best && !(X(j) > width - 300 * unit && Y(j) < 290 * unit)) {
            x = X(j);
            y = Y(j);
            best = score;
          }
        }
      }
      let positions =
        o.type === 'Sea'
          ? [0, 25, -25]
          : big
            ? [-75, -125, 75, 125]
            : town
              ? [k === 2 ? -36 : -26, 32]
              : [0];
      if (detail >= 2) {
        let dy = town ? (k === 2 ? 24 : 16) : 10;
        positions = town
          ? [-dy, dy, -dy - 12, dy + 12]
          : big
            ? [-52, 52, -75, 75]
            : [0, -15, 15, -30, 30];
      }
      if (o.label != null) positions = [0];
      for (let offset of positions) {
        let v = y + offset * unit;
        if (
          o.label == null &&
          ((!flat && x + a > width - 215 * unit && v - b < 225 * unit) ||
            x < a ||
            x + a > width ||
            v < b ||
            v + b > height ||
            symbols.some((q) => Math.abs(x - q.x) < q.a + a && Math.abs(v - q.y) < q.a + b) ||
            boxes.some((q) => Math.abs(x - q.x) < q.a + a && Math.abs(v - q.y) < q.b + b))
        )
          continue;
        boxes.push({ x, y: v, a, b, id: o.id });
        let curved = detail >= 2 && o.label == null && (o.path || o.type === 'Mountain range');
        labels.push({
          title,
          x,
          y: v,
          font: c.font,
          size,
          spacing: c.letterSpacing,
          curved,
          stride: curved ? c.measureText(title).width / title.length : 0,
          color: (ocean || o.type === 'Sea') && !dark ? '#214759' : ink,
          halo: (ocean || o.type === 'Sea' ? sea : land) + 'cf',
        });
        break;
      }
      c.letterSpacing = '0px';
    }
  }
  if (L.Labels) {
    cache.text = { detail, labels, boxes };
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < labels.length; i++) {
      let { title, x, y, font, size, spacing, curved, stride, color, halo } = labels[i],
        { a, b } = boxes[i];
      if (
        x + a < bounds.left ||
        x - a > bounds.right ||
        y + 2 * b < bounds.top ||
        y - 2 * b > bounds.bottom
      )
        continue;
      c.font = font;
      c.letterSpacing = spacing;
      c.lineWidth = size * 0.23;
      c.strokeStyle = halo;
      c.fillStyle = color;
      if (curved) {
        for (let j = 0; j < title.length; j++) {
          let u = (j + 0.5) / title.length - 0.5;
          c.save();
          c.translate(x + u * stride * title.length, y + u * u * size * 1.35);
          c.rotate(Math.atan((2.7 * u * size) / (stride * title.length)));
          c.strokeText(title[j], 0, 0);
          c.fillText(title[j], 0, 0);
          c.restore();
        }
      } else {
        c.strokeText(title, x, y);
        c.fillText(title, x, y);
      }
    }
  }
  return { canvas, boxes, svg, labels };
}
