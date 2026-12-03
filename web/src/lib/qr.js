// QR helpers: turn the public verification URL into a PNG data URL.
import QRCode from 'qrcode';
import { PUBLIC_BASE_URL } from './supabase';

export async function makeQrDataUrl(text, size = 320, dark = '#14233F') {
  try {
    return await QRCode.toDataURL(text || ' ', {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: size,
      color: { dark, light: '#FFFFFF' },
    });
  } catch {
    return null;
  }
}

/** The public URL a QR code must point at. */
export function verificationUrl(code) {
  const base = PUBLIC_BASE_URL || window.location.origin;
  return `${base.replace(/\/$/, '')}/verify/${encodeURIComponent(code || '')}`;
}
