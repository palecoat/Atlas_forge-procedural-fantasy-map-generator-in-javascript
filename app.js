const $ = (id) => document.getElementById(id),
  map = $('map'),
  ctx = map.getContext('2d'),
  dlg = $('dialog');
const icons = {
  panel: 'M3 4H21V20H3Z M9 4V20',
  spark: 'M10 3Q10 12 2 13Q10 13 10 22Q11 13 19 13Q11 12 10 3ZM19 2V8M16 5H22',
  palette: 'M12 3a9 9 0 1 0 0 18c5 0-2-7 5-7 7 0 4-11-5-11ZM7 11h.5M11 7h.5M16 8h.5',
  tune: 'M3 7h5m5 0h8M3 17h10m5 0h3M8 5h5v4H8ZM13 15h5v4h-5Z',
  undo: 'M3 10h12q6 0 6 8M9 4l-6 6 6 6',
  redo: 'M21 10H9q-6 0-6 8M15 4l6 6-6 6',
  layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  folder: 'M2 19V5h7l3 3h9v3M2 19l3-8h17l-3 8Z',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  down: 'M6 9l6 6 6-6',
  dice: 'M3 3H21V21H3ZM7 7h1m8 0h1m-5 5h.3M7 17h1m8 0h1',
  copy: 'M8 8H21V21H8ZM15 5V3H3v12h2',
  refresh: 'M20 9A8 8 0 0 0 5 7L3 10m0-6v6h6M4 15a8 8 0 0 0 15 2l2-3m0 6v-6h-6',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18Z',
  mount: 'M2 19 10 4l8 15ZM14 11l3-5 6 13h-5M7 10l3 2 3-2',
  castle: 'M3 21V6h3v3h3V3h6v6h3V6h3v15ZM10 21v-6h4v6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  fit: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  size: 'M3 5h18v14H3ZM7 5v4m5-4v3m5-3v4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
  seed: 'M3 8l9-5 9 5v9l-9 5-9-5ZM3 8l9 5 9-5m-9 5v9',
  Select: 'M4 3l16 8-7 2-3 7Z',
  Pan: 'M7 12V6q1-3 3-1v6-8q2-2 3 0v8-6q2-2 3 0v7-4q2-2 3 0v8l-3 5H9l-6-8q0-3 4 0Z',
  Terrain: 'M9 13 19 3q4-1 2 3L12 16M9 13q-4 0-4 4l-3 3q11 2 10-4Z',
  River: 'M4 3q18 4 6 8T20 21M10 3q18 4 5 9T22 18',
  Lake: 'M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2Z',
  Kingdom: 'M5 22V3q4-2 7 0t8 0v11q-5 2-8 0t-7 0',
  Landmark: 'M12 22S4 14 4 9a8 8 0 0 1 16 0q0 5-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  Label: 'M4 7V4h16v3M12 4v16m-4 0h8',
  close: 'M5 5l14 14M19 5 5 19',
};
const icon = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[k] + '"/></svg>';
for (let el of document.querySelectorAll('[data-i]')) {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.i));
  if (el.title) !el.hasAttribute('aria-label') && el.setAttribute('aria-label', el.title);
}
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const options = (a) => a.map((v) => '<option>' + esc(v) + '</option>').join('');
const select = (id, a, label) =>
  '<label>' + label + '<select id="' + id + '">' + options(a) + '</select></label>';
const button = (id, t) => '<button class="action" id="' + id + '">' + t + '</button>';
const settings = [
  [
    'World generation',
    'globe',
    [
      ['layout', 'World layout', ['Balanced', 'Pangaea', 'Archipelago', 'Inland sea']],
      ['continents', 'Continents', 1, 9],
      ['land', 'Land coverage', 15, 75],
      ['islands', 'Island frequency'],
      ['coast', 'Coastline complexity'],
    ],
  ],
  [
    'Geography',
    'mount',
    [
      ['mountains', 'Mountain density'],
      ['peaks', 'Mountain height'],
      ['forest', 'Forest coverage'],
      ['desert', 'Desert coverage'],
      ['plains', 'Plains & grasslands'],
      ['swamp', 'Swamp frequency'],
      ['lakes', 'Lake frequency'],
      ['rivers', 'River density'],
      ['length', 'Average river length'],
      ['bias', 'Climate bias', ['Temperate', 'Tropical', 'Frozen', 'Arid']],
    ],
  ],
  [
    'Civilization',
    'castle',
    [
      ['kingdoms', 'Kingdoms', 1, 18],
      ['cities', 'Cities', 0, 45],
      ['towns', 'Towns', 0, 90],
      ['villages', 'Villages', 0, 160],
      ['density', 'Settlement density', 25, 150],
      ['population', 'Population bias', ['Balanced', 'Urban', 'Rural']],
      ['forts', 'Castles & forts'],
      ['roads', 'Road density'],
      ['borders', 'Border complexity'],
    ],
  ],
];
$('settings').innerHTML = settings
  .map(
    ([title, img, fields], j) =>
      '<details ' +
      (!j ? 'open' : '') +
      '><summary>' +
      icon(img) +
      title +
      icon('down') +
      '</summary><div class="group">' +
      (!j
        ? '<div class="row"><label>Width (px)<input type="number" id="width" min="600" max="3200"></label><label>Height (px)<input type="number" id="height" min="450" max="2400"></label></div>'
        : '') +
      fields
        .map(([id, label, min = 0, max = 100]) =>
          Array.isArray(min)
            ? select(id, min, label)
            : '<label>' +
              label +
              '<output id="v' +
              id +
              '"></output><input type="range" min="' +
              min +
              '" max="' +
              max +
              '" id="' +
              id +
              '"></label>',
        )
        .join('') +
      '</div></details>',
  )
  .join('');
