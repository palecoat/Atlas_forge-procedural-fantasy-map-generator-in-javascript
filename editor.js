let stroke = [];
const tools = [
  'Select',
  'Pan',
  'Terrain',
  'River',
  'Lake',
  'Settlement',
  'Kingdom',
  'Landmark',
  'Label',
];
$('tools').innerHTML = tools
  .map(
    (t) =>
      '<button title="' +
      t +
      '" aria-label="' +
      t +
      '" id="tool' +
      t +
      '">' +
      icon(t === 'Settlement' ? 'castle' : t) +
      '</button>',
  )
  .join('');
const townTypes = ['City', 'Town', 'Port', 'Village', 'Hamlet', 'Castle', 'Fort', 'Capital'];
const byId = (id) => w.objects.find((o) => o.id === id);
const xy = (i) => [(((i % w.W) + 0.5) * w.p.width) / w.W, ((((i / w.W) | 0) + 0.5) * w.p.height) / w.H];
const cell = (x, y) =>
  x >= 0 && y >= 0 && x < w.p.width && y < w.p.height
    ? Math.floor((y * w.H) / w.p.height) * w.W + Math.floor((x * w.W) / w.p.width)
    : -1;
const radius = () => Number($('radius')?.value || 1);
const heading = (t) =>
  '<div class="heading">' +
  esc(t) +
  '<button title="Close" id="dismiss">' +
  icon('close') +
  '</button></div>';
