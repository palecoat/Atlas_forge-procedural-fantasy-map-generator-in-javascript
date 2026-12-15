const noiseNames = {
  value: 'Value',
  perlin: 'Perlin',
  simplex: 'Simplex',
  openSimplex2: 'OpenSimplex2',
  worley: 'Worley / Cellular',
  cubic: 'Cubic',
};
const fractalNames = {
  classic: 'Classic',
  none: 'None',
  fbm: 'Fractal Brownian motion',
  ridged: 'Ridged multifractal',
  billow: 'Billow',
  pingPong: 'Ping-pong',
  hybrid: 'Hybrid multifractal',
  warp: 'Domain warped',
};
const landscapePresets = [
  ['Original Atlas', 'value', 'classic'],
  ['Natural Continents', 'simplex', 'fbm'],
  ['Mountain Kingdoms', 'openSimplex2', 'ridged'],
  ['Shattered Isles', 'worley', 'warp'],
  ['Rolling Highlands', 'perlin', 'billow'],
  ['Ancient Plateaus', 'cubic', 'hybrid'],
  ['Serpentine Realms', 'simplex', 'warp'],
  ['Fractured Worlds', 'worley', 'pingPong'],
].map(([title, noiseType, fractalType]) => ({
  title,
  p: { ...engine.defaults, noiseType, fractalType },
}));
function mountSynthesis() {
  function dropdown(id, label, values) {
    return (
      '<label>' +
      label +
      '<select id="' +
      id +
      '">' +
      Object.entries(values)
        .map(([v, n]) => '<option value="' + v + '">' + n + '</option>')
        .join('') +
      '</select></label>'
    );
  }
  const fields = [
    ['noiseScale', 'Feature scale', -2, 2, 0.01, 'Larger values make broader geographic features.'],
    ['octaves', 'Octaves', 1, 8, 1, 'Number of noise layers.'],
    ['persistence', 'Persistence', 0.1, 0.9, 0.01, 'How much each finer layer contributes.'],
    ['lacunarity', 'Lacunarity', 1.2, 3.5, 0.05, 'Frequency multiplier between layers.'],
    ['warpStrength', 'Warp strength', 0, 100, 1, 'How far the terrain bends.'],
  ];
  $('settings').firstElementChild.insertAdjacentHTML(
    'afterend',
    '<details id="synthesis"><summary>' +
      icon('layers') +
      'Terrain synthesis' +
      icon('down') +
      '</summary><div class="group">' +
      dropdown('noiseType', 'Noise type', noiseNames) +
      dropdown('fractalType', 'Fractal type', fractalNames) +
      '<div><canvas id="sample" width="240" height="130" aria-label="Elevation preview"></canvas><small id="sampleInfo">Elevation preview</small></div><details id="advanced"><summary>Advanced settings' +
      icon('down') +
      '</summary>' +
      fields
        .map(
          ([id, label, min, max, step, hint]) =>
            '<label title="' +
            hint +
            '">' +
            label +
            '<output id="v' +
            id +
            '"></output><input type="range" id="' +
            id +
            '" min="' +
            min +
            '" max="' +
            max +
            '" step="' +
            step +
            '"></label>',
        )
        .join('') +
      '</details>' +
      button('resetNoise', 'Reset noise settings') +
      '</div></details>',
  );
  $('resetNoise').onclick = () => setParams({ ...params(), ...engine.synthesis });
  $('synthesis').ontoggle = updateSynthesis;
}
let previewTimer,
  previewRevision = 0;
function updateSynthesis() {
  let mode = $('fractalType').value,
    fixed = mode === 'classic' || mode === 'none';
  $('warpStrength').parentElement.hidden = mode !== 'warp';
  for (let k of ['octaves', 'persistence', 'lacunarity']) {
    let disabled = fixed || (k !== 'octaves' && +$('octaves').value === 1);
    $(k).disabled = disabled;
    if (disabled) $('v' + k).textContent = fixed ? 'Fixed by mode' : 'One octave';
  }
  clearTimeout(previewTimer);
  const rev = ++previewRevision;
  if (!$('synthesis').open) return;
  $('sampleInfo').textContent = 'Sampling terrain…';
  previewTimer = setTimeout(async () => {
    let p = params(),
      a = $('sample'),
      c = a.getContext('2d');
    let z = await task((p) => engine.generate(p, true), [{ ...p, width: 960, height: 520 }]);
    if (rev !== previewRevision) return;
    let im = c.createImageData(240, 130);
    for (let i = 0; i < z.length; i++) {
      let h = Math.min(255, 75 + Math.sqrt(z[i]) * 167);
      im.data.set(z[i] ? [h, h, h, 255] : [35, 65, 84, 255], i * 4);
    }
    c.putImageData(im, 0, 0);
    $('sampleInfo').textContent = 'Elevation preview · lighter land is higher';
  }, 120);
}