let w,
  art,
  style = styles[0],
  camera = { x: 0, y: 0, k: 1 },
  selected,
  tool = 'Select',
  dirty = false,
  busy = false,
  past = [],
  future = [],
  detail = 1,
  timer,
  frame,
  stamp = 0;
let library = { presets: [], styles: [] };
try {
  library = JSON.parse(localStorage.atlasLibrary) || library;
} catch {}
function saveLibrary() {
  try {
    localStorage.atlasLibrary = JSON.stringify(library);
  } catch {
    notify('Browser storage unavailable. Export your library to keep it.');
  }
}
function notify(text, ms = 2600) {
  clearTimeout(timer);
  $('message').textContent = text;
  $('message').hidden = !text;
  if (ms) timer = setTimeout(() => notify('', 0), ms);
}
mountSynthesis();
const keys = Object.keys(engine.defaults);
function params() {
  return Object.fromEntries(
    keys.map((k) => [
      k,
      k === 'noiseScale'
        ? 2 ** Number($(k).value)
        : typeof engine.defaults[k] === 'number'
          ? Number($(k).value)
          : $(k).value,
    ]),
  );
}
function update() {
  for (let k of keys) {
    let el = $(k);
    if (el.type === 'range') {
      el.style.setProperty('--pct', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
      $('v' + k).textContent =
        k === 'noiseScale'
          ? (2 ** +el.value).toFixed(2) + '×'
          : k === 'persistence' || k === 'lacunarity'
            ? Number(el.value).toFixed(2)
            : el.value +
              (['octaves', 'continents', 'cities', 'towns', 'villages', 'kingdoms'].includes(k)
                ? ''
                : '%');
    }
  }
  updateSynthesis();
  const changes = params();
  let pending = w && keys.some((k) => changes[k] !== w.p[k]);
  $('apply').classList.toggle('pending', !!pending);
  $('apply').innerHTML = icon('refresh') + (pending ? 'Apply & regenerate' : 'Regenerate');
}
function setParams(p) {
  p = { ...engine.defaults, ...p };
  for (let k of keys) $(k).value = k === 'noiseScale' ? Math.log2(p[k]) : p[k];
  update();
}
setParams(engine.defaults);
$('left').oninput = update;
$('dice').onclick = () => {
  $('seed').value = crypto.getRandomValues(new Uint32Array(1))[0];
  update();
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('seed').value);
    notify('Seed copied');
  } catch {
    $('seed').select();
    notify(document.execCommand('copy') ? 'Seed copied' : 'Press Ctrl+C to copy');
  }
};
$('panel').onclick = $('collapse').onclick = () => {
  $('left').hidden = !$('left').hidden;
};
$('left').hidden = innerWidth <= 960;
function populate() {
  let all = styles.concat(library.styles);
  if (!all.some((a) => a.title === style.title)) all.push(style);
  $('style').innerHTML = options(all.map((s) => s.title));
  $('style').value = style.title;
  $('style').onchange = () => {
    style = all[$('style').selectedIndex];
    render();
  };
}
populate();
function task(fn, args, graphics = false) {
  return new Promise((resolve, reject) => {
    let source =
      'const engine=(' +
      AtlasEngine +
      ')();' +
      (graphics ? 'function surface(w,h){return new OffscreenCanvas(w,h)};' + graphicsSource() : '') +
      ';onmessage=e=>{let a=(' +
      fn +
      ')(...e.data);' +
      (graphics
        ? 'a.canvas=a.canvas.transferToImageBitmap();postMessage(a,[a.canvas])'
        : 'postMessage(a)') +
      '}';
    let url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' })),
      worker;
    function done() {
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
    function fallback() {
      done();
      requestAnimationFrame(() => {
        try {
          resolve(fn(...args));
        } catch (e) {
          reject(e);
        }
      });
    }
    try {
      worker = new Worker(url);
      worker.onmessage = (e) => {
        done();
        resolve(e.data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        fallback();
      };
      worker.postMessage(args);
    } catch {
      fallback();
    }
  });
}
async function generate(variation = false) {
  if (busy || (dirty && !confirm('Replace this edited world? Save a project first to keep it.'))) return;
  for (let k of keys) if (!$(k).reportValidity()) return;
  if (variation && w && keys.every((k) => params()[k] === w.p[k])) {
    $('dice').click();
  }
  busy = true;
  $('generate').disabled = $('apply').disabled = true;
  notify('Charting the world…', 0);
  try {
    let next = await task((p) => engine.generate(p), [params()]);
    w = next;
    past = [];
    future = [];
    dirty = false;
    camera = { x: 0, y: 0, k: 1 };
    detail = 1;
    selectObject();
    choose('Select');
    update();
    if (innerWidth <= 960) $('left').hidden = true;
    await render();
    notify('');
  } catch (e) {
    notify(e.message);
  } finally {
    busy = false;
    $('generate').disabled = $('apply').disabled = false;
  }
}
$('apply').onclick = () => generate();
$('generate').onclick = () => generate(true);
function stats() {
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  $('dims').innerHTML = icon('size') + w.p.width + ' × ' + w.p.height;
  $('current').innerHTML = icon('seed') + 'Seed ' + esc(w.p.seed);
  $('status').textContent = w.objects.filter((o) => o.group === 'town').length + ' settlements';
}
async function render(local = null) {
  if (!w) return;
  stats();
  let id = ++stamp;
  $('export').disabled = true;
  const painter = createPainter(w, style, layers);
  tiles.reset(painter, local);
  const next = await painter.draw(1);
  if (!next) return;
  next.overviewBoxes = next.boxes;
  if (id !== stamp) {
    next.canvas.close?.();
    return;
  }
  art?.canvas.close?.();
  art = next;
  detail = 1;
  tiles.plan();
  paint();
  $('export').disabled = false;
}
function transform() {
  let { width, height } = w.p,
    k = Math.min(map.clientWidth / width, map.clientHeight / height) * camera.k;
  return {
    k,
    x: (map.clientWidth - width * k) / 2 + camera.x,
    y: (map.clientHeight - height * k) / 2 + camera.y,
  };
}
function paint() {
  if (!art || !w) return;
  let { width, height } = w.p,
    { k, x, y } = transform(),
    d = devicePixelRatio;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = style.sea;
  ctx.fillRect(0, 0, map.clientWidth, map.clientHeight);
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.drawImage(art.canvas, 0, 0);
  tiles.compose(ctx);
  if (selected) {
    let [u, v] = xy(selected.i);
    ctx.beginPath();
    ctx.arc(u, v, 16 / k, 0, 7);
    ctx.lineWidth = 3 / k;
    ctx.strokeStyle = '#7b46ef';
    ctx.stroke();
  }
  if (stroke.length) {
    ctx.strokeStyle = '#916aff99';
    ctx.lineWidth = radius() * 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i of stroke) ctx.lineTo(...xy(i));
    ctx.stroke();
  }
  $('percent').innerHTML = icon('search') + Math.round(camera.k * 100) + '%';
}
function refresh() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}
new ResizeObserver(() => {
  map.width = Math.round(map.clientWidth * devicePixelRatio);
  map.height = Math.round(map.clientHeight * devicePixelRatio);
  refresh();
}).observe(map);

function zoom(f, u = map.clientWidth / 2, v = map.clientHeight / 2) {
  if (!art) return;
  let t = transform(),
    k = Math.min(20, Math.max(0.35, camera.k * f)),
    ratio = k / camera.k;
  camera.x += (u - t.x - (w.p.width * t.k) / 2) * (1 - ratio);
  camera.y += (v - t.y - (w.p.height * t.k) / 2) * (1 - ratio);
  camera.k = k;
  refresh();
}
map.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
};
$('plus').onclick = () => zoom(1.3);
$('minus').onclick = () => zoom(1 / 1.3);
$('fit').onclick = () => {
  camera = { x: 0, y: 0, k: 1 };
  zoom(1);
};
