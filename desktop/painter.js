'use strict';
// Padanan MediaBridge.kt memakai Canvas.
const load = (bytes) => createImageBitmap(new Blob([bytes]));
const square = () => {
  const canvas = new OffscreenCanvas(512, 512);
  return [canvas, canvas.getContext('2d')];
};
const png = async (canvas) => new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
async function webp(canvas) {
  let blob;
  for (let q = 0.9; q >= 0.3; q -= 0.1) {
    blob = await canvas.convertToBlob({ type: 'image/webp', quality: q });
    if (blob.size <= 100000) break;
  }
  return new Uint8Array(await blob.arrayBuffer());
}

function wrap(ctx, text) {
  const lines = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > 460) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}
function drawBrat(text, sizing = text) {
  const [canvas, ctx] = square();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 512, 512);
  let size = 160;
  let lines;
  do {
    ctx.font = `${size}px "Arial Narrow", Arial, sans-serif`;
    lines = wrap(ctx, sizing);
    size -= 4;
  } while (size > 20 && (lines.length * size * 1.1 > 460 || lines.some((l) => ctx.measureText(l).width > 460)));
  ctx.fillStyle = '#000';
  ctx.filter = 'blur(1px)';
  ctx.textBaseline = 'top';
  const height = Math.min(lines.length * size * 1.1, 460);
  wrap(ctx, text).forEach((l, i) => ctx.fillText(l, 26, (512 - height) / 2 + i * size * 1.1));
  return canvas;
}
const brat = (text) => webp(drawBrat(text));
/** [panjang u32 LE][webp]... */
async function pack(canvases) {
  const parts = [];
  for (const canvas of canvases) {
    const data = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.45 })).arrayBuffer());
    const head = new Uint8Array(4);
    new DataView(head.buffer).setUint32(0, data.length, true);
    parts.push(head, data);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
function qbrat(text) {
  const words = text.split(/\s+/);
  return pack(words.map((_, i) => drawBrat(words.slice(0, i + 1).join(' '), words.join(' '))));
}
async function videoFrames(input) {
  const video = document.createElement('video');
  const url = URL.createObjectURL(new Blob([input], { type: 'video/mp4' }));
  const wait = (event) => new Promise((resolve, reject) => {
    video.addEventListener(event, resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('Video tidak bisa dibaca')), { once: true });
  });
  try {
    video.muted = true;
    video.preload = 'auto';
    const ready = wait('loadeddata');
    video.src = url;
    await ready;
    const count = Math.max(1, Math.min(24, Math.floor(Math.min(video.duration, 6) * 4)));
    const frames = [];
    for (let i = 0; i < count; i++) {
      const seeked = wait('seeked');
      video.currentTime = i * 0.25 + 0.01;
      await seeked;
      const [canvas, ctx] = square();
      const scale = Math.min(512 / video.videoWidth, 512 / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.drawImage(video, (512 - w) / 2, (512 - h) / 2, w, h);
      frames.push(canvas);
    }
    return await pack(frames);
  } finally {
    URL.revokeObjectURL(url);
  }
}
function die(value) {
  const [canvas, ctx] = square();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(56, 56, 400, 400, 72);
  ctx.fill();
  ctx.fillStyle = '#14161e';
  for (const c of ['4', '26', '246', '0268', '02468', '023568'][value - 1]) {
    ctx.beginPath();
    ctx.arc(146 + 110 * (c % 3), 146 + 110 * Math.floor(c / 3), 40, 0, 7);
    ctx.fill();
  }
  return webp(canvas);
}
async function fit(input) {
  const image = await load(input);
  const [canvas, ctx] = square();
  const scale = Math.min(512 / image.width, 512 / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.drawImage(image, (512 - w) / 2, (512 - h) / 2, w, h);
  return webp(canvas);
}
async function toimg(input) {
  const image = await load(input);
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return png(canvas);
}
function streak(count) {
  const [canvas, ctx] = square();
  ctx.fillStyle = '#181220';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '170px "Segoe UI Emoji", sans-serif';
  ctx.fillText('🔥', 256, 210);
  ctx.font = 'bold 150px sans-serif';
  ctx.fillText(String(count), 256, 370);
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('HARI STREAK', 256, 440);
  return png(canvas);
}

window.painter.onPaint(async (job) => {
  try {
    const ops = { brat: () => brat(job.text), sticker: () => fit(job.input),
      toimg: () => toimg(job.input), streak: () => streak(job.count),
      qbrat: () => qbrat(job.text), video: () => videoFrames(job.input), dadu: () => die(job.count) };
    window.painter.done({ id: job.id, ok: true, data: await ops[job.op]() });
  } catch (e) {
    window.painter.done({ id: job.id, ok: false, error: e.message });
  }
});
