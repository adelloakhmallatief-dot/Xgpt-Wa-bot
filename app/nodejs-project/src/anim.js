'use strict';
// Merangkai beberapa WebP diam menjadi satu stiker WebP bergerak.

/** Android/Windows mengirim frame sebagai [panjang u32 LE][webp]... */
function splitFrames(buffer) {
  const frames = [];
  for (let i = 0; i + 4 <= buffer.length;) {
    const size = buffer.readUInt32LE(i);
    frames.push(buffer.subarray(i + 4, i + 4 + size));
    i += 4 + size;
  }
  return frames;
}
const u24 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
function chunk(tag, data) {
  const head = Buffer.alloc(8);
  head.write(tag, 0, 'ascii');
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, Buffer.alloc(data.length & 1)]);
}
/** Ambil hanya chunk gambar (ALPH, VP8, VP8L) dari WebP diam. */
function imageChunks(webp) {
  const out = [];
  for (let i = 12; i + 8 <= webp.length;) {
    const tag = webp.toString('ascii', i, i + 4);
    const size = webp.readUInt32LE(i + 4);
    if (['ALPH', 'VP8 ', 'VP8L'].includes(tag)) out.push(chunk(tag, webp.subarray(i + 8, i + 8 + size)));
    i += 8 + size + (size & 1);
  }
  if (!out.length) throw new Error('Frame tidak valid');
  return Buffer.concat(out);
}
function animate(frames, durations) {
  const parts = [
    chunk('VP8X', Buffer.concat([Buffer.from([0x12, 0, 0, 0]), u24(511), u24(511)])),
    chunk('ANIM', Buffer.alloc(6)), // latar transparan, ulang terus
    ...frames.map((f, i) => chunk('ANMF', Buffer.concat(
      [u24(0), u24(0), u24(511), u24(511), u24(durations[i]), Buffer.from([0x02]), imageChunks(f)]))),
  ];
  return chunk('RIFF', Buffer.concat([Buffer.from('WEBP'), ...parts]));
}
/** Buang sebagian frame bila stiker terlalu besar. */
function sticker(frames, durations, limit = 950000) {
  if (!frames.length) throw new Error('Tidak ada frame');
  let result = animate(frames, durations);
  while (result.length > limit && frames.length > 3) {
    durations = durations.filter((_, i) => i % 2 === 0).map((d) => d * 2);
    frames = frames.filter((_, i) => i % 2 === 0);
    result = animate(frames, durations);
  }
  return result;
}
module.exports = { splitFrames, animate, sticker };