function dialog(title, html) {
  dlg.innerHTML = heading(title) + html;
  $('dismiss').onclick = () => dlg.close();
  dlg.showModal();
}
let target;
for (let t of tools) $('tool' + t).onclick = () => choose(t);
function choose(t, o) {
  if (!w) return;
  tool = t;
  target = o;
  stroke = [];
  for (let a of tools) $('tool' + a).classList.toggle('active', a === t);
  let el = $('options'),
    html = '',
    brush = '<label>Brush size<input type="range" min="1" max="18" id="radius" value="5"></label>';
  if (t === 'Settlement') html = select('kind', townTypes, 'Place settlement');
  if (t === 'Landmark')
    html = select(
      'kind',
      ['Custom POI', 'Ruins', 'Temple', 'Dungeon', 'Magic site', 'Volcano', 'Cliffs', 'Reef', 'Canyon'],
      'Place landmark',
    );
  if (t === 'Terrain') html = select('kind', engine.biomes.slice(1, 10), 'Paint land') + brush;
  if (t === 'Kingdom')
    html =
      select(
        'kind',
        ['New kingdom', ...w.objects.filter((a) => a.group === 'realm').map((a) => a.name)],
        'Paint borders',
      ) + brush;
  if (t === 'Lake')
    html = (o ? select('kind', ['Expand', 'Shrink'], 'Reshape lake') : 'Draw a lake on land') + brush;
  if (t === 'River')
    html = 'Drag from high ground toward water. The river follows the nearest downhill route.';
  if (t === 'Move' || t === 'Position') html = 'Click a new position';
  if (t === 'Label') html = 'Click to place a label';
  el.hidden = !html;
  el.innerHTML = html
    ? '<div class="row">' +
      t +
      '<div class="grow"></div><button id="cancel" title="Cancel">' +
      icon('close') +
      '</button></div>' +
      html
    : '';
  if (html) $('cancel').onclick = () => choose('Select');
  if (o && t === 'Kingdom') $('kind').value = o.name;
  if (t !== 'Select' && t !== 'Pan') selectObject();
  map.style.cursor = ['Select', 'Pan'].includes(t) ? 'grab' : 'crosshair';
}
// Store object snapshots and only the grid cells touched by a command.
function change(fn) {
  let before = structuredClone(w);
  if (selected?.id < 0) {
    selected.id = ++w.serial;
    w.objects.push(selected);
    w.region[selected.i] = selected.id;
  }
  let result = fn();
  if (result !== false && (tool === 'Lake' || tool === 'River' || selected?.path)) {
    // Keep tributaries connected if a user replaces or removes their receiving channel.
    let channels = w.objects.filter((o) => o.path);
    for (let o of channels) {
      let u = o.path.at(-1);
      if (w.z[u] && !channels.some((a) => a !== o && a.path.includes(u))) {
        while (w.z[u] && w.down[u] >= 0 && w.z[w.down[u]] < w.z[u]) o.path.push((u = w.down[u]));
      }
    }
  }
  if (result === false) {
    w = before;
    selectObject(byId(selected?.id));
    return;
  }
  let diff = { objects: before.objects, roads: before.roads, serial: before.serial, cells: [] };
  for (let k in w)
    if (ArrayBuffer.isView(w[k]))
      for (let i = 0; i < w[k].length; i++)
        if (w[k][i] !== before[k][i]) diff.cells.push([k, i, before[k][i]]);
  past.push(diff);
  if (past.length > 50) past.shift();
  dirty = true;
  future = [];
  choose('Select');
  selectObject(result);
  // A plain biome-only brush cannot affect remote labels or hydrology.
  let local = null;
  if (diff.cells.length && diff.cells.every((a) => a[0] === 'bio') && w.serial === diff.serial) {
    local = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (let [, i] of diff.cells) {
      let [x, y] = xy(i);
      local.left = Math.min(local.left, x - 170);
      local.right = Math.max(local.right, x + 170);
      local.top = Math.min(local.top, y - 170);
      local.bottom = Math.max(local.bottom, y + 170);
    }
  }
  render(local);
}
function restore(from, to) {
  if (!from.length || busy) return;
  let diff = from.pop();
  for (let a of diff.cells) {
    let [k, i, v] = a;
    a[2] = w[k][i];
    w[k][i] = v;
  }
  for (let k of ['objects', 'roads', 'serial']) [w[k], diff[k]] = [diff[k], w[k]];
  to.push(diff);
  dirty = true;
  choose('Select');
  selectObject();
  render();
}
$('undo').onclick = () => restore(past, future);
$('redo').onclick = () => restore(future, past);
function selectObject(o, at = o?.i) {
  selected = o;
  refresh();
  const el = $('right');
  el.hidden = !o;
  el.innerHTML = '';
  if (!o) return;
  let data = w.z[at]
    ? [
        engine.biomes[w.bio[at]],
        Math.round(w.z[at] * 4000) + ' m elevation',
        Math.round(w.temp[at] * 46 - 13) + ' °C',
      ]
    : ['Water'];
  data.push('Map position ' + xy(at).map(Math.round).join(', '));
  if (o.path)
    data.push(
      Math.round(
        o.path.reduce((sum, j, k, path) => sum + (k ? engine.grid(w).dist(j, path[k - 1]) * 4 : 0), 0),
      ) + ' km course',
    );
  if (o.size) data.push((o.size * 16).toLocaleString() + ' km²');
  if (o.group === 'realm')
    data.push(
      w.objects
        .filter((a) => a.pop && w.realm[a.i] === o.id)
        .reduce((n, a) => n + a.pop, 0)
        .toLocaleString() + ' residents',
    );
  if (o.pop) data.push(w.roads.filter((a) => [a.a, a.b].includes(o.id)).length + ' roads');
  const related = [w.realm[at], w.province[at], w.area[at], w.region[at]]
    .map(byId)
    .filter((a) => a && a !== o);
  let movable = ['town', 'poi', 'label'].includes(o.group),
    editable = movable || o.path || o.type === 'Lake' || o.group === 'realm';
  el.innerHTML =
    heading(o.type).replace('dismiss', 'dismissInfo') +
    '<div class="group"><label>Name<input id="rename" maxlength="80" value="' +
    esc(o.name) +
    '"></label>' +
    button('newName', icon('dice') + 'Regenerate name') +
    (o.pop
      ? select('townType', townTypes, 'Type') +
        '<label>Population<input id="pop" type="number" min="1" max="10000000" value="' +
        o.pop +
        '"></label>'
      : '') +
    '<p>' +
    data.join('<br>') +
    '</p>' +
    related.map((a) => button('link' + a.id, esc(a.name) + ' · ' + esc(a.type))).join('') +
    button('position', 'Move label') +
    (editable
      ? button(
          'modify',
          movable
            ? 'Move'
            : o.path
              ? 'Redraw river'
              : o.group === 'realm'
                ? 'Edit borders'
                : 'Reshape lake',
        )
      : '') +
    (movable || o.path ? button('remove', 'Delete') : '') +
    '</div>';
  $('dismissInfo').onclick = () => selectObject();
  for (let a of related) $('link' + a.id).onclick = () => selectObject(a);
  $('rename').onchange = (e) => {
    let v = e.target.value.trim();
    if (v)
      change(() => {
        o.name = v;
        return o;
      });
    else e.target.value = o.name;
  };
  $('newName').onclick = () =>
    change(() => {
      o.rev = (o.rev || 0) + 1;
      o.name = engine.name(w.p.seed, o);
      return o;
    });
  $('position').onclick = () => choose('Position', o);
  if (o.pop) {
    $('townType').value = o.type;
    $('townType').onchange = (e) => {
      if (validTown(e.target.value, o.i))
        change(() => {
          o.type = e.target.value;
          return o;
        });
      else e.target.value = o.type;
    };
    $('pop').onchange = (e) => {
      if (e.target.value && e.target.checkValidity())
        change(() => {
          o.pop = +e.target.value;
          return o;
        });
      else e.target.value = o.pop;
    };
  }
  if (editable)
    $('modify').onclick = () =>
      choose(movable ? 'Move' : o.path ? 'River' : o.group === 'realm' ? 'Kingdom' : 'Lake', o);
  if ($('remove'))
    $('remove').onclick = () =>
      change(() => {
        w.objects = w.objects.filter((a) => a !== o);
        w.roads = w.roads.filter((a) => a.a !== o.id && a.b !== o.id);
        for (let a of w.objects) if (a.capital === o.id) delete a.capital;
      });
}
function validTown(type, i) {
  if (!w.z[i]) {
    notify('Choose a land cell');
    return false;
  }
  if (
    type === 'Port' &&
    !engine
      .grid(w)
      .near(i)
      .some((j) => !w.z[j])
  ) {
    notify('Ports need a shoreline');
    return false;
  }
  return true;
}
function pick(i, x, y) {
  let { dist } = engine.grid(w),
    range = Math.min(8, 3 / transform().k);
  let box = art.boxes.find((b) => Math.abs(x - b.x) < b.a && Math.abs(y - b.y) < b.b);
  let point = w.objects
    .filter((o) => (o.group === 'town' && layers.Settlements) || (o.group === 'poi' && layers.POIs))
    .sort((a, b) => dist(i, a.i) - dist(i, b.i))[0];
  if (box && detail >= 2) return selectObject(byId(box.id));
  if (point) {
    let [u, v] = xy(point.i),
      radius =
        (((point.type === 'Capital' ? 17 : point.type === 'City' ? 11 : 8) * style.symbols) / 100) *
        Math.sqrt((w.p.width * w.p.height) / 2800000);
    if (Math.hypot(u - x, v - y) < Math.max(Math.min(range * 4, 15), radius)) return selectObject(point);
  }
  if (box) return selectObject(byId(box.id));
  if (layers.Geography) {
    let river = w.objects.find((o) => o.path?.some((j) => dist(i, j) < Math.max(0.99, range * 0.48)));
    if (river) return selectObject(river, i);
    if (w.region[i]) return selectObject(byId(w.region[i]), i);
    if (w.bio[i] === 9) {
      let o = { id: -i, type: 'Mountains', group: 'region', i, culture: 0 };
      o.name = engine.name(w.p.seed, o);
      return selectObject(o, i);
    }
  }
  selectObject(byId((layers.Political && w.realm[i]) || (layers.Geography && w.area[i])), i);
}
function applyStroke(i, x, y) {
  if (tool === 'Select') return pick(i, x, y);
  if (tool === 'Pan') return;
  let kind = $('kind')?.value,
    { near, dist } = engine.grid(w),
    type = tool === 'Move' ? target.type : kind;
  if ((tool === 'Settlement' || (tool === 'Move' && target.pop)) && !validTown(type, i)) return;
  let path = stroke.slice();
  change(() => {
    if (tool === 'Position') {
      target.label = i;
      return target;
    }
    if (tool === 'Move' || tool === 'Settlement') {
      let o = target || engine.add(w, kind, i, 'town', { pop: 1000 });
      o.i = i;
      for (let a of w.objects) if (a.capital === o.id) a.i = i;
      if (o.pop) {
        w.roads = w.roads.filter((a) => a.a !== o.id && a.b !== o.id);
        if (w.p.roads) {
          let q = [i],
            prev = new Map([[i, -1]]),
            ends = new Map(w.objects.filter((a) => a.pop && a !== o).map((a) => [a.i, a.id]));
          for (let u of q) {
            if (ends.has(u)) {
              let route = [];
              for (let j = u; j !== -1; j = prev.get(j)) route.push(j);
              w.roads.push({ a: o.id, b: ends.get(u), path: route });
              break;
            }
            for (let j of near(u))
              if (w.z[j] && !prev.has(j)) {
                prev.set(j, u);
                q.push(j);
              }
          }
        }
      }
      return o;
    }
    if (tool === 'Landmark' || tool === 'Label')
      return engine.add(w, kind || 'Label', i, kind ? 'poi' : 'label');
    if (tool === 'River') {
      let u = path[0],
        course = [u],
        j = 0;
      if (!w.z[u]) {
        notify('Begin on high ground');
        return false;
      }
      while (w.z[u]) {
        while (j < path.length && dist(u, path[j]) < 2) j++;
        let choices = near(u).filter((v) => w.z[v] < w.z[u]);
        if (!choices.length) {
          notify('No downhill outlet here');
          return false;
        }
        u =
          j === path.length && choices.includes(w.down[u])
            ? w.down[u]
            : choices.sort((a, b) => dist(a, path[j] ?? u) - dist(b, path[j] ?? u) + w.z[a] - w.z[b])[0];
        course.push(u);
      }
      let o = target || engine.add(w, 'River', course[0], 'water');
      o.path = course;
      o.i = course[0];
      return o;
    }
    const cells = new Set(),
      a = radius();
    for (let u of path)
      for (let y = -a; y <= a; y++)
        for (let x = -a; x <= a; x++) {
          let v = u + y * w.W + x;
          if (v >= 0 && v < w.z.length && dist(u, v) <= a) cells.add(v);
        }
    if (tool === 'Kingdom') {
      let start = [...cells].find((j) => w.z[j]);
      if (start === undefined) {
        notify('Paint territory on land');
        return false;
      }
      let o = $('kind').selectedIndex
        ? w.objects.filter((a) => a.group === 'realm')[$('kind').selectedIndex - 1]
        : engine.add(w, 'Kingdom', start, 'realm');
      let province =
        w.objects.find((a) => a.group === 'province' && w.realm[a.i] === o.id) ||
        engine.add(w, 'Province', start, 'province');
      for (let j of cells)
        if (w.z[j]) {
          w.realm[j] = o.id;
          w.province[j] = province.id;
        }
      return o;
    }
    if (tool === 'Terrain') {
      if (![...cells].some((j) => w.z[j])) {
        notify('Paint on land');
        return false;
      }
      for (let j of cells)
        if (w.z[j]) {
          w.bio[j] = engine.biomes.indexOf(kind);
          w.region[j] = 0;
        }
      if (['Mountains', 'Forest', 'Desert', 'Rainforest'].includes(kind)) {
        let q = [...cells].filter((j) => w.z[j]);
        if (!q.length) {
          notify('Paint on land');
          return false;
        }
        let o = engine.add(w, kind, q[0], 'region', { size: q.length });
        for (let j of q) w.region[j] = o.id;
        return o;
      }
      return;
    }
    if (tool === 'Lake') {
      let protectedCells = new Set(
        w.objects.filter((a) => a.pop || a.group === 'realm').map((a) => a.i),
      );
      let q = [...cells].filter((j) => w.z[j] && !protectedCells.has(j));
      if (kind === 'Shrink') {
        let saved = new Set(w.objects.flatMap((a) => (a.path ? [a.path.at(-1)] : [])));
        for (let a of w.objects) if (a.type === 'Port') for (let j of near(a.i)) saved.add(j);
        for (let j of cells)
          if (w.area[j] === target.id && !saved.has(j)) {
            let v = near(j).find((t) => w.z[t]);
            let outlet = near(j).find((t) => w.area[t] === target.id && !cells.has(t));
            if (v !== undefined && outlet !== undefined) {
              w.down[j] = outlet;
              w.z[j] = 0.000001;
              w.bio[j] = 1;
              for (let k of ['realm', 'province', 'area']) w[k][j] = w[k][v];
              target.size--;
            }
          }
        target.i = w.area.indexOf(target.id);
        if (target.i < 0) return false;
        return target;
      }
      if (!q.length) {
        notify('Choose open land for a lake');
        return false;
      }
      let o = target || engine.add(w, 'Lake', q[0], 'area', { size: 0 });
      for (let j of q) {
        w.z[j] = 0;
        w.down[j] = -1;
        w.bio[j] = 10;
        w.realm[j] = w.province[j] = w.region[j] = 0;
        w.area[j] = o.id;
        o.size++;
      }
      for (let a of w.objects)
        if (a.path) {
          let j = a.path.findIndex((t) => !w.z[t]);
          if (j >= 0) a.path.length = j + 1;
        }
      w.roads = w.roads.filter((a) => a.path.every((j) => w.z[j]));
      return o;
    }
  });
}
let drag,
  space = false,
  pointers = new Map(),
  pinch;
