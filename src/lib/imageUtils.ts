/**
 * Compresses an uploaded image file to a compact JPEG data URL suitable for
 * Firestore storage (strictly under maxChars, crisp for avatars and ID cards).
 */
export async function compressImageToDataUrl(
  file: File,
  options?: { maxWidth?: number; maxHeight?: number; maxChars?: number },
): Promise<string> {
  const maxWidth = options?.maxWidth ?? 220;
  const maxHeight = options?.maxHeight ?? 260;
  const maxChars = options?.maxChars ?? 65000;

  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 8 MB sebelum kompresi).');
  }

  const bitmapUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak didukung oleh browser.'));
    el.src = bitmapUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  const ratio = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  // White background for transparent PNGs
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }

  if (result.length > maxChars) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.round(width * 0.7);
    smallCanvas.height = Math.round(height * 0.7);
    const sCtx = smallCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
      result = smallCanvas.toDataURL('image/jpeg', 0.55);
    }
  }

  if (result.length > 78000) {
    throw new Error('Gambar masih terlalu besar setelah dikompres. Gunakan foto lebih sederhana.');
  }

  return result;
}

/**
 * Extracts NIS from a photo filename like "12345.jpg" or "0012345.PNG".
 */
export function extractNisFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  const numericOnly = base.match(/^\d+$/) ? base : base.replace(/\s+/g, '');
  return numericOnly;
}

/**
 * Computes lowercase SHA-256 hex digest using Web Crypto API.
 */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Formats an Indonesian phone number to wa.me international format (62...).
 */
export function formatWhatsAppLink(rawPhone?: string, text?: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  const intl = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : `62${digits}`;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${intl}${query}`;
}

export function isValidIndonesianPhone(raw: string): boolean {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return true;
  return /^(\+62|62|0)[2-9]\d{7,12}$/.test(cleaned);
}
