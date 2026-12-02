export interface ParsedPhoneLead {
  fullName: string;
  phone: string;
  normalizedPhone: string;
  carrier: string;
}

const CARRIER_PREFIXES: Array<{ carrier: string; prefixes: string[] }> = [
  {
    carrier: 'Viettel',
    prefixes: ['086', '096', '097', '098', '032', '033', '034', '035', '036', '037', '038', '039'],
  },
  {
    carrier: 'Vinaphone',
    prefixes: ['088', '091', '094', '081', '082', '083', '084', '085'],
  },
  {
    carrier: 'Mobifone',
    prefixes: ['089', '090', '093', '070', '076', '077', '078', '079'],
  },
  {
    carrier: 'Vietnamobile',
    prefixes: ['092', '056', '058'],
  },
  {
    carrier: 'Gmobile / iTel',
    prefixes: ['099', '059', '087'],
  },
];

export function normalizeVietnamPhone(raw: string): { display: string; e164: string; local: string } {
  const digits = raw.replace(/[^\d+]/g, '');
  let cleaned = digits.replace(/^\+/, '');
  if (cleaned.startsWith('84') && cleaned.length >= 11) {
    cleaned = '0' + cleaned.slice(2);
  }
  const local = cleaned.slice(0, 15);
  const e164 = local.startsWith('0') ? '84' + local.slice(1) : local;
  const display =
    local.length === 10
      ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`
      : local;
  return { display, e164, local };
}

export function detectCarrier(localPhone: string): string {
  const prefix = localPhone.slice(0, 3);
  for (const group of CARRIER_PREFIXES) {
    if (group.prefixes.includes(prefix)) {
      return group.carrier;
    }
  }
  return localPhone.startsWith('0') ? 'Vietnam Telecom' : 'International';
}

export function parseBulkPhoneText(input: string): ParsedPhoneLead[] {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedPhoneLead[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const phoneMatch = line.match(/(?:\+?84|0)[\d\s.\-]{8,14}/);
    if (!phoneMatch) continue;
    const rawPhone = phoneMatch[0].trim();
    const { display, local } = normalizeVietnamPhone(rawPhone);
    if (local.length < 9 || seen.has(local)) continue;
    seen.add(local);

    const namePart = line
      .replace(phoneMatch[0], '')
      .replace(/[-|,;:\t]+/g, ' ')
      .trim();

    results.push({
      fullName: (namePart || `Khách hàng ${local.slice(-4)}`).slice(0, 120),
      phone: display.slice(0, 32),
      normalizedPhone: local.slice(0, 24),
      carrier: detectCarrier(local),
    });
  }

  return results;
}

export function getSocialLookupUrls(normalizedPhone: string, fullName?: string) {
  const { local, e164 } = normalizeVietnamPhone(normalizedPhone);
  const query = encodeURIComponent(local);
  const igQuery = encodeURIComponent((fullName || local).replace(/\s+/g, ''));
  return {
    zalo: `https://zalo.me/${local}`,
    facebook: `https://www.facebook.com/search/top/?q=${query}`,
    instagram: `https://www.instagram.com/explore/search/keyword/?q=${igQuery}`,
    whatsapp: `https://wa.me/${e164}`,
  };
}
