const engine = require('./engine.js')(),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto');
function hash(w) {
  const { p, ...data } = w;
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify(data, (k, v) =>
        ArrayBuffer.isView(v) ? Buffer.from(v.buffer).toString('base64') : v,
      ),
    )
    .digest('hex');
}
assert.equal(
  hash(engine.generate(engine.defaults)),
  '6560b2adb42e7e3d4adbd38e0f93cb89793d930a0387c7c9b37375fa47732d69',
);
const all = new Set();
for (let noiseType of ['value', 'perlin', 'simplex', 'openSimplex2', 'worley', 'cubic']) {
  for (let fractalType of ['classic', 'none', 'fbm', 'ridged', 'billow', 'pingPong', 'hybrid', 'warp']) {
    let p = { ...engine.defaults, width: 800, height: 560, noiseType, fractalType };
    let w = engine.generate(p),
      h = hash(w);
    assert.equal(hash(engine.generate(p)), h);
    assert(w.z.every((v, i) => Number.isFinite(v) && (!v || w.z[w.down[i]] < v)));
    assert(Math.abs(w.z.filter(Boolean).length / w.z.length - 0.47) < 0.04);
    all.add(h);
  }
  console.log(noiseType, all.size);
}
assert.equal(all.size, 48);
let base = { ...engine.defaults, width: 800, height: 560, fractalType: 'warp' };
for (let [k, v] of Object.entries({
  noiseScale: 2,
  octaves: 3,
  lacunarity: 2.4,
  persistence: 0.7,
  warpStrength: 90,
})) {
  assert.notDeepEqual(engine.generate(base, true), engine.generate({ ...base, [k]: v }, true));
}
console.log('Terrain checks passed');
