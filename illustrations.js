// Resolve seeded marks in map coordinates, independent of tile order.
function terrainMarks(w, depth, X, Y) {
  const cells = new Map(),
    rand = engine.random(w.p.seed + '/small marks');
  for (let i = 0; i < w.z.length; i++) {
    let b = w.bio[i],
      q = rand(),
      f = rand(),
      g = rand(),
      type = '';
    if (b === 9 || b === 8) type = q < 0.083 ? 'peak' : q < 0.24 ? 'stone' : '';
    else if ([3, 4, 6].includes(b)) type = q < 0.145 ? 'tree' : q < 0.46 ? 'sapling' : '';
    else if (b === 5 && q < 0.04) type = 'dune';
    else if (w.z[i] && q < 0.052) type = 'grass';
    else if (!w.z[i] && depth[i] < 3 && q < 0.23) type = 'shore';
    else if (!w.z[i] && depth[i] > 4 && q < 0.013) type = 'wave';
    if (!type) continue;
    let x = X(i),
      y = Y(i),
      key = (y >> 7) * 1000 + (x >> 7);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ i, x, y, b, type, f, g });
  }
  return cells;
}
function drawMarks(c, marks, bounds, detail, s, unit, line, circle, mountain) {
  const { ink, land, forest, mode: m } = s,
    stroke = m === 5 ? '#161c20' : ink;
  const fade = (a, b) => Math.max(0, Math.min(1, (detail - a) / (b - a)));
  let fine = fade(1.7, 4),
    extra = fade(4, 8),
    micro = fade(8, 15);
  // Draw in stable north-to-south order even when tiles share overlap.
  let pad = 85 * unit + 24,
    visible = [];
  for (let y = Math.max(0, (bounds.top - pad) >> 7); y <= (bounds.bottom + pad) >> 7; y++)
    for (let x = Math.max(0, (bounds.left - pad) >> 7); x <= (bounds.right + pad) >> 7; x++) {
      let chunk = marks.get(y * 1000 + x);
      if (chunk)
        for (let a of chunk)
          if (
            a.x >= bounds.left - pad &&
            a.x <= bounds.right + pad &&
            a.y >= bounds.top - pad &&
            a.y <= bounds.bottom + pad
          )
            visible.push(a);
    }
  visible.sort((a, b) => a.i - b.i);
  for (let { x, y, b, type, f, g } of visible) {
    c.globalAlpha = 1;
    if (type === 'peak') {
      let a = (b === 9 ? 21 : 10) * (f * 0.55 + 0.75) * unit;
      mountain(x, y, a, b === 9);
      if (fine) {
        c.globalAlpha = fine * 0.68;
        for (let j = 1; j <= 7; j++) {
          let t = j / 9;
          line(
            [
              x - a * t * 0.6,
              y - a * (1.55 - t * 1.35),
              x - a * (t * 0.68 + 0.07),
              y - a * (1.34 - t * 1.35),
            ],
            stroke,
            0.42,
          );
        }
        c.globalAlpha = extra;
        line(
          [
            x - 0.38 * a,
            y - 0.22 * a,
            x - 0.08 * a,
            y - 0.42 * a,
            x + 0.04 * a,
            y - 0.35 * a,
            x + 0.25 * a,
            y - 0.17 * a,
          ],
          stroke,
          0.43,
        );
      }
    } else if (type === 'tree' || type === 'sapling') {
      let small = type === 'sapling';
      if (small && !fine) continue;
      c.globalAlpha = small ? fine * 0.87 : 1;
      let a = (5 + 5 * f) * unit * (small ? 0.52 : 1),
        lw = (small ? 0.54 : 1) * unit * (1 - 0.38 * fine);
      line([x, y, x, y - a], stroke, 1.15 * lw);
      if (b === 6) {
        line([x - 5, y, x + 5, y, x, y, x - 3, y - a, x, y, x + 4, y - a], forest, lw);
        if (extra) line([x - 4, y + 1, x + 1, y + 1], s.water, 0.38);
      } else if (m === 1 || b === 4 || g < 0.22) {
        const crown = [];
        for (let j = 0; j <= 32; j++) {
          let t = (j * Math.PI) / 16,
            R = a * (0.65 + 0.083 * Math.cos(8 * t) + 0.06 * Math.sin(5 * t + 6 * g));
          crown.push(x + Math.cos(t) * R, y - a + Math.sin(t) * R);
        }
        line(crown, stroke, lw, forest);
        if (fine) {
          c.globalAlpha = fine;
          line(
            [x - 0.25 * a, y - 0.49 * a, x, y - 0.25 * a, x + 0.25 * a, y - 0.5 * a],
            stroke,
            lw * 0.73,
          );
          for (let j = 0; j < 6; j++) {
            let t = j * 2.39 + f,
              xx = x + Math.sin(t) * a * 0.36,
              yy = y - a + Math.cos(t) * a * 0.34;
            line(
              [
                xx - a * 0.12,
                yy,
                xx - a * 0.05,
                yy - a * 0.094,
                xx + a * 0.07,
                yy - a * 0.12,
                xx + a * 0.12,
                yy - a * 0.05,
              ],
              Math.cos(t) < 0 ? '#ead38ba8' : stroke,
              lw * 0.6,
            );
          }
          if (micro)
            for (let j = 0; j < 5; j++)
              line(
                [x + a * (j * 0.09 + 0.06), y - a * 0.68, x + a * (j * 0.09 + 0.13), y - a * 0.85],
                stroke,
                lw * 0.38,
              );
        }
      } else {
        line(
          [
            x - a * 0.6,
            y - a * 0.2,
            x - a * 0.29,
            y - a * 0.66,
            x - a * 0.48,
            y - a * 0.5,
            x,
            y - a * 1.7,
            x + a * 0.54,
            y - a * 0.5,
            x + a * 0.3,
            y - a * 0.57,
            x + a * 0.66,
            y - a * 0.2,
            x,
            y - a * 0.32,
            x - a * 0.6,
            y - a * 0.2,
          ],
          stroke,
          lw,
          forest,
        );
        line([x - a * 0.36, y - a * 0.45, x, y - a * 1.4], '#e3d78899', lw);
        if (fine) {
          c.globalAlpha = fine;
          for (let j = 0; j < 4; j++)
            line(
              [
                x - a * (0.15 + 0.068 * j),
                y - a * (1.05 - 0.23 * j),
                x,
                y - a * (1.23 - 0.23 * j),
                x + a * (0.15 + 0.068 * j),
                y - a * (1.05 - 0.23 * j),
              ],
              stroke,
              0.4 * lw,
            );
        }
      }
    } else if (type === 'dune') {
      line([x - 9, y, x, y - 4, x + 8, y], ink + '70', 1.4);
      if (extra) line([x - 3, y - 1, x, y - 2.7, x + 3, y - 1], ink + '88', 0.55);
    } else if (type === 'wave') {
      line(
        [x - 9, y, x - 5, y - 1, x, y + 1, x + 6, y - 1, x + 12, y],
        g < 0.5 ? '#ffffff48' : '#203d4933',
        1.2,
      );
      if (extra) line([x - 4, y + 1.6, x, y + 2.6, x + 6, y + 0.55], '#ffffff75', 0.4);
    } else if (type === 'shore' && fine) {
      c.globalAlpha = fine * 0.75;
      line([x - 1.6, y, x, y - 0.5, x + 2, y], '#fff4cf', 0.45);
      if (extra && g < 0.45) circle(x + f, y - 1, 0.35 + g, land, stroke, 0.27);
      if (micro) line([x - 2, y + 1, x + 1, y + 0.75], '#fffbd9', 0.27);
    } else if (type === 'grass' && fine) {
      c.globalAlpha = fine * 0.6;
      line([x - 1.7, y - 2 * f, x, y, x + 0.2, y - 2.5 * g, x, y, x + 1.5, y - 1], forest, 0.44);
    } else if (type === 'stone' && extra) {
      c.globalAlpha = extra * 0.78;
      line([x - 2, y, x - 0.5, y - 2, x + 1.4, y - 0.3, x - 2, y], stroke, 0.4, land);
      if (micro) line([x - 0.5, y - 1.8, x + 0.1, y - 0.4], stroke, 0.2);
    }
  }
  c.globalAlpha = 1;
}

