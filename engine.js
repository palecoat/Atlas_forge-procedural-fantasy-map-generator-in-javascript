// The factory is self-contained so a file:// page can run it in a Blob worker.
function AtlasEngine() {
  const biomes = [
    'Ocean',
    'Plains',
    'Grassland',
    'Forest',
    'Rainforest',
    'Desert',
    'Swamp',
    'Tundra',
    'Hills',
    'Mountains',
    'Lake',
  ];
  const synthesis = {
    noiseType: 'value',
    fractalType: 'classic',
    noiseScale: 1,
    octaves: 5,
    persistence: 0.5,
    lacunarity: 2,
    warpStrength: 35,
  };
  function terrainSampler(p, value, r) {
    const table = new Uint8Array(512);
    for (let i = 0; i < 256; i++) table[i] = i;
    for (let i = 255; i > 0; i--) {
      let j = Math.floor(r() * (i + 1));
      [table[i], table[j]] = [table[j], table[i]];
    }
    table.set(table.subarray(0, 256), 256);
    const hash = (x, y) => table[table[x & 255] + (y & 255)];
    const mix = (a, b, t) => a + (b - a) * t,
      fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const open = p.noiseType === 'openSimplex2',
      count = open ? 24 : 8;
    const angles = Array.from({ length: 256 }, (_, i) => ((i + (open ? 0.5 : 0)) * Math.PI * 2) / count);
    const gx = angles.map(Math.cos),
      gy = angles.map(Math.sin);
    function dot(i, j, x, y) {
      const h = hash(i, j);
      return gx[h] * x + gy[h] * y;
    }
    function perlin(x, y) {
      let i = Math.floor(x),
        j = Math.floor(y);
      x -= i;
      y -= j;
      return clamp(
        1.7 *
          mix(
            mix(dot(i, j, x, y), dot(i + 1, j, x - 1, y), fade(x)),
            mix(dot(i, j + 1, x, y - 1), dot(i + 1, j + 1, x - 1, y - 1), fade(x)),
            fade(y),
          ),
      );
    }
    function kernel(i, j, x, y) {
      let v = 0.5 - x * x - y * y;
      return v <= 0 ? 0 : v * v * v * v * dot(i, j, x, y);
    }
    function simplex(x, y) {
      const skew = (x + y) * 0.3660254037844386,
        g = 0.21132486540518713;
      let i = Math.floor(x + skew),
        j = Math.floor(y + skew);
      x += g * (i + j) - i;
      y += g * (i + j) - j;
      let a = x > y ? 1 : 0,
        b = 1 - a;
      return clamp(
        (open ? 99.836854 : 94) *
          (kernel(i, j, x, y) +
            kernel(i + a, j + b, x - a + g, y - b + g) +
            kernel(i + 1, j + 1, x - 1 + 2 * g, y - 1 + 2 * g)),
      );
    }
    const jitter = Float32Array.from({ length: 512 }, r);
    function worley(x, y) {
      let ix = Math.floor(x),
        iy = Math.floor(y),
        d = 2;
      for (let i = ix - 1; i <= ix + 1; i++)
        for (let j = iy - 1; j <= iy + 1; j++) {
          let h = hash(i, j) * 2,
            dx = i + jitter[h] - x,
            dy = j + jitter[h + 1] - y;
          d = Math.min(d, dx * dx + dy * dy);
        }
      return clamp(1 - 2.1 * Math.sqrt(d));
    }
    function cubicRow(i, j, t) {
      let a = value(i - 1, j),
        b = value(i, j),
        c = value(i + 1, j),
        d = value(i + 2, j);
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }
    function cubic(x, y) {
      let i = Math.floor(x),
        j = Math.floor(y),
        t = y - j;
      x -= i;
      let a = cubicRow(i, j - 1, x),
        b = cubicRow(i, j, x),
        c = cubicRow(i, j + 1, x),
        d = cubicRow(i, j + 2, x);
      return clamp(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
    }
    let base = { perlin, simplex, openSimplex2: simplex, worley, cubic, value }[p.noiseType] || value;
    const scale = Math.max(0.25, Math.min(4, p.noiseScale)),
      mode = p.fractalType;
    if (mode === 'classic' || mode === 'none') return (x, y) => base(x / scale, y / scale);
    return (x, y) => {
      x /= scale;
      y /= scale;
      if (mode === 'warp') {
        const dx = base(x * 0.77 + 27, y * 0.77),
          dy = base(x * 0.77, y * 0.77 + 53);
        x += dx * p.warpStrength * 0.026;
        y += dy * p.warpStrength * 0.026;
      }
      let sum = 0,
        power = 0,
        amp = 1,
        weight = 1;
      for (let j = 0; j < Math.min(8, p.octaves); j++) {
        let v = base(x, y);
        if (mode === 'ridged') {
          let ridge = (1 - Math.abs(v)) ** 2;
          v = 2 * ridge * weight - 0.8;
          weight = Math.min(1, 2 * ridge);
        }
        if (mode === 'billow') v = 2 * Math.abs(v) - 0.8;
        if (mode === 'pingPong') v = 1 - 2 * Math.abs((((v + 1) * 2.5) % 2) - 1);
        if (mode === 'hybrid') {
          v *= weight;
          weight = Math.min(1, Math.max(0.15, 0.55 + v));
        }
        sum += amp * v;
        power += amp * amp;
        amp *= p.persistence;
        x = x * p.lacunarity + 17.32;
        y = y * p.lacunarity - 8.91;
      }
      return clamp(sum / Math.sqrt(power));
    };
  }
  const defaults = {
    ...synthesis,
    seed: 'Eldoria-42',
    width: 2000,
    height: 1400,
    layout: 'Balanced',
    continents: 4,
    land: 47,
    islands: 42,
    coast: 60,
    mountains: 45,
    peaks: 70,
    forest: 50,
    desert: 32,
    plains: 45,
    swamp: 30,
    lakes: 35,
    rivers: 55,
    length: 65,
    bias: 'Temperate',
    kingdoms: 8,
    cities: 14,
    towns: 30,
    villages: 65,
    density: 100,
    population: 'Balanced',
    forts: 35,
    roads: 55,
    borders: 42,
  };
  function random(seed) {
    let a = 2166136261;
    for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
    return () => {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function noise(r) {
    const values = Float32Array.from({ length: 65536 }, () => r() * 2 - 1);
    return (x, y) => {
      let a = Math.floor(x),
        b = Math.floor(y),
        i = (a + 256 * b) & 65535;
      x -= a;
      y -= b;
      x *= x * (3 - 2 * x);
      y *= y * (3 - 2 * y);
      return (
        (values[i] * (1 - x) + values[(i + 1) & 65535] * x) * (1 - y) +
        (values[(i + 256) & 65535] * (1 - x) + values[(i + 257) & 65535] * x) * y
      );
    };
  }
  function name(seed, o) {
    const r = random([seed, o.id, o.type, o.rev || 0].join('/')),
      pick = (s) => {
        let a = s.split(' ');
        return a[Math.floor(r() * a.length)];
      };
    let c = o.culture % 4 || 0;
    let word =
      pick(
        [
          'Ael Bel Cal Dor El Fen Gal Har Is Lor Mor Nor Or Rav Sil Thal Val Wyn',
          'Ar Brann Dun Eir Fjell Grim Hal Kar Nord Or Sten Tor Ul Var',
          'Az Ba Dha Es Fa Ir Ka Mir Na Qir Sa Tal Va Zar',
          'Ae Cael Dael Ela Iri Lys Mae Nae Ori Rae Syl Tira Vael Yve',
        ][c],
      ) +
      (r() < 0.32 ? pick('an ar en el or ri a al') : '') +
      pick(
        [
          'mere ford dale wick haven fall well bury mont thorn crest holt',
          'heim gard vik stad skar burg land holm dal',
          'ara im esh ir az an ah aat iar',
          'ion iel ia is yn ora eth ien a',
        ][c],
      );
    if (['Kingdom', 'Empire', 'Continent', 'Ocean', 'Sea', 'Province'].includes(o.type))
      word = word.slice(0, 3) + pick('oria eria anor aen enor aria ond ania orin eth aos ael');
    return (
      {
        Lake: 'Lake ' + word,
        River: word + ' River',
        Castle: word + ' Keep',
        Fort: 'Fort ' + word,
        Ruins: 'Ruins of ' + word,
        Volcano: 'Mount ' + word,
        Temple: word + ' Shrine',
        Dungeon: word + ' Depths',
        'Magic site': word + ' Stones',
        'Mountain range': word + ' Peaks',
        Mountains: 'Mount ' + word,
        Forest: word + ' Wood',
        Rainforest: word + ' Wilds',
        Desert: word + ' Sands',
        Ocean: word + ' Ocean',
        Sea: word + ' Sea',
        Reef: word + ' Reef',
        Canyon: word + ' Gorge',
        Cliffs: word + ' Cliffs',
      }[o.type] || word
    );
  }
  class Heap {
    a = [];
    push(i, d) {
      let a = this.a,
        j = a.length;
      while (j && a[(j - 1) >> 1][1] > d) {
        a[j] = a[(j - 1) >> 1];
        j = (j - 1) >> 1;
      }
      a[j] = [i, d];
    }
    pop() {
      let a = this.a,
        t = a[0],
        x = a.pop(),
        i = 0;
      if (a.length) {
        while (i * 2 + 1 < a.length) {
          let k = i * 2 + 1;
          if (a[k + 1]?.[1] < a[k][1]) k++;
          if (a[k][1] >= x[1]) break;
          a[i] = a[k];
          i = k;
        }
        a[i] = x;
      }
      return t;
    }
  }
  function grid(w) {
    const { W, H } = w,
      N = W * H,
      dirs = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W];
    const dist = (i, j) => Math.hypot((i % W) - (j % W), ((i / W) | 0) - ((j / W) | 0));
    const near = (i) =>
      dirs.map((d) => i + d).filter((j) => j >= 0 && j < N && Math.abs((j % W) - (i % W)) <= 1);
    return { N, dirs, dist, near };
  }
  function add(w, type, i, group, extra = {}) {
    let o = {
      id: ++w.serial,
      type,
      i,
      group,
      culture: (i % w.W < w.W / 2 ? 0 : 2) + (i / w.W < w.H / 2 ? 1 : 0),
      ...extra,
    };
    o.name = name(w.p.seed, o);
    while (w.objects.some((a) => a.name === o.name)) {
      o.rev = (o.rev || 0) + 1;
      o.name = name(w.p.seed, o);
    }
    w.objects.push(o);
    return o;
  }
  function generate(p, preview = false) {
    p = { ...defaults, ...p };
    const W = Math.ceil(p.width / 4),
      H = Math.ceil(p.height / 4),
      N = W * H,
      F = () => new Float32Array(N),
      I = () => new Int32Array(N);
    const w = {
      p,
      W,
      H,
      serial: 0,
      objects: [],
      roads: [],
      z: F(),
      bio: I(),
      temp: F(),
      wet: F(),
      realm: I(),
      province: I(),
      area: I(),
      region: I(),
      down: I().fill(-1),
      flow: F(),
    };
    const { z, bio, temp, wet, realm, province, area, region, down, flow } = w,
      { near, dist, dirs } = grid(w);
    const rng = (s) => random(p.seed + '/' + s),
      r = rng('terrain'),
      legacy = noise(r),
      n = terrainSampler(p, legacy, rng('gradients')),
      classic = p.fractalType === 'classic',
      land = [],
      centers = [];
    const arch = p.layout === 'Archipelago',
      single = p.layout === 'Pangaea',
      ring = p.layout === 'Inland sea',
      k = single ? 1 : arch ? p.continents * 5 : p.continents;
    for (let a = 0; a < k; a++) {
      let best = -1,
        x,
        y;
      for (let b = 0; b < 40; b++) {
        let u = 0.14 + 0.72 * r(),
          v = 0.17 + 0.66 * r();
        if (!a && k === 1) {
          u = 0.5;
          v = 0.5;
        }
        if (ring) {
          u = 0.5 + 0.32 * Math.cos((a * 6.28) / k);
          v = 0.5 + 0.32 * Math.sin((a * 6.28) / k);
        }
        let score = Math.min(2, ...centers.map(([x, y]) => Math.hypot(u - x, v - y)));
        if (score > best) {
          best = score;
          x = u;
          y = v;
        }
      }
      centers.push([x, y, (0.6 / Math.sqrt(k)) * (0.75 + r() * 0.45)]);
    }
    for (let i = 0; i < N; i++) {
      let u = ((i % W) + 0.5) / W,
        v = (((i / W) | 0) + 0.5) / H,
        x = u * 6,
        y = v * 5;
      let a = u + 0.09 * n(x, y) + (classic ? 0.035 * n(x * 3, y * 3) : 0),
        b = v + 0.13 * n(x + 50, y) + (classic ? 0.04 * n(x * 3 + 33, y * 3) : 0);
      let h = -10,
        second = -10;
      for (let [cx, cy, s] of centers) {
        let v = 1 - Math.sqrt((a - cx) ** 2 + (b - cy) ** 2) / s;
        if (v > h) {
          second = h;
          h = v;
        } else second = Math.max(second, v);
      }
      if (single) h += 0.12 * n(x * p.continents * 0.4, y * p.continents * 0.4);
      if (!ring) h -= Math.max(0, 0.29 - (h - second)) * 3;
      let edge = Math.min(u, v, 1 - u, 1 - v);
      z[i] =
        h +
        0.34 * n(x * 1.7, y * 1.7) +
        p.islands * 0.005 * n(x * 5, y * 5) +
        p.coast *
          0.002 *
          (n(x * 12, y * 12) + (classic ? 0.55 * n(x * 26, y * 26) + 0.3 * n(x * 52, y * 52) : 0)) -
        Math.max(0, 0.12 - edge) * 17 -
        (ring ? Math.max(0, 0.26 - Math.hypot(u - 0.5, v - 0.5)) * 9 : 0) -
        (edge < 0.01 ? 10 : 0);
    }
    const sea = z.slice().sort()[Math.floor(N * (1 - p.land / 100))];
    for (let i = 0; i < N; i++) {
      let x = ((i % W) / W) * 7,
        y = (i / N) * 6,
        h = z[i] - sea;
      if (h <= 0) {
        z[i] = 0;
        continue;
      }
      land.push(i);
      let ridge = Math.abs(
        n(x + 22 + n(x * 3, y * 3) * 0.18, y) +
          (classic ? 0.24 * n(x * 2, y * 2) + 0.09 * n(x * 6, y * 6) : 0),
      );
      let peak =
        Math.max(0, 1 - ridge / (0.05 + p.mountains * 0.005)) *
        Math.max(0, n(x * 0.68 + 15, y * 0.68) + 0.34);
      z[i] = Math.max(
        0.001,
        Math.min(
          1.3,
          h * 0.24 + Math.min(1, h * 5) * (0.08 + n(x * 4, y * 4) * 0.06 + peak * p.peaks * 0.014),
        ),
      );
    }
    if (preview) return z;
    // Connected water and land components, then retain the largest enclosed lakes.
    function groups(ids, match, visit) {
      let seen = new Uint8Array(N);
      for (let i of ids)
        if (!seen[i]) {
          let q = [i];
          seen[i] = 1;
          for (let j = 0; j < q.length; j++)
            for (let d of dirs.slice(0, 4)) {
              let t = q[j] + d;
              if (t >= 0 && t < N && !seen[t] && match(t, i)) {
                seen[t] = 1;
                q.push(t);
              }
            }
          visit(q);
        }
    }
    let water = [];
    groups(
      z.keys(),
      (j, i) => !!z[j] === !!z[i],
      (q) => {
        if (!z[q[0]]) water.push(q);
        else if (q.length > 40) {
          let o = add(w, q.length > 1000 ? 'Continent' : 'Island', q[q.length >> 1], 'area', {
            size: q.length,
          });
          for (let i of q) area[i] = o.id;
        }
      },
    );
    water.sort((a, b) => b.length - a.length);
    // Limit land added by filling depressions in highly fragmented terrain.
    let fillBudget = classic && p.noiseType === 'value' && p.noiseScale === 1 ? Infinity : N * 0.015;
    let fillFrom = water.length;
    while (fillFrom > 1 && water[fillFrom - 1].length <= fillBudget) {
      fillBudget -= water[--fillFrom].length;
    }
    water.forEach((q, j) => {
      if (j >= fillFrom && j > Math.ceil(p.lakes / 5) && q.length < N * 0.015) {
        for (let i of q) {
          z[i] = 0.02;
          land.push(i);
          area[i] = area[near(i).find((t) => area[t])] || 0;
        }
        return;
      }
      let o = add(w, j ? (q.length > N * 0.015 ? 'Sea' : 'Lake') : 'Ocean', q[q.length >> 1], 'area', {
        size: q.length,
      });
      for (let i of q) {
        area[i] = o.id;
        bio[i] = j ? 10 : 0;
      }
    });
    // Priority flood starts at shore. Each parent is strictly lower than its children.
    let heap = new Heap(),
      seen = new Uint8Array(N),
      order = [],
      distance = I(),
      queue = [];
    for (let i of land)
      if (near(i).some((j) => !z[j])) {
        seen[i] = 1;
        heap.push(i, z[i]);
        queue.push(i);
        distance[i] = 1;
      }
    for (let i = 0; i < queue.length; i++)
      for (let d of dirs) {
        let j = queue[i] + d;
        if (z[j] && !distance[j]) {
          distance[j] = distance[queue[i]] + 1;
          queue.push(j);
        }
      }
    while (heap.a.length) {
      let [i] = heap.pop();
      order.push(i);
      for (let d of dirs) {
        let j = i + d;
        if (z[j] && !seen[j]) {
          seen[j] = 1;
          z[j] = Math.max(z[j], z[i] + 0.00001);
          heap.push(j, z[j]);
        }
      }
    }
    let high = 0.62 - (p.mountains - 45) * 0.003;
    for (let i of order) {
      let x = ((i % W) / W) * 9,
        y = (i / N) * 7,
        lat = Math.abs(i / N - 0.5) * 2;
      temp[i] =
        1.06 -
        lat * 0.93 -
        z[i] * 0.42 +
        { Temperate: 0, Tropical: 0.22, Frozen: -0.24, Arid: 0.1 }[p.bias];
      wet[i] =
        0.48 +
        0.38 * legacy(x + 76, y) +
        0.19 * legacy(x * 3, y * 3) +
        0.21 * Math.exp(-distance[i] / 8) -
        Math.max(0, (z[i - 10] || 0) - z[i]) * 0.48 -
        (p.bias === 'Arid' ? 0.28 : 0);
      let slope = -1;
      for (let d of dirs) {
        let j = i + d,
          s = (z[i] - z[j]) / (Math.abs(d) === 1 || Math.abs(d) === W ? 1 : 1.414);
        if (s > slope) {
          slope = s;
          down[i] = j;
        }
      }
      flow[i] = Math.max(0.05, wet[i]);
    }
    for (let i of order.reverse()) flow[down[i]] += flow[i];
    let sources = land
      .filter((i) => z[i] > 0.1 && distance[i] > (N < 50000 ? 1 : 3) && flow[i] > (N < 50000 ? 0.5 : 2))
      .sort((a, b) => distance[b] - distance[a]);
    let river = I(),
      rr = rng('rivers');
    for (let j = 0, count = 0; j < 2000 && count < (p.rivers * N) / 210000 && sources.length; j++) {
      let i = sources[Math.floor(sources.length * rr() ** (0.45 + p.length * 0.035))],
        path = [];
      while (z[i] && !river[i]) {
        path.push(i);
        i = down[i];
      }
      if (
        path.length < Math.max(3, (4 + p.length * 0.16) * Math.min(1, Math.sqrt(N / 175000))) ||
        w.objects.some((o) => o.type === 'River' && dist(o.i, path[0]) < 12)
      )
        continue;
      path.push(i);
      let o = add(w, 'River', path[0], 'water', { path });
      count++;
      for (let t of path) if (!river[t]) river[t] = o.id;
    }
    for (let i of land) {
      let m = wet[i] + (river[i] ? 0.1 : 0),
        t = temp[i];
      bio[i] =
        z[i] > high
          ? 9
          : t < 0.24
            ? 7
            : z[i] > high * 0.78
              ? 8
              : m < 0.09 + p.desert * 0.008 && t > 0.49
                ? 5
                : z[i] < 0.17 && m > 0.94 - p.swamp * 0.006
                  ? 6
                  : m > 0.83 - p.forest * 0.006 + (p.plains - 45) * 0.002
                    ? t > 0.77
                      ? 4
                      : 3
                    : m < 0.43 + p.plains * 0.002
                      ? 1
                      : 2;
    }
    groups(
      land,
      (j, i) => bio[j] === bio[i],
      (q) => {
        let b = bio[q[0]];
        if ([9, 3, 4, 5].includes(b) && q.length > (b === 9 ? 12 : 110)) {
          let o = add(w, b === 9 ? 'Mountain range' : biomes[b], q[q.length >> 1], 'region', {
            size: q.length,
          });
          for (let i of q) region[i] = o.id;
        }
      },
    );

    let rnd = rng('people'),
      cities = [],
      caps = [],
      places = [];
    function site(type, gap, pop = 0, rule = () => true) {
      let best = -Infinity,
        at = -1;
      for (let a = 0; a < 350; a++) {
        let i = land[Math.floor(rnd() * land.length)];
        if (!rule(i) || places.some((j) => dist(i, j) < gap)) continue;
        let score =
          rnd() * 2 +
          (river[i] ? 1 : 0) +
          (distance[i] === 1 ? 0.7 : 0) -
          ([5, 7, 9, 6].includes(bio[i]) ? 1 : 0) -
          z[i] +
          (type === 'Castle' || type === 'Fort' ? z[i] * 3 : 0);
        if (score > best) {
          best = score;
          at = i;
        }
      }
      if (at < 0) return;
      places.push(at);
      let o = add(
        w,
        type,
        at,
        pop ? 'town' : 'poi',
        pop
          ? {
              pop: Math.round(
                pop *
                  (0.45 + rnd()) *
                  (p.population === 'Urban'
                    ? pop > 5000
                      ? 2
                      : 0.5
                    : p.population === 'Rural'
                      ? pop > 5000
                        ? 0.5
                        : 2
                      : 1),
              ),
            }
          : {},
      );
      if (pop) cities.push(o);
      return o;
    }
    for (let a = 0; a < p.kingdoms; a++) {
      let city = site('Capital', Math.sqrt(N / p.kingdoms) * 0.43, 50000) || site('Capital', 3, 50000);
      if (city) caps.push(add(w, a % 4 ? 'Kingdom' : 'Empire', city.i, 'realm', { capital: city.id }));
    }
    for (let [type, num, pop] of [
      ['City', p.cities, 18000],
      ['Port', p.towns * 0.25, 4500],
      [
        'Town',
        Math.round((p.towns * p.density) / 100) - Math.round((p.towns * 0.25 * p.density) / 100),
        3200,
      ],
      ['Village', p.villages, 470],
      ['Hamlet', p.villages * 0.35, 100],
      ['Castle', p.forts * 0.22, 650],
      ['Fort', p.forts * 0.18, 230],
    ])
      for (let j = 0; j < Math.round(num * (type === 'Town' ? 1 : p.density / 100)); j++)
        site(type, type === 'City' ? 15 : 7, pop, (i) => type !== 'Port' || distance[i] === 1);
    // Multi-source cost growth. Uninhabited islands inherit the closest coastal realm.
    function grow(seeds, field, limit) {
      let costs = F().fill(Infinity);
      for (let o of seeds) {
        costs[o.i] = 0;
        field[o.i] = o.id;
        heap.push(o.i, 0);
      }
      while (heap.a.length) {
        let [i, c] = heap.pop();
        if (c > costs[i] + 0.0001) continue;
        for (let d of dirs) {
          let j = i + d;
          if (!z[j] || (limit && realm[i] !== realm[j])) continue;
          let v =
            c +
            1 +
            Math.abs(z[i] - z[j]) * 6 +
            (river[j] ? 1 : 0) +
            p.borders * 0.05 * (1 + legacy((j % W) / 9, j / W / 9));
          if (v < costs[j]) {
            field[j] = field[i];
            costs[j] = v;
            heap.push(j, costs[j]);
          }
        }
      }
      for (let i of land)
        if (!field[i]) {
          let choices = limit ? seeds.filter((o) => realm[o.i] === realm[i]) : seeds;
          if (choices.length)
            field[i] = choices.reduce((a, b) => (dist(a.i, i) < dist(b.i, i) ? a : b)).id;
        }
    }
    grow(caps, realm, false);
    let prov = cities
      .filter((o) => ['Capital', 'City', 'Port'].includes(o.type))
      .map((o) => add(w, 'Province', o.i, 'province'));
    grow(prov, province, true);
    for (let o of cities)
      if (o.type !== 'Capital') {
        o.culture = caps.find((a) => a.id === realm[o.i])?.culture || 0;
        o.name = name(p.seed, o);
        while (w.objects.some((a) => a !== o && a.name === o.name)) {
          o.rev = (o.rev || 0) + 1;
          o.name = name(p.seed, o);
        }
      }
    for (let type of [
      'Volcano',
      'Cliffs',
      'Canyon',
      'Reef',
      'Ruins',
      'Temple',
      'Dungeon',
      'Magic site',
    ]) {
      for (let j = 0; j < 3; j++) {
        let o = site(type, 11, 0, (i) =>
          type === 'Volcano'
            ? bio[i] === 9
            : type === 'Cliffs'
              ? distance[i] === 1 && z[i] > 0.16
              : type === 'Canyon'
                ? river[i] && z[i] > 0.25
                : type === 'Reef'
                  ? distance[i] === 1
                  : true,
        );
        if (o && type === 'Reef') o.i = near(o.i).find((t) => !z[t]);
      }
    }
    // Name a connected shelf sea near the middle of the ocean basin.
    let ocean = w.objects.find((o) => o.type === 'Ocean');
    let center = -1,
      score = Infinity;
    for (let i = 0; i < N; i++)
      if (area[i] === ocean.id) {
        let v = Math.hypot((i % W) - W * 0.43, i / W - H * 0.5);
        if (v > score) continue;
        for (let d of dirs) for (let k = 1; k <= 12; k++) if (z[i + d * k]) v += 2;
        if (v < score) {
          score = v;
          center = i;
        }
      }
    if (center >= 0) {
      let q = [center],
        o = add(w, 'Sea', center, 'area');
      area[center] = o.id;
      for (let i of q)
        for (let j of near(i))
          if (area[j] === ocean.id && dist(center, j) < Math.min(W, H) * 0.1) {
            q.push(j);
            area[j] = o.id;
          }
      o.size = q.length;
      ocean.size -= q.length;
    }
    roads(w);
    return w;
  }
  function roads(w) {
    let { W, z, bio, p, objects } = w,
      { N, dist, dirs } = grid(w),
      nodes = objects.filter((o) => o.group === 'town'),
      prev = new Int32Array(N),
      cost = new Float64Array(N),
      used = new Uint8Array(N);
    w.roads = [];
    if (!p.roads) return;
    let r = random(p.seed + 'roads');
    function route(a, b) {
      let h = new Heap(),
        start = a.i,
        end = b.i;
      cost.fill(Infinity);
      cost[start] = 0;
      h.push(start, 0);
      let closed = new Set();
      while (h.a.length) {
        let [i] = h.pop();
        if (closed.has(i)) continue;
        closed.add(i);
        if (i === end) {
          let path = [i];
          while (i !== start) {
            used[i] = 1;
            path.push((i = prev[i]));
          }
          w.roads.push({ a: a.id, b: b.id, path });
          return true;
        }
        for (let d of dirs) {
          let j = i + d;
          if (!z[j] || Math.abs((i % W) - (j % W)) > 1) continue;
          let c =
            cost[i] +
            (used[j] ? 0.65 : 1) +
            (bio[j] === 9 ? 10 : bio[j] === 6 ? 3 : 0) +
            Math.abs(z[i] - z[j]) * 9 +
            (w.flow[j] > 15 ? 2 : 0);
          if (c < cost[j]) {
            cost[j] = c;
            prev[j] = i;
            h.push(j, c + dist(j, end));
          }
        }
      }
    }
    let component = new Int32Array(N);
    for (let a of nodes)
      if (!component[a.i]) {
        let queue = [a.i];
        component[a.i] = a.id;
        for (let i of queue)
          for (let d of dirs) {
            let j = i + d;
            if (z[j] && !component[j] && Math.abs((i % W) - (j % W)) <= 1) {
              component[j] = a.id;
              queue.push(j);
            }
          }
      }
    const edges = [];
    nodes.forEach((a, i) => {
      for (let b of nodes.slice(0, i))
        if (component[a.i] === component[b.i]) edges.push([a, b, dist(a.i, b.i)]);
    });
    edges.sort((a, b) => a[2] - b[2]);
    const parent = {},
      root = (i) => (parent[i] ? root(parent[i]) : i);
    for (let [a, b, d] of edges) {
      if (d > Math.sqrt(N / nodes.length) * 3.3 && nodes.length > 240) break;
      let x = root(a.id),
        y = root(b.id);
      if (x === y && (d > 30 || r() > p.roads * 0.004)) continue;
      if (route(a, b) && x !== y) parent[x] = y;
    }
  }
  return { generate, synthesis, defaults, biomes, random, name, add, grid, roads };
}
if (typeof module !== 'undefined') module.exports = AtlasEngine;
