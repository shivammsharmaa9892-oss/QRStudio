import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';

export const QR_SIZES = [200, 300, 500, 800, 1000] as const;
export const MAX_CONTENT_LENGTH = 2000;

export type QrFormat = 'png' | 'svg';
export type QrErrorCorrection = 'H' | 'Q' | 'M' | 'L';
export type QrCenterBadge = 'none' | 'lock' | 'logo';

export interface QrAppearance {
  fgColor: string;
  bgColor: string;
  centerBadge: QrCenterBadge;
  logoDataUrl: string | null;
}

export const DEFAULT_QR_APPEARANCE: QrAppearance = {
  fgColor: '#000000',
  bgColor: '#ffffff',
  centerBadge: 'none',
  logoDataUrl: null,
};

export interface QrMatrix {
  count: number;
  total: number;
  cells: Array<[number, number]>;
  errorCorrection: QrErrorCorrection;
}

export interface QrRenderResult {
  dataUrl: string;
  errorCorrection: QrErrorCorrection;
}

export interface ScannabilityReport {
  contrastRatio: number;
  isInverted: boolean;
  isReadable: boolean;
  warning: string | null;
}

// Configure UTF-8 byte encoding so Unicode text and emojis encode cleanly.
if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
}

function parseHexColor(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance(hex: string): number {
  const rgb = parseHexColor(hex);
  if (!rgb) return 0;
  const channels = rgb.map((value) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function checkQrScannability(fgHex: string, bgHex: string): ScannabilityReport {
  const fgLum = relativeLuminance(fgHex);
  const bgLum = relativeLuminance(bgHex);
  const contrastRatio = getContrastRatio(fgHex, bgHex);
  const isInverted = fgLum > bgLum;

  if (contrastRatio < 3.5) {
    return {
      contrastRatio,
      isInverted,
      isReadable: false,
      warning: `Low contrast (${contrastRatio.toFixed(1)}:1). Cameras may fail to scan these colors.`,
    };
  }
  if (isInverted) {
    return {
      contrastRatio,
      isInverted,
      isReadable: true,
      warning: 'Light-on-dark colors may fail on some older camera scanners.',
    };
  }
  return {
    contrastRatio,
    isInverted: false,
    isReadable: true,
    warning: null,
  };
}

export function buildQrMatrix(content: string, preferHighEC = false): QrMatrix {
  const levels: QrErrorCorrection[] = preferHighEC ? ['H', 'Q', 'M', 'L'] : ['M', 'L'];
  let lastError: unknown;

  for (const level of levels) {
    try {
      const qr = qrcode(0, level);
      qr.addData(content);
      qr.make();
      const count = qr.getModuleCount();
      const total = count + 8; // 4-module quiet zone on each side
      const cells: Array<[number, number]> = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (qr.isDark(r, c)) {
            cells.push([c + 4, r + 4]);
          }
        }
      }
      return { count, total, cells, errorCorrection: level };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('This content is too long to fit in a single QR code.');
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeColor(color: string, fallback: string): string {
  return parseHexColor(color) ? color.trim() : fallback;
}

export function buildQrSvgString(
  content: string,
  size: number,
  appearance: Partial<QrAppearance> = {}
): { svg: string; errorCorrection: QrErrorCorrection } {
  const fgColor = sanitizeColor(appearance.fgColor ?? '#000000', '#000000');
  const bgColor = sanitizeColor(appearance.bgColor ?? '#ffffff', '#ffffff');
  const centerBadge = appearance.centerBadge ?? 'none';
  const logoDataUrl = appearance.logoDataUrl ?? null;
  const hasCenterBadge =
    centerBadge === 'lock' || (centerBadge === 'logo' && Boolean(logoDataUrl));

  const { total, cells, errorCorrection } = buildQrMatrix(content, hasCenterBadge);
  const path = cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('');

  let overlay = '';
  if (hasCenterBadge) {
    const boxSize = Math.max(5, Math.round(total * 0.2));
    const boxX = (total - boxSize) / 2;
    const boxY = (total - boxSize) / 2;
    const radius = boxSize * 0.22;

    overlay += `<rect x="${boxX}" y="${boxY}" width="${boxSize}" height="${boxSize}" rx="${radius}" fill="${escapeXmlAttr(bgColor)}"/>`;

    if (centerBadge === 'lock') {
      const iconScale = (boxSize * 0.62) / 24;
      const iconOffset = (total - 24 * iconScale) / 2;
      overlay += `<g transform="translate(${iconOffset.toFixed(3)} ${iconOffset.toFixed(3)}) scale(${iconScale.toFixed(4)})" fill="none" stroke="${escapeXmlAttr(fgColor)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></g>`;
    } else if (centerBadge === 'logo' && logoDataUrl) {
      const innerSize = boxSize * 0.78;
      const innerOffset = (total - innerSize) / 2;
      overlay += `<image href="${escapeXmlAttr(logoDataUrl)}" x="${innerOffset}" y="${innerOffset}" width="${innerSize}" height="${innerSize}" preserveAspectRatio="xMidYMid meet"/>`;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><path fill="${escapeXmlAttr(bgColor)}" d="M0 0h${total}v${total}H0z"/><path fill="${escapeXmlAttr(fgColor)}" d="${path}"/>${overlay}</svg>`;
  return { svg, errorCorrection };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function buildQrDataUrl(
  content: string,
  format: QrFormat,
  size: number,
  appearance: Partial<QrAppearance> = {}
): Promise<QrRenderResult> {
  const fgColor = sanitizeColor(appearance.fgColor ?? '#000000', '#000000');
  const bgColor = sanitizeColor(appearance.bgColor ?? '#ffffff', '#ffffff');
  const centerBadge = appearance.centerBadge ?? 'none';
  const logoDataUrl = appearance.logoDataUrl ?? null;

  if (format === 'svg') {
    const { svg, errorCorrection } = buildQrSvgString(content, size, {
      fgColor,
      bgColor,
      centerBadge,
      logoDataUrl,
    });
    return {
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      errorCorrection,
    };
  }

  const hasCenterBadge =
    centerBadge === 'lock' || (centerBadge === 'logo' && Boolean(logoDataUrl));
  const { total, cells, errorCorrection } = buildQrMatrix(content, hasCenterBadge);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas to render PNG QR code.');
  }

  const cell = Math.max(1, Math.floor(size / total));
  const gridPx = cell * total;
  const offset = Math.floor((size - gridPx) / 2);

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = fgColor;
  for (const [x, y] of cells) {
    ctx.fillRect(offset + x * cell, offset + y * cell, cell, cell);
  }

  if (hasCenterBadge) {
    const boxSize = Math.round(gridPx * 0.2);
    const boxX = (size - boxSize) / 2;
    const boxY = (size - boxSize) / 2;
    drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, boxSize * 0.22);
    ctx.fillStyle = bgColor;
    ctx.fill();

    if (centerBadge === 'lock') {
      const iconScale = (boxSize * 0.62) / 24;
      const iconX = (size - 24 * iconScale) / 2;
      const iconY = (size - 24 * iconScale) / 2;
      ctx.save();
      ctx.translate(iconX, iconY);
      ctx.scale(iconScale, iconScale);
      ctx.strokeStyle = fgColor;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawRoundedRect(ctx, 4, 11, 16, 10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 11);
      ctx.lineTo(8, 7);
      ctx.arc(12, 7, 4, Math.PI, 0, false);
      ctx.lineTo(16, 11);
      ctx.stroke();
      ctx.restore();
    } else if (centerBadge === 'logo' && logoDataUrl) {
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = logoDataUrl;
      });
      if (img) {
        const maxDraw = boxSize * 0.78;
        const ratio = Math.min(maxDraw / img.width, maxDraw / img.height);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
      }
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    errorCorrection,
  };
}

export function buildDownloadFilename(format: QrFormat, encrypted: boolean): string {
  return encrypted ? `qr-code-encrypted.${format}` : `qr-code.${format}`;
}

export function decodeQrFromImageData(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result ? result.data : null;
}

export async function decodeQrFromFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load the selected image.'));
      img.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not read the uploaded image.');
    }

    ctx.drawImage(image, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const decoded = decodeQrFromImageData(imageData);

    if (!decoded) {
      throw new Error(
        'No QR code was found in that image. Try a clearer crop or paste the scanned text instead.'
      );
    }

    return decoded;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
