// A real QR code (byte mode, error correction M), drawn with the QR part approved in the samples. A phone camera reads it (owner, 13 Dec 2026).

// Error correction words in each block, and the number of blocks, for versions 1 to 40 at level M.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

const rawModules = v => {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
};
const dataWords = v => Math.floor(rawModules(v) / 8) - ECC[v - 1] * BLOCKS[v - 1];
const times = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisorOf(degree) {
  const out = Array(degree - 1).fill(0).concat(1);
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) { out[j] = times(out[j], root); if (j + 1 < degree) out[j] ^= out[j + 1]; }
    root = times(root, 2);
  }
  return out;
}
const remainderOf = (data, divisor) => {
  const out = divisor.map(() => 0);
  for (const b of data) { const f = b ^ out.shift(); out.push(0); divisor.forEach((c, i) => { out[i] ^= times(c, f); }); }
  return out;
};

// The data words of every block, then their correction words, taken column by column.
function codewords(bytes) {
  let v = 1;
  while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataWords(v) * 8) v += 1;
  if (v > 40) return null;
  const bits = [], put = (value, len) => { for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  const room = dataWords(v) * 8;
  put(0, Math.min(4, room - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = Array.from({length: bits.length / 8}, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
  const count = BLOCKS[v - 1], ecc = ECC[v - 1], total = Math.floor(rawModules(v) / 8), short = count - total % count, shortLen = Math.floor(total / count);
  const divisor = divisorOf(ecc), blocks = [];
  for (let i = 0, k = 0; i < count; i++) {
    const part = data.slice(k, k + shortLen - ecc + (i < short ? 0 : 1)); k += part.length;
    const check = remainderOf(part, divisor);
    if (i < short) part.push(null);
    blocks.push(part.concat(check));
  }
  return {v, words: blocks[0].flatMap((_, i) => blocks.map(b => b[i]).filter(x => x !== null))};
}

function penalty(m) {
  const n = m.length;
  let p = 0, dark = 0;
  for (const rows of [m, m[0].map((_, x) => m.map(r => r[x]))]) {
    for (const r of rows) {
      for (let i = 1, run = 1; i <= n; i++) { if (i < n && r[i] === r[i - 1]) run += 1; else { if (run >= 5) p += run - 2; run = 1; } }
      const s = r.map(c => (c ? 1 : 0)).join('');
      for (const like of ['10111010000', '00001011101']) for (let i = s.indexOf(like); i >= 0; i = s.indexOf(like, i + 1)) p += 40;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dark += 1;
    if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
  }
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}
const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

// The squares of the code as rows of true (dark) and false, or null when the text is too long.
export function matrix(text) {
  const got = codewords(new TextEncoder().encode(String(text)));
  if (!got) return null;
  const {v, words} = got, n = v * 4 + 17;
  const m = Array.from({length: n}, () => Array(n).fill(false)), fixed = m.map(r => r.slice());
  const set = (x, y, on) => { m[y][x] = on; fixed[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
    if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
  }
  if (v > 1) {
    const num = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (num * 2 - 2)) * 2, at = [6];
    for (let p = n - 7; at.length < num; p -= step) at.splice(1, 0, p);
    at.forEach((y, i) => at.forEach((x, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === num - 1) || (i === num - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const format = mask => {
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((mask << 10) | rem) ^ 0x5412, bit = i => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (v << 12) | rem;
    for (let i = 0; i < 18; i++) { const on = ((bits >>> i) & 1) === 1, a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
  }
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - k : k;
      if (!fixed[y][x] && i < words.length * 8) { m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i += 1; }
    }
  }
  const flip = mask => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) m[y][x] = !m[y][x]; };
  let best = 0, low = Infinity;
  for (let mask = 0; mask < 8; mask++) { flip(mask); format(mask); const p = penalty(m); if (p < low) { low = p; best = mask; } flip(mask); }
  flip(best); format(best);
  return m;
}

export function qr(text, label = 'QR code') {
  const m = matrix(text);
  if (!m) return '';
  return `<div class="qr-code" role="img" aria-label="${label.replace(/[&<>"]/g, '')}" style="grid-template-columns:repeat(${m.length},1fr)">${m.map(r => r.map(on => `<i${on ? ' class="on"' : ''}></i>`).join('')).join('')}</div>`;
}
