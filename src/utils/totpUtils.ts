import { TOTP, Secret } from 'otpauth';
import QRCode from 'qrcode';

export function generateTotpSecret(): string {
  const secret = new Secret({ size: 20 });
  return secret.base32;
}

export function buildTotpInstance(secretBase32: string, accountLabel: string): TOTP {
  return new TOTP({
    issuer: 'KovaCRM',
    label: accountLabel || 'user@kovacrm',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
}

export async function generateTotpQrDataUrl(secretBase32: string, accountLabel: string): Promise<string> {
  const totp = buildTotpInstance(secretBase32, accountLabel);
  const uri = totp.toString();
  return QRCode.toDataURL(uri, {
    width: 220,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export function verifyTotpCode(secretBase32: string, accountLabel: string, token: string): boolean {
  const cleaned = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  try {
    const totp = buildTotpInstance(secretBase32, accountLabel);
    const delta = totp.validate({ token: cleaned, window: 1 });
    return delta !== null;
  } catch {
    return false;
  }
}

export function getCurrentTotpCodeForPreview(secretBase32: string, accountLabel: string): string {
  const totp = buildTotpInstance(secretBase32, accountLabel);
  return totp.generate();
}
