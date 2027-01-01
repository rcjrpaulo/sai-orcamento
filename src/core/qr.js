// QR Code generator (ISO/IEC 18004), byte mode, error correction level M, versions 1 to 20 (up to 666 bytes).
// Only what the Pix code and short links need. Tests read the result back with an independent decoder.

// Per version at level M: [error correction codewords per block, blocks].
const BLOCKS = [
  [10, 1],
  [16, 1],
  [26, 1],
  [18, 2],
  [24, 2],
  [16, 4],
  [18, 4],
  [22, 4],
  [22, 5],
  [26, 5],
  [30, 5],
  [22, 8],
  [22, 9],
  [24, 9],
  [24, 10],
  [28, 10],
  [28, 11],
  [26, 13],
  [26, 14],
  [26, 16],
];

const EXP = [];
const LOG = [];
for (let i = 0, value = 1; i < 255; i++) {
  EXP[i] = value;
  LOG[value] = i;
  value = value & 0x80 ? (value << 1) ^ 0x11d : value << 1;
}
const multiply = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** Modules available for data and correction, after the fixed patterns. */
function rawModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}
const totalCodewords = version => Math.floor(rawModules(version) / 8);
const dataCodewords = version => totalCodewords(version) - BLOCKS[version - 1][0] * BLOCKS[version - 1][1];

function generator(degree) {
  const result = Array(degree - 1).fill(0);
  result.push(1);
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = multiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = multiply(root, 2);
  }
  return result;
}

function remainder(data, divisor) {
  const result = divisor.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);
    divisor.forEach((coefficient, i) => (result[i] ^= multiply(coefficient, factor)));
  }
  return result;
}

function encodeData(bytes, version) {
  const capacity = dataCodewords(version) * 8;
  const bits = [];
  const push = (value, size) => {
    for (let i = size - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach(byte => push(byte, 8));
  push(0, Math.min(4, capacity - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  return words;
}

/** Splits in blocks, adds the correction to each one and interleaves everything. */
function addCorrection(data, version) {
  const [correctionSize, count] = BLOCKS[version - 1];
  const total = totalCodewords(version);
  const shortBlocks = count - (total % count);
  const shortSize = Math.floor(total / count) - correctionSize;
  const divisor = generator(correctionSize);
  const blocks = [];
  for (let i = 0, start = 0; i < count; i++) {
    const size = shortSize + (i < shortBlocks ? 0 : 1);
    const part = data.slice(start, start + size);
    start += size;
    blocks.push({ part, correction: remainder(part, divisor) });
  }
  const result = [];
  for (let i = 0; i <= shortSize; i++) blocks.forEach(b => i < b.part.length && result.push(b.part[i]));
  for (let i = 0; i < correctionSize; i++) blocks.forEach(b => result.push(b.correction[i]));
  return result;
}

function alignmentPositions(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const result = [6];
  for (let position = version * 4 + 10; result.length < count; position -= step) result.splice(1, 0, position);
  return result;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Grid under construction: `dark` is the color, `fixed` marks what the mask may not touch. */
function createGrid(version) {
  const size = version * 4 + 17;
  const make = () => Array.from({ length: size }, () => Array(size).fill(false));
  const grid = { size, dark: make(), fixed: make() };
  grid.set = (x, y, isDark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid.dark[y][x] = Boolean(isDark);
    grid.fixed[y][x] = true;
  };
  return grid;
}

function drawPatterns(grid, version) {
  const { size, set } = grid;
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const square = (cx, cy, radius, isDark) => {
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++) set(cx + dx, cy + dy, isDark(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (const [x, y] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ])
    square(x, y, 4, ring => ring !== 2 && ring !== 4);
  const positions = alignmentPositions(version);
  const last = positions.length - 1;
  positions.forEach((x, i) =>
    positions.forEach((y, j) => {
      const onFinder = (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
      if (!onFinder) square(x, y, 2, ring => ring !== 1);
    })
  );
  if (version >= 7) drawVersion(grid, version);
}

function drawVersion({ size, set }, version) {
  let rest = version;
  for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
  const bits = (version << 12) | rest;
  for (let i = 0; i < 18; i++) {
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    set(a, b, (bits >>> i) & 1);
    set(b, a, (bits >>> i) & 1);
  }
}

function drawFormat({ size, set }, mask) {
  const data = mask; // level M is 00
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  const bits = ((data << 10) | rest) ^ 0x5412;
  const bit = i => (bits >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true);
}

function drawCodewords({ size, dark, fixed }, words) {
  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const upward = ((right + 1) & 2) === 0;
      const y = upward ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (fixed[y][x]) continue;
        dark[y][x] = index < words.length * 8 && ((words[index >>> 3] >>> (7 - (index & 7))) & 1) === 1;
        index++;
      }
    }
  }
}

function linePenalty(line) {
  let score = 0;
  let run = 1;
  for (let i = 1; i <= line.length; i++) {
    if (line[i] === line[i - 1]) run++;
    else {
      if (run >= 5) score += run - 2;
      run = 1;
    }
  }
  const text = line.map(Number).join('');
  for (const pattern of ['10111010000', '00001011101'])
    for (let at = text.indexOf(pattern); at >= 0; at = text.indexOf(pattern, at + 1)) score += 40;
  return score;
}

/** How hard the drawing is to read (lower is better), by the rules of the standard. */
function penalty({ size, dark }) {
  let score = 0;
  let darkCount = 0;
  for (let i = 0; i < size; i++) {
    score += linePenalty(dark[i]) + linePenalty(dark.map(row => row[i]));
    darkCount += dark[i].filter(Boolean).length;
  }
  for (let y = 0; y < size - 1; y++)
    for (let x = 0; x < size - 1; x++) {
      const color = dark[y][x];
      if (color === dark[y][x + 1] && color === dark[y + 1][x] && color === dark[y + 1][x + 1]) score += 3;
    }
  return score + Math.floor(Math.abs((darkCount * 20) / (size * size) - 10)) * 10;
}

function applyMask({ size, dark, fixed }, mask) {
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) dark[y][x] = !dark[y][x];
}

/** Returns the modules as rows of booleans (true = dark), without the quiet zone. */
export function qrModules(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const version = BLOCKS.findIndex((_, i) => bytes.length + (i + 1 < 10 ? 2 : 3) <= dataCodewords(i + 1)) + 1;
  if (!version) throw new RangeError('Text too long for the QR Code');
  const grid = createGrid(version);
  drawPatterns(grid, version);
  drawFormat(grid, 0); // reserves the area
  drawCodewords(grid, addCorrection(encodeData(bytes, version), version));
  let best = { score: Infinity, mask: 0 };
  for (let mask = 0; mask < 8; mask++) {
    applyMask(grid, mask);
    drawFormat(grid, mask);
    const score = penalty(grid);
    if (score < best.score) best = { score, mask };
    applyMask(grid, mask);
  }
  applyMask(grid, best.mask);
  drawFormat(grid, best.mask);
  return grid.dark;
}
