// Open index.html?test in a disposable tab. All mutations stay in memory.
(async () => {
  const output = document.createElement('pre');
  output.style =
    'position:fixed;inset:5%;z-index:20;background:#171820;padding:20px;overflow:auto;white-space:pre-wrap';
  document.body.append(output);
  function assert(ok, label) {
    if (!ok) throw Error(label);
    output.textContent += 'PASS  ' + label + '\n';
  }
  try {
    const testPainter = createPainter(w, style, layers);
    const tile = { left: 990, top: 650, scale: 6, pw: 360, ph: 270 };
    let first = await testPainter.draw(12, tile);
    let begin = performance.now();
    const adjacent = await testPainter.draw(12, { ...tile, left: 1020 });
    const t = performance.now() - begin;
    const repeated = await testPainter.draw(12, tile);
    const raw = (bitmap) => {
      let c = surface(360, 270).getContext('2d', { willReadFrequently: true });
      c.drawImage(bitmap, 0, 0);
      return c.getImageData(0, 0, 360, 270).data;
    };
    const a1 = raw(first.canvas),
      a2 = raw(repeated.canvas);
    const mismatch = a1.reduce((n, x, i) => n + (x !== a2[i]), 0);
    assert(mismatch === 0, 'Stable detailed tile after panning · ' + mismatch + ' channel differences');
    const scratch = surface(180, 270).getContext('2d');
    const overlap = (a, x) => {
      scratch.drawImage(a.canvas, -x, 0);
      return scratch.getImageData(0, 0, 180, 270).data;
    };
    const left = overlap(first, 180),
      right = overlap(adjacent, 0);
    const delta = left.reduce((v, n, i) => v + Math.abs(n - right[i]), 0) / left.length;
    assert(
      delta < 2,
      'Overlapping tiles match, mean difference ' +
        delta.toFixed(2) +
        ' · ' +
        Math.round(t) +
        ' ms cached scene',
    );
    for (let a of [first, repeated, adjacent]) a.canvas.close?.();
    for (let zoom of [2, 4, 8]) {
      let frame = await testPainter.draw(zoom, { ...tile, scale: zoom / 2 });
      assert(
        frame.boxes.length > 0 && frame.canvas.width === 360,
        zoom * 100 + '% detail and label layout',
      );
      frame.canvas.close?.();
    }
    testPainter.stop();
    let active = encode(w);
    setParams({
      ...w.p,
      noiseType: 'worley',
      fractalType: 'warp',
      octaves: 7,
      persistence: 0.72,
      lacunarity: 2.5,
      noiseScale: 2,
      warpStrength: 86,
    });
    let restored = decode(encode(params()));
    assert(
      restored.noiseScale === 2 &&
        restored.octaves === 7 &&
        restored.fractalType === 'warp' &&
        restored.noiseType === 'worley' &&
        restored.warpStrength === 86 &&
        restored.lacunarity === 2.5 &&
        restored.persistence === 0.72 &&
        active === encode(w),
      'Advanced settings round trip and pending state',
    );
    setParams(w.p);
    const baseline = encode(w),
      started = performance.now();
    const other = await task((p) => engine.generate(p), [w.p]);
    assert(
      encode(other) === baseline,
      'Identical serialized world, ' +
        baseline.length +
        ' bytes in ' +
        Math.round(performance.now() - started) +
        ' ms including serialization',
    );
    const { near } = engine.grid(w);
    assert(
      w.z.every((v, i) => !v || w.z[w.down[i]] < v),
      'Strict downhill drainage',
    );
    assert(
      w.objects
        .filter((o) => o.path)
        .every(
          (o) =>
            o.path.every((i, j, a) => !j || w.z[a[j - 1]] > w.z[i]) &&
            (!w.z[o.path.at(-1)] || w.objects.some((a) => a.path?.slice(0, -1).includes(o.path.at(-1)))),
        ),
      'Rivers reach water or a downstream channel',
    );
    assert(
      w.objects
        .filter((o) => o.type === 'Port')
        .every((o) => w.z[o.i] && near(o.i).some((j) => !w.z[j])),
      'Coastal ports',
    );
    assert(
      w.roads.every((o) => o.path.every((i) => w.z[i])),
      'Roads stay on land',
    );
    let more = await task((p) => engine.generate(p), [{ ...w.p, land: 65 }]);
    assert(more.z.filter(Boolean).length > w.z.filter(Boolean).length, 'Land coverage increases');
    let hashes = new Set(),
      closeups = new Set();
    function hash(canvas) {
      let c = surface(180, 120),
        g = c.getContext('2d');
      g.drawImage(canvas, 0, 0, 180, 120);
      return g.getImageData(0, 0, 180, 120).data.reduce((a, b) => Math.imul(a ^ b, 16777619), 1);
    }
    for (let s of styles) {
      const painter = createPainter(w, s, layers);
      let a = await painter.draw(1);
      hashes.add(hash(a.canvas));
      a.canvas.close?.();
      let b = await painter.draw(20, { ...tile, scale: 10 });
      closeups.add(hash(b.canvas));
      b.canvas.close?.();
      painter.stop();
    }
    assert(
      hashes.size === 8 && closeups.size === 8 && encode(w) === baseline,
      'Eight distinct styles at 100% and 2000%, unchanged data',
    );
    let normal = hash(art.canvas);
    for (let k in layers) {
      let a = await task(drawMap, [w, style, { ...layers, [k]: !layers[k] }], true);
      assert(hash(a.canvas) !== normal, k + ' visibility');
      a.canvas.close?.();
    }
    let o = w.objects.find((a) => a.pop);
    selectObject(o);
    $('newName').click();
    const changed = encode(w);
    assert(baseline !== changed, 'Renaming');
    $('undo').click();
    assert(encode(w) === baseline, 'Undo');
    $('redo').click();
    assert(encode(w) === changed, 'Redo');
    let data = project();
    dirty = false;
    loadProject(decode(data));
    assert(project() === data, 'Project round trip');
    let svg = new DOMParser().parseFromString(svgMap(), 'image/svg+xml');
    assert(
      !svg.querySelector('parsererror') && svg.querySelector('path') && svg.querySelector('text'),
      'Parse SVG with vector paths and labels',
    );
    let png = await new Promise((r) => drawMap(w, style, layers).canvas.toBlob(r));
    let bmp = await createImageBitmap(png);
    assert(bmp.width === 2000 && bmp.height === 1400, 'Decode PNG');
    bmp.close();
    for (let n of [2, 4]) {
      const png = await exportPNG(n);
      let decoded = await createImageBitmap(png, { resizeWidth: 100, resizeHeight: 70 });
      let header = new DataView(await png.slice(0, 24).arrayBuffer());
      assert(
        header.getUint32(16) === 2000 * n && header.getUint32(20) === 1400 * n && decoded.width === 100,
        'Decode ' + n + '× streamed PNG',
      );
      decoded.close();
    }
    let old = decode(project());
    for (let key in engine.synthesis) delete old.world.p[key];
    loadProject(old);
    assert(
      Object.keys(engine.synthesis).every((k) => w.p[k] === engine.synthesis[k]) &&
        encode(w) === changed,
      'Older project with edited world preserved',
    );
    let city = w.objects.find((a) => a.type === 'City');
    const edit = (t, at, obj) => {
      choose(t, obj);
      stroke = [at];
      applyStroke(at, ...xy(at));
      stroke = [];
    };
    edit('Settlement', city.i);
    assert(w.objects.length === other.objects.length + 1, 'Add settlement');
    let created = selected,
      at = engine
        .grid(w)
        .near(city.i)
        .find((i) => w.z[i]);
    edit('Move', at, created);
    assert(created.i === at, 'Move settlement');
    $('remove').click();
    assert(!byId(created.id), 'Delete settlement');
    edit('Landmark', at);
    assert(selected.type === 'Custom POI', 'Add point of interest');
    edit('Kingdom', at);
    assert(w.realm[at] === selected.id, 'Create and paint kingdom');
    let source = w.objects.find((o) => o.path).i;
    edit('River', source);
    assert(selected.path.length > 1 && !w.z[selected.path.at(-1)], 'Draw river');
    let start = w.z.findIndex((v, i) => v && w.bio[i] !== 1 && !w.objects.some((a) => a.i === i));
    edit('Terrain', start);
    assert(w.bio[start] === 1, 'Terrain brush');
    edit('Lake', start);
    assert(w.bio[start] === 10, 'Lake brush');
    $('undo').click();
    assert(w.bio[start] === 1, 'Undo terrain changes');
    $('redo').click();
    assert(w.bio[start] === 10, 'Redo terrain changes');
    output.textContent += 'All checks passed.';
  } catch (err) {
    output.textContent += 'FAIL  ' + err.stack;
  }
})();
