// Small PDF writer: text, lines, boxes, circles and JPEG images on A4 pages, without any library.
// Units are millimetres from the top left corner. Fonts are the Helvetica every PDF reader has.

const MM = 72 / 25.4;
export const PAGE = { width: 210, height: 297 };

// Advance widths of Helvetica (characters 32 to 126), from the Adobe font metrics, in 1/1000 of the size.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556,
  556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334,
  260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611,
  556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389,
  280, 389, 584,
];
// Characters of Windows-1252 outside Latin-1, and the widths that are not the ones of the unaccented letter.
const CP1252 = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
const WIDTHS = { '…': 1000, '—': 1000, '‘': 222, '’': 222, '“': 333, '”': 333, '•': 350, '°': 400, º: 365, ª: 370 };

const baseLetter = char => char.normalize('NFD')[0];
function charWidth(char, bold) {
  if (WIDTHS[char]) return WIDTHS[char];
  const code = baseLetter(char).charCodeAt(0);
  return (bold ? BOLD : REGULAR)[code - 32] ?? 556;
}

/** Text as the single-byte encoding of the PDF fonts. What the font does not have becomes "?". */
function encode(text) {
  return [...text.normalize('NFC')]
    .map(char => {
      if (CP1252[char]) return String.fromCharCode(CP1252[char]);
      const code = char.codePointAt(0);
      if (code === 0x202f || code === 0x2009) return ' ';
      return (code >= 32 && code < 127) || (code >= 160 && code < 256) ? char : '?';
    })
    .join('');
}
const literal = text => `(${encode(text).replace(/[\\()]/g, '\\$&')})`;
const number = value => String(Math.round(value * 1000) / 1000);

/** Width in millimetres of a line of text. */
export function textWidth(text, size, bold = false) {
  const units = [...String(text).normalize('NFC')].reduce((sum, char) => sum + charWidth(char, bold), 0);
  return (units * size) / 1000 / MM;
}

/** Breaks the text in lines that fit the width. A word longer than the line is cut. */
export function wrapText(text, width, size, bold = false) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (let word of paragraph.split(' ')) {
      if (line && textWidth(`${line} ${word}`, size, bold) <= width) {
        line += ` ${word}`;
        continue;
      }
      if (line) lines.push(line);
      while (word.length > 1 && textWidth(word, size, bold) > width) {
        let cut = word.length - 1;
        while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > width) cut--;
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

/** Size in pixels of a JPEG, read from its header. Returns null when it is not a JPEG the PDF can carry. */
export function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame)
      return {
        height: bytes[at + 5] * 256 + bytes[at + 6],
        width: bytes[at + 7] * 256 + bytes[at + 8],
        channels: bytes[at + 9],
      };
    at += 2 + bytes[at + 2] * 256 + bytes[at + 3];
  }
  return null;
}

const toBinary = bytes => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return text;
};
const color = (hex, operator) => {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255].map(c => number(c / 255)).join(' ') + ` ${operator}`;
};

