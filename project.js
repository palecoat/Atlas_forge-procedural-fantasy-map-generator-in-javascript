$('layer').onclick = () => {
  dialog(
    'Map layers',
    Object.keys(layers)
      .map(
        (k) =>
          '<div class="row"><label for="l' +
          k +
          '">' +
          (k === 'Population' ? 'Population density' : k) +
          '</label><input id="l' +
          k +
          '" type="checkbox" ' +
          (layers[k] ? 'checked' : '') +
          '></div>',
      )
      .join(''),
  );
  for (let k in layers)
    $('l' + k).onchange = (e) => {
      layers[k] = e.target.checked;
      render();
    };
};
$('custom').onclick = () => {
  let colors = {
    sea: 'Ocean',
    land: 'Land',
    forest: 'Forests',
    ink: 'Ink',
    water: 'Rivers',
    border: 'Borders',
  };
  dialog(
    'Customize style',
    '<label>Style name<input id="title" value="' +
      esc(style.title) +
      ' custom"></label>' +
      Object.entries(colors)
        .map(
          ([k, t]) =>
            '<label class="row">' +
            t +
            '<input id="c' +
            k +
            '" type="color" value="' +
            style[k] +
            '"></label>',
        )
        .join('') +
      select('font', [...new Set(styles.map((a) => a.font))], 'Label font') +
      ['texture', 'symbols', 'labels']
        .map(
          (k, j) =>
            '<label>' +
            ['Paper grain', 'Symbol size', 'Label size'][j] +
            '<input type="range" min="' +
            (j ? 50 : 0) +
            '" max="' +
            (j ? 180 : 100) +
            '" id="c' +
            k +
            '" value="' +
            style[k] +
            '"></label>',
        )
        .join('') +
      button('saveStyle', 'Save and apply'),
  );
  $('font').value = style.font;
  $('saveStyle').onclick = () => {
    let title = $('title').value.trim();
    if (!title || styles.some((s) => s.title === title)) return $('title').focus();
    style = { ...style, title, font: $('font').value };
    for (let k in colors) style[k] = $('c' + k).value;
    for (let k of ['texture', 'symbols', 'labels']) style[k] = +$('c' + k).value;
    library.styles = library.styles.filter((s) => s.title !== title).concat(style);
    saveLibrary();
    populate();
    render();
    dlg.close();
  };
};
$('presets').onclick = () => {
  const presets = landscapePresets.concat(library.presets);
  dialog(
    'Generation presets',
    select(
      'saved',
      presets.map((a) => a.title),
      'Preset',
    ) +
      button('loadPreset', 'Load settings') +
      '<label>Preset name<input id="title" maxlength="60"></label>' +
      button('savePreset', 'Save current settings') +
      button('library', 'Export presets and styles') +
      button('import', 'Import library'),
  );
  $('loadPreset').onclick = () => {
    setParams(presets[$('saved').selectedIndex].p);
    dlg.close();
  };
  $('savePreset').onclick = () => {
    let title = $('title').value.trim();
    if (!title) return $('title').focus();
    library.presets = library.presets.filter((a) => a.title !== title).concat({ title, p: params() });
    saveLibrary();
    dlg.close();
  };
  $('library').onclick = () =>
    download(new Blob([JSON.stringify(library)], { type: 'application/json' }), 'library.json');
  $('import').onclick = () => {
    dlg.close();
    $('open').click();
  };
};
function download(blob, file) {
  let a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Atlas-' + file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function encode(data) {
  return JSON.stringify(data, (k, v) => {
    if (!ArrayBuffer.isView(v)) return v;
    let b = new Uint8Array(v.buffer),
      str = '';
    for (let i = 0; i < b.length; i += 16000) str += String.fromCharCode(...b.subarray(i, i + 16000));
    return { array: v.constructor.name, data: btoa(str) };
  });
}
function decode(str) {
  return JSON.parse(str, (k, v) => {
    if (v?.array === 'Float32Array' || v?.array === 'Int32Array') {
      let bytes = Uint8Array.from(atob(v.data), (c) => c.charCodeAt(0));
      return new (v.array === 'Float32Array' ? Float32Array : Int32Array)(bytes.buffer);
    }
    return v;
  });
}
const project = () => encode({ version: 1, world: w, style, layers, camera });
function save() {
  if (w) {
    download(new Blob([project()], { type: 'application/json' }), 'project.json');
    dirty = false;
  }
}
function loadProject(data) {
  const validStyle = (s) =>
    s &&
    typeof s.title === 'string' &&
    styles.some((t) => t.mode === s.mode) &&
    styles.some((t) => t.font === s.font) &&
    ['land', 'sea', 'forest', 'water', 'ink', 'border'].every((k) => /^#[0-9a-f]{6}$/i.test(s[k])) &&
    ['texture', 'labels', 'symbols'].every((k) => Number.isFinite(s[k]));
  if (
    data.presets &&
    Array.isArray(data.styles) &&
    Array.isArray(data.presets) &&
    data.styles.every(validStyle) &&
    data.presets.every((a) => a.p && typeof a.title === 'string')
  ) {
    library = data;
    saveLibrary();
    populate();
    notify('Library imported');
    return;
  }
  let a = data.world;
  if (
    data.version !== 1 ||
    !a ||
    !a.p ||
    !Array.isArray(a.objects) ||
    !Array.isArray(a.roads) ||
    !validStyle(data.style) ||
    !data.camera ||
    !data.layers ||
    a.W !== Math.ceil(a.p.width / 4) ||
    a.H !== Math.ceil(a.p.height / 4) ||
    a.W * a.H > 500000 ||
    a.p.width > 3200 ||
    a.p.height > 2400 ||
    ['z', 'bio', 'temp', 'wet', 'down', 'flow', 'area', 'region', 'province', 'realm'].some(
      (k) => !ArrayBuffer.isView(a[k]) || a[k].length !== a.W * a.H,
    )
  )
    throw Error();
  if (dirty && !confirm('Replace the edited world?')) return;
  a.p = { ...engine.defaults, ...a.p };
  w = a;
  style = data.style;
  camera = data.camera;
  Object.keys(layers).forEach((k) => (layers[k] = !!data.layers[k]));
  past = [];
  future = [];
  dirty = false;
  detail = 1;
  setParams(w.p);
  populate();
  choose('Select');
  selectObject();
  render();
}
$('open').onclick = () => $('upload').click();
$('upload').onchange = async (e) => {
  let file = e.target.files[0];
  e.target.value = '';
  if (file && !busy)
    try {
      loadProject(decode(await file.text()));
    } catch {
      notify('Choose an Atlas Forge project or library JSON file');
    }
};
function svgMap() {
  let { width, height } = w.p;
  let base = drawMap(w, style, { ...layers, Labels: false }, detail, true);
  let text = layers.Labels
    ? drawMap(w, style, layers, detail)
        .labels.map(
          (a) =>
            '<text x="' +
            a.x +
            '" y="' +
            a.y +
            '" text-anchor="middle" dominant-baseline="central" style="font:' +
            esc(a.font) +
            '" fill="' +
            a.color +
            '" stroke="' +
            style.land +
            '" stroke-width="3" paint-order="stroke">' +
            esc(a.title) +
            '</text>',
        )
        .join('')
    : '';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '"><image width="100%" height="100%" href="' +
    base.canvas.toDataURL() +
    '"/>' +
    base.svg.join('') +
    text +
    '</svg>'
  );
}
let exporting = false;
$('export').onclick = () => {
  if (!art) return;
  dialog(
    'Export map',
    select(
      'outputScale',
      [1, 2, 4].map((n) => n + '×  ·  ' + w.p.width * n + ' × ' + w.p.height * n + ' px'),
      'Full map resolution',
    ) +
      button('png', 'Full map · PNG') +
      button('screen', 'Current view · PNG') +
      button('svg', 'Layered map · SVG') +
      button('save', 'Save project · JSON') +
      button('next', 'Generate next seed (+1)'),
  );
  $('png').onclick = async () => {
    const scale = [1, 2, 4][$('outputScale').selectedIndex];
    dlg.close();
    if (exporting) return;
    exporting = true;
    notify('Preparing PNG…', 0);
    try {
      let blob = await exportPNG(scale, (n) => notify('Rendering PNG · ' + n + '%', 0));
      download(blob, 'map-' + scale + 'x.png');
      notify('Map exported');
    } catch (e) {
      notify(e.message, 5000);
    } finally {
      exporting = false;
    }
  };
  $('screen').onclick = () => {
    map.toBlob((b) => download(b, 'view.png'));
    dlg.close();
  };
  $('svg').onclick = () => {
    dlg.close();
    download(new Blob([svgMap()], { type: 'image/svg+xml' }), 'map.svg');
  };
  $('save').onclick = () => {
    save();
    dlg.close();
  };
  $('next').onclick = () => {
    let seed = w.p.seed;
    $('seed').value = /\d+$/.test(seed)
      ? seed.replace(/\d+$/, (a) => String(BigInt(a) + 1n))
      : seed + '-1';
    update();
    dlg.close();
    generate();
  };
};
document.addEventListener('keydown', (e) => {
  if (dlg.open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || !w) return;
  let k = e.key.toLowerCase(),
    ctrl = e.ctrlKey || e.metaKey;
  let f = ctrl
    ? {
        s: save,
        o: () => $('open').click(),
        z: () => $(e.shiftKey ? 'redo' : 'undo').click(),
        y: () => $('redo').click(),
      }[k]
    : {
        ' ': () => (space = true),
        escape: () => {
          choose('Select');
          selectObject();
        },
        delete: () => $('remove')?.click(),
        b: () => choose('Terrain'),
        v: () => choose('Select'),
        '+': () => zoom(1.3),
        '=': () => zoom(1.3),
        '-': () => zoom(0.77),
        0: () => $('fit').click(),
      }[k];
  if (f) {
    e.preventDefault();
    f();
  }
});
window.onkeyup = (e) => {
  if (e.key === ' ') space = false;
};
generate().then(() => {
  if (location.search === '?test') {
    let script = document.createElement('script');
    script.src = 'tests.js?revision=4';
    document.body.append(script);
  }
});