function village(c, o, s, line, circle, detail, seed) {
  let t = o.type,
    fort = t === 'Castle' || t === 'Fort',
    capital = t === 'Capital',
    walled = capital || fort || t === 'City';
  const { ink, land } = s,
    roof = s.mode === 7 ? '#8743a4' : s.mode === 6 ? ink : '#984731';
  let rand = engine.random(seed + '/buildings/' + o.id);
  function house(x, y, r, tower = false) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    line([-0.5, 0, -0.5, -1, 0.5, -1, 0.5, 0, -0.5, 0], ink, 0.09, land);
    line([-0.68, -0.94, 0, tower ? -2 : -1.55, 0.68, -0.94, -0.68, -0.94], ink, 0.095, roof);
    line([-0.13, 0, -0.13, -0.45, 0.13, -0.45, 0.13, 0], ink, 0.06, ink);
    if (detail >= 7) {
      for (let j = 0; j < 3; j++)
        line([-0.38 + j * 0.25, -1.03, -0.21 + j * 0.18, tower ? -1.48 : -1.22], land, 0.035);
      for (let j = 0; j < 4; j++) line([0.21, -0.12 - j * 0.11, 0.41, -0.12 - j * 0.11], ink, 0.032);
      line([-0.33, -0.74, -0.33, -0.55, 0.33, -0.55, 0.33, -0.74], ink, 0.07);
      line([-0.43, -1.04, -0.03, tower ? -1.77 : -1.38], land, 0.07);
    }
    if (tower) line([0, -1.97, 0, -2.57, 0.58, -2.42, 0, -2.25], ink, 0.07, roof);
    c.restore();
  }
  if (walled) circle(0, 0, 1.31, land, ink, 0.085);
  if (t === 'Port') {
    line([-0.95, 0.36, -0.95, 1.6, -0.6, 1.6, -0.6, 0.36], ink, 0.1, land);
    line(
      [
        -0.4, 1.1, 1.55, 1.1, 1.16, 1.45, 0, 1.45, -0.4, 1.1, 0.54, 1.1, 0.54, 0.12, 1.25, 0.95, 0.54,
        0.95,
      ],
      ink,
      0.08,
      land,
    );
  }
  if (t === 'Ruins') {
    line(
      [-1, 1, -1, -1, -0.46, -0.68, -0.46, 0.63, 0.1, 0.63, 0.1, -0.3, 1, -0.53, 1, 1, -1, 1],
      ink,
      0.12,
      land,
    );
    return;
  }
  let count =
    { Capital: 9, City: 7, Town: 5, Village: 3, Hamlet: 1, Castle: 3, Fort: 2, Port: 4 }[t] || 1;
  for (let j = 0; j < count; j++) {
    let row = Math.floor(j / 3);
    house(
      ((j % 3) - (Math.min(count, 3) - 1) / 2) * 0.72,
      (row - (Math.ceil(count / 3) - 1) / 2) * 0.61 + 0.28 + rand() * 0.16,
      0.51 + rand() * 0.16,
    );
  }
  if (walled) {
    house(0, 0.35, capital || fort ? 0.96 : 0.7, true);
    line(
      [
        -1.24, 0.2, -0.91, 0.73, -0.4, 0.95, 0.4, 0.95, 0.91, 0.73, 1.24, 0.2, 1.24, 0.69, 0.8, 1.19, 0,
        1.38, -0.8, 1.19, -1.24, 0.69, -1.24, 0.2,
      ],
      ink,
      0.075,
      land,
    );
    for (let x of [-1, 1]) house(x, 0.8, 0.55);
    line([-0.17, 1.33, -0.17, 1.1, 0.17, 1.1, 0.17, 1.33], ink, 0.065, ink);
  }
}