/** Numbered objects + cross-reference table: the envelope of every PDF. */
function serialize(pages, images, title, { width, height }) {
  const objects = [];
  const add = body => objects.push(body);
  const firstImage = 5;
  const firstPage = firstImage + images.length;
  const kids = pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ');
  add('<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) >>');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  images.forEach(({ data, size }) =>
    add(
      `<< /Type /XObject /Subtype /Image /Width ${size.width} /Height ${size.height} /ColorSpace ${size.channels === 1 ? '/DeviceGray' : '/DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n${data}\nendstream`
    )
  );
  const xobjects = images.map((_, i) => `/I${i} ${firstImage + i} 0 R`).join(' ');
  pages.forEach((commands, i) => {
    const stream = commands.join('\n');
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(width * MM)} ${number(height * MM)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xobjects} >> >> /Contents ${firstPage + i * 2 + 1} 0 R >>`
    );
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  add(`<< /Title ${literal(title)} >>`);
  let file = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const table = offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  const size = objects.length + 1;
  file += `xref\n0 ${size}\n0000000000 65535 f \n${table}trailer\n<< /Size ${size} /Root 1 0 R /Info ${size - 1} 0 R >>\nstartxref\n${file.length}\n%%EOF`;
  // A plain loop: Uint8Array.from with a function takes 30 times longer in a file full of photos.
  const bytes = new Uint8Array(file.length);
  for (let i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i);
  return bytes;
}

/** Creates a document. `page` allows other sizes and landscape ({ width: 297, height: 210 }). */
export function createPdf({ title = '', page = PAGE } = {}) {
  const pages = [[]];
  const images = [];
  let current = 0;
  const draw = command => pages[current].push(command);
  const x = value => number(value * MM);
  const y = value => number((page.height - value) * MM);
  const paint = ({ fill, stroke, lineWidth = 0.2 }, path) => {
    if (fill) draw(color(fill, 'rg'));
    if (stroke) draw(`${color(stroke, 'RG')} ${number(lineWidth * MM)} w`);
    draw(`${path} ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
  };
  return {
    page,
    get pageCount() {
      return pages.length;
    },
    addPage() {
      pages.push([]);
      current = pages.length - 1;
    },
    /** Goes back to a page already created (for footers with the total of pages). */
    goToPage(index) {
      current = index;
    },
    /** `top` is the baseline of the text. `align` is relative to `left`: left, center or right. */
    text(content, left, top, { size = 10, bold = false, align = 'left', fill = '#000000', rotate = 0 } = {}) {
      const text = String(content);
      const shift = { left: 0, center: 0.5, right: 1 }[align] * textWidth(text, size, bold);
      const angle = (rotate * Math.PI) / 180;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const at = `${number(cos)} ${number(sin)} ${number(-sin)} ${number(cos)} ${x(left - shift * cos)} ${y(top + shift * sin)}`;
      draw(`${color(fill, 'rg')} BT /${bold ? 'F2' : 'F1'} ${number(size)} Tf ${at} Tm ${literal(text)} Tj ET`);
    },
    line(x1, y1, x2, y2, { stroke = '#000000', width = 0.2, dash = 0 } = {}) {
      const pattern = dash ? `[${number(dash * MM)}] 0 d` : '[] 0 d';
      draw(
        `${color(stroke, 'RG')} ${number(width * MM)} w ${pattern} ${x(x1)} ${y(y1)} m ${x(x2)} ${y(y2)} l S [] 0 d`
      );
    },
    rect(left, top, width, height, style = { stroke: '#000000' }) {
      paint(style, `${x(left)} ${y(top + height)} ${number(width * MM)} ${number(height * MM)} re`);
    },
    circle(cx, cy, radius, style = { stroke: '#000000' }) {
      const k = radius * 0.5523;
      const point = (px, py) => `${x(cx + px)} ${y(cy + py)}`;
      const r = radius;
      const curves = [
        `${point(r, 0)} m`,
        `${point(r, k)} ${point(k, r)} ${point(0, r)} c`,
        `${point(-k, r)} ${point(-r, k)} ${point(-r, 0)} c`,
        `${point(-r, -k)} ${point(-k, -r)} ${point(0, -r)} c`,
        `${point(k, -r)} ${point(r, -k)} ${point(r, 0)} c`,
      ];
      paint(style, curves.join(' '));
    },
    /** Places a JPEG (bytes) inside the box, keeping its proportion and centered. Returns false when it is not a JPEG. */
    jpeg(bytes, left, top, width, height) {
      const size = jpegSize(bytes);
      if (!size) return false;
      const scale = Math.min(width / size.width, height / size.height);
      const [w, h] = [size.width * scale, size.height * scale];
      const [l, t] = [left + (width - w) / 2, top + (height - h) / 2];
      const data = toBinary(bytes);
      let index = images.findIndex(image => image.data === data);
      if (index < 0) index = images.push({ data, size }) - 1;
      draw(`q ${number(w * MM)} 0 0 ${number(h * MM)} ${x(l)} ${y(t + h)} cm /I${index} Do Q`);
      return true;
    },
    /** Draws the modules of src/core/qr.js. */
    qr(modules, left, top, size) {
      const unit = size / modules.length;
      const path = [];
      modules.forEach((row, r) =>
        row.forEach((dark, c) => {
          if (dark)
            path.push(`${x(left + c * unit)} ${y(top + (r + 1) * unit)} ${number(unit * MM)} ${number(unit * MM)} re`);
        })
      );
      draw(`${color('#000000', 'rg')} ${path.join(' ')} f`);
    },
    bytes: () => serialize(pages, images, title, page),
  };
}