function point(e) {
  let t = transform(),
    x = (e.offsetX - t.x) / t.k,
    y = (e.offsetY - t.y) / t.k;
  return [cell(x, y), x, y];
}
map.onpointerdown = (e) => {
  if (!art || busy) return;
  map.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  if (pointers.size > 1) {
    stroke = [];
    drag = null;
    pinch = null;
    return;
  }
  let [i] = point(e);
  drag = {
    x: e.clientX,
    y: e.clientY,
    a: camera.x,
    b: camera.y,
    pan: space || e.button !== 0 || tool === 'Pan' || tool === 'Select',
    moved: false,
  };
  if (i >= 0 && !drag.pan) stroke = [i];
};
map.onpointermove = (e) => {
  if (!art || busy) return;
  let [i, x, y] = point(e);
  $('coords').textContent =
    i >= 0 ? Math.round(x) + ', ' + Math.round(y) + ' · ' + engine.biomes[w.bio[i]] : '';
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e);
  if (pointers.size === 2) {
    let [a, b] = pointers.values(),
      d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch && d) zoom(d / pinch);
    pinch = d;
    return;
  }
  if (!drag) return;
  let dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 3) drag.moved = true;
  if (drag.pan) {
    camera.x = drag.a + dx;
    camera.y = drag.b + dy;
    tiles.move();
  } else if (i >= 0 && stroke.at(-1) !== i) {
    if (stroke.length) {
      let [u, v] = xy(stroke.at(-1)),
        n = Math.ceil(Math.hypot(x - u, y - v) / 3);
      for (let j = 1; j < n; j++) stroke.push(cell(u + ((x - u) * j) / n, v + ((y - v) * j) / n));
    }
    stroke.push(i);
  }
  refresh();
};
map.onpointerup = (e) => {
  pointers.delete(e.pointerId);
  if (!drag) return;
  let pt = point(e);
  if (pt[0] >= 0 && (!drag.pan || (!drag.moved && !space))) applyStroke(...pt);
  drag = null;
  stroke = [];
  refresh();
};
map.onpointercancel = () => {
  drag = null;
  stroke = [];
  pointers.clear();
  refresh();
};
