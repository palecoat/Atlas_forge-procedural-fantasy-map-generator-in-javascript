function graphicsSource() {
  return [mapGeometry, terrainWash, terrainMarks, drawMarks, village, rgb, drawMap].join('\n');
}
// One scene per worker. Only lightweight map-space rectangles are sent during navigation.
function createPainter(world, theme, visible) {
  const args = [world, theme, { ...visible }],
    cache = {},
    pending = new Map();
  let worker,
    count = 0,
    stopped = false;
  function dispatch(e) {
    let { id, art } = e.data;
    let done = pending.get(id);
    pending.delete(id);
    if (done) done.resolve(art);
    else art.canvas.close();
  }
  function fallback(e) {
    e?.preventDefault();
    worker?.terminate();
    worker = null;
    for (let [id, job] of pending) {
      if (job.queued) continue;
      job.queued = true;
      requestAnimationFrame(() => {
        if (stopped) return;
        try {
          dispatch({ data: { id, art: drawMap(...args, job.detail, false, job.tile, cache) } });
        } catch (err) {
          pending.delete(id);
          job.reject(err);
        }
      });
    }
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    const source =
      'const engine=(' +
      AtlasEngine +
      ')();function surface(w,h){return new OffscreenCanvas(w,h)};' +
      graphicsSource() +
      ';let args,cache={};onmessage=e=>{let {init,id,detail,tile}=e.data;if(init){args=init;return}let art=drawMap(...args,detail,false,tile,cache);art.canvas=art.canvas.transferToImageBitmap();postMessage({id,art},[art.canvas])}';
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      worker = new Worker(url);
      worker.onmessage = dispatch;
      worker.onerror = fallback;
      worker.postMessage({ init: args });
    } catch {
      fallback();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return {
    draw(detail, tile = null) {
      if (stopped) return Promise.resolve(null);
      return new Promise((resolve, reject) => {
        let id = ++count;
        pending.set(id, { resolve, reject, detail, tile });
        if (worker) worker.postMessage({ id, detail, tile });
        else fallback();
      });
    },
    stop() {
      stopped = true;
      worker?.terminate();
      for (let j of pending.values()) j.resolve(null);
      pending.clear();
    },
  };
}
const tiles = (() => {
  let painter,
    bytes = 0,
    current = null,
    queue = [],
    inFlight = false,
    layout = [],
    lastZoom = 0,
    settleTimer,
    generation = 0;
  const cache = new Map(),
    pad = 10;
  function drop(key) {
    let t = cache.get(key);
    bytes -= t.bytes;
    t.canvas.close?.();
    cache.delete(key);
  }
  function touch(t) {
    cache.delete(t.key);
    cache.set(t.key, t);
  }
  function reset(next, local) {
    painter?.stop();
    painter = next;
    generation++;
    queue = [];
    current = null;
    inFlight = false;
    layout = [];
    for (let [key, t] of cache) {
      if (
        !local ||
        !(t.right < local.left || t.left > local.right || t.bottom < local.top || t.top > local.bottom)
      )
        drop(key);
    }
  }
  function capacity() {
    return (innerWidth <= 735 ? 64 : 128) * 1048576;
  }
  async function pump() {
    if (inFlight || !queue.length || !painter) return;
    let t = queue.shift(),
      version = generation;
    if (cache.has(t.key)) {
      pump();
      return;
    }
    inFlight = true;
    try {
      let a = await painter.draw(t.detail, t);
      if (!a || version !== generation || !layout.some((v) => v.key === t.key)) {
        a?.canvas.close?.();
        return;
      }
      t.canvas = a.canvas;
      t.bytes = t.pw * t.ph * 4;
      t.boxes = a.boxes;
      cache.set(t.key, t);
      bytes += t.bytes;
      while (bytes > capacity() && cache.size) drop(cache.keys().next().value);
      refresh();
    } catch (err) {
      notify('Detail rendering failed. Using the overview.');
      queue = [];
      painter?.stop();
      painter = null;
    } finally {
      if (version === generation) {
        inFlight = false;
        pump();
      }
    }
  }
  function plan() {
    if (!painter || !art) return;
    const { x, y, k } = transform(),
      d = devicePixelRatio,
      zoom = camera.k;
    let scale = k * d;
    if (scale <= 1 && zoom < 1.35) {
      current = null;
      layout = [];
      queue = [];
      detail = 1;
      refresh();
      return;
    }
    // Keep a full viewport resident even on unusually large or dense displays.
    const pixelBudget = capacity() / 4;
    const ratio = Math.min(
      1,
      Math.sqrt(pixelBudget / ((map.width + 1024 * d) * (map.height + 1024 * d))),
    );
    if (ratio < 1) scale *= ratio;
    const size = Math.round(512 * d * ratio),
      cx = ((map.width / 2 - x * d) * ratio) / size,
      cy = ((map.height / 2 - y * d) * ratio) / size;
    let bounds = [
      Math.floor((-x * d * ratio) / size),
      Math.ceil(((map.width - x * d) * ratio) / size),
      Math.floor((-y * d * ratio) / size),
      Math.ceil(((map.height - y * d) * ratio) / size),
    ];
    let level = Math.max(1, zoom),
      key = scale + '_' + level + '_' + size;
    let list = [];
    for (let j = Math.max(0, bounds[2] - 1); j <= bounds[3] && j * size < w.p.height * scale; j++)
      for (let i = Math.max(0, bounds[0] - 1); i <= bounds[1] && i * size < w.p.width * scale; i++) {
        let visible = i >= bounds[0] && i < bounds[1] && j >= bounds[2] && j < bounds[3];
        let name = key + '_' + i + '_' + j;
        list.push({
          key: name,
          visible,
          dist: Math.hypot(i + 0.5 - cx, j + 0.5 - cy),
          left: (i * size - pad) / scale,
          top: (j * size - pad) / scale,
          right: ((i + 1) * size + pad) / scale,
          bottom: ((j + 1) * size + pad) / scale,
          pw: size + 2 * pad,
          ph: size + 2 * pad,
          scale,
          detail: level,
        });
      }
    list.sort((a, b) => Number(b.visible) - Number(a.visible) || a.dist - b.dist);
    layout = list.slice(0, Math.floor(capacity() / (4 * (size + 2 * pad) ** 2)));
    for (let t of layout) if (cache.has(t.key)) touch(cache.get(t.key));
    queue = layout.filter((t) => !cache.has(t.key));
    pump();
  }
  function compose(c) {
    let { x, y, k } = transform(),
      d = devicePixelRatio;
    let signature = [k, camera.k, d, map.width, map.height].join('/');
    if (signature !== lastZoom) {
      lastZoom = signature;
      clearTimeout(settleTimer);
      queue = [];
      settleTimer = setTimeout(() => {
        plan();
        refresh();
      }, 105);
    } else if (
      !queue.length &&
      !inFlight &&
      layout.length &&
      layout[0].detail === Math.max(1, camera.k)
    ) {
      let pos = x + '/' + y;
      if (pos !== lastPos) {
        lastPos = pos;
        plan();
      }
    }
    const wanted = layout.filter((t) => t.visible);
    if (wanted.length && wanted.every((t) => cache.has(t.key))) {
      current = { tiles: wanted, boxes: cache.get(wanted[0].key).boxes };
      detail = wanted[0].detail;
    }
    art.boxes = current?.boxes || art.overviewBoxes;
    if (!current) return;
    c.save();
    c.beginPath();
    c.rect(0, 0, w.p.width, w.p.height);
    c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let t of current.tiles) {
      let a = cache.get(t.key);
      if (!a) continue;
      let ratio = (d * k) / t.scale,
        u = (x + t.left * k) * d,
        v = (y + t.top * k) * d;
      let l = Math.round(u + pad * ratio),
        top = Math.round(v + pad * ratio);
      c.save();
      c.beginPath();
      c.rect(
        l,
        top,
        Math.round(u + (t.pw - pad) * ratio) - l,
        Math.round(v + (t.ph - pad) * ratio) - top,
      );
      c.clip();
      c.drawImage(a.canvas, u, v, t.pw * ratio, t.ph * ratio);
      c.restore();
    }
    c.restore();
  }
  let lastPos = '';
  function move() {
    if (!painter) return;
    if (layout.length && layout[0].detail === Math.max(1, camera.k)) plan();
  }
  return {
    reset,
    compose,
    plan,
    move,
    get bytes() {
      return bytes;
    },
  };
})();
