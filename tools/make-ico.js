// Monta um .ico a partir de PNGs (cada imagem entra no formato PNG, aceito pelo Windows Vista em diante).
// Uso: node tools/make-ico.js saida.ico icon-16.png icon-32.png ...
const fs = require('fs');
const [out, ...files] = process.argv.slice(2);
const imgs = files.map((f) => {
  const b = fs.readFileSync(f);
  return { b, w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
});
const head = Buffer.alloc(6 + 16 * imgs.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
let off = head.length;
imgs.forEach((im, i) => {
  const p = 6 + 16 * i;
  head.writeUInt8(im.w >= 256 ? 0 : im.w, p); head.writeUInt8(im.h >= 256 ? 0 : im.h, p + 1);
  head.writeUInt8(0, p + 2); head.writeUInt8(0, p + 3);
  head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6);
  head.writeUInt32LE(im.b.length, p + 8); head.writeUInt32LE(off, p + 12);
  off += im.b.length;
});
fs.writeFileSync(out, Buffer.concat([head, ...imgs.map((x) => x.b)]));
console.log(out, imgs.length, 'imagens', fs.statSync(out).size, 'bytes');
