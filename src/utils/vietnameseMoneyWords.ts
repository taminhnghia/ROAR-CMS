const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readTriple(num: number, full: boolean): string {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const ones = num % 10;
  const parts: string[] = [];

  if (hundreds > 0 || full) {
    parts.push(`${DIGITS[hundreds]} trăm`);
  }

  if (tens > 1) {
    parts.push(`${DIGITS[tens]} mươi`);
    if (ones === 1) parts.push('mốt');
    else if (ones === 4) parts.push('tư');
    else if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(DIGITS[ones]);
  } else if (tens === 1) {
    parts.push('mười');
    if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(DIGITS[ones]);
  } else if (ones > 0) {
    if (hundreds > 0 || full) parts.push('linh');
    parts.push(DIGITS[ones]);
  }

  return parts.join(' ').trim();
}

/**
 * Convert a VND integer amount into standard Vietnamese accounting words.
 * Example: 12550000 -> "Mười hai triệu năm trăm năm mươi nghìn đồng chẵn"
 */
export function numberToVietnameseMoneyWords(rawAmount: number): string {
  const n = Math.round(Number(rawAmount) || 0);
  if (n === 0) return 'Không đồng';
  const negative = n < 0;
  let value = Math.abs(n);

  const groups: number[] = [];
  while (value > 0) {
    groups.push(value % 1000);
    value = Math.floor(value / 1000);
  }

  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const isMostSignificant = i === groups.length - 1;
    const text = readTriple(g, !isMostSignificant);
    if (text) {
      words.push(SCALES[i] ? `${text} ${SCALES[i]}` : text);
    }
  }

  const joined = `${negative ? 'âm ' : ''}${words.join(' ').replace(/\s+/g, ' ').trim()} đồng${
    Math.abs(n) % 1000 === 0 ? ' chẵn' : ''
  }`;
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

/**
 * Generate deterministic Code-39/128-inspired SVG bar rectangles for shelf/product barcode labels.
 */
export function generateBarcodeBars(code: string): Array<{ x: number; w: number }> {
  const clean = (code || 'KOVACRM').toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 6;

  // Start guard
  bars.push({ x: cursor, w: 2 });
  cursor += 3;
  bars.push({ x: cursor, w: 1 });
  cursor += 3;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    for (let bit = 0; bit < 6; bit++) {
      const wide = ((ch >> bit) & 1) === 1;
      const w = wide ? 2.5 : 1.1;
      if (bit % 2 === 0) {
        bars.push({ x: cursor, w });
      }
      cursor += w + 1.1;
    }
    cursor += 1.2;
  }

  // End guard
  bars.push({ x: cursor, w: 1 });
  cursor += 2.5;
  bars.push({ x: cursor, w: 2 });

  return bars;
}
