// Stream horizontal strips through a PNG encoder. Peak scratch space depends
// on strip height, not the height of the exported world.
async function exportPNG(multiplier, progress = () => {}) {
  const world = w,
    width = world.p.width * multiplier,
    height = world.p.height * multiplier;
  if (multiplier === 1) {
    const c = surface(width, height);
    c.getContext('2d').drawImage(art.canvas, 0, 0);
    return new Promise((resolve, reject) =>
      c.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG encoding failed')))),
    );
  }
  if (
    typeof CompressionStream === 'undefined' ||
    width * height > (innerWidth <= 735 ? 50000000 : 125000000)
  )
    throw Error('This export exceeds the browser limit. Choose a lower resolution.');
  let chunkHeight = Math.min(512, Math.floor(2300000 / width)),
    canvas = surface(width, chunkHeight),
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('Canvas unavailable. Choose a smaller export.');
  let chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
  function uint(n) {
    let a = new Uint8Array(4);
    new DataView(a.buffer).setUint32(0, n);
    return a;
  }
  const crc = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
    return i;
  });
  function chunk(type, data) {
    const tag = new TextEncoder().encode(type);
    let sum = -1;
    for (let arr of [tag, data])
      for (let i = 0; i < arr.length; i++) sum = crc[(sum ^ arr[i]) & 255] ^ (sum >>> 8);
    chunks.push(uint(data.length), tag, data, uint(~sum));
  }
  chunk('IHDR', new Uint8Array([...uint(width), ...uint(height), 8, 2, 0, 0, 0]));
  const zip = new CompressionStream('deflate'),
    writer = zip.writable.getWriter();
  const finished = zip.readable.pipeTo(new WritableStream({ write: (data) => chunk('IDAT', data) }));
  let painter = createPainter(world, style, layers);
  try {
    for (let y = 0; y < height; y += chunkHeight) {
      let rows = Math.min(chunkHeight, height - y);
      for (let x = 0; x < width; x += 1536) {
        let cols = Math.min(1536, width - x);
        let tile = await painter.draw(multiplier, {
          scale: multiplier,
          left: (x - 8) / multiplier,
          top: (y - 8) / multiplier,
          pw: cols + 16,
          ph: rows + 16,
        });
        ctx.drawImage(tile.canvas, 8, 8, cols, rows, x, 0, cols, rows);
        tile.canvas.close?.();
      }
      let pixels = ctx.getImageData(0, 0, width, rows).data,
        raw = new Uint8Array(rows * (3 * width + 1));
      let dst = 0,
        src = 0;
      for (let j = 0; j < rows; j++) {
        raw[dst++] = 1;
        for (let i = 0; i < width; i++) {
          for (let k = 0; k < 3; k++) raw[dst++] = pixels[src + k] - (i ? pixels[src + k - 4] : 0);
          src += 4;
        }
      }
      await writer.write(raw);
      progress(Math.round((100 * (y + rows)) / height));
    }
    await writer.close();
    await finished;
    chunk('IEND', new Uint8Array());
    return new Blob(chunks, { type: 'image/png' });
  } catch (e) {
    await writer.abort(e).catch(() => {});
    await finished.catch(() => {});
    throw e;
  } finally {
    painter.stop();
  }
}
