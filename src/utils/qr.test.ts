import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQrMatrix,
  buildQrSvgString,
  buildDownloadFilename,
  getContrastRatio,
  checkQrScannability,
} from './qr';
import { encryptPayload } from './crypto';

test('buildQrMatrix generates valid matrix with quiet zone for standard text', () => {
  const matrix = buildQrMatrix('https://example.com');
  assert.ok(matrix.count >= 21);
  assert.equal(matrix.total, matrix.count + 8);
  assert.ok(matrix.cells.length > 0);
  assert.equal(matrix.errorCorrection, 'M');
});

test('buildQrMatrix boosts error correction to H when center badge is enabled', () => {
  const matrix = buildQrMatrix('https://example.com', true);
  assert.equal(matrix.errorCorrection, 'H');
});

test('buildQrMatrix encodes encrypted QRS2 payload cleanly', async () => {
  const encrypted = await encryptPayload('Private office Wi-Fi', 'VaultKey-2026', {
    hint: 'Office',
    expiresAt: Date.now() + 86_400_000,
  });
  const matrix = buildQrMatrix(encrypted, true);
  assert.ok(matrix.count >= 21);
  assert.equal(matrix.errorCorrection, 'H');
});

test('buildQrSvgString applies custom colors and center lock icon', () => {
  const { svg, errorCorrection } = buildQrSvgString('Hello QR Studio', 300, {
    fgColor: '#1d4ed8',
    bgColor: '#eff6ff',
    centerBadge: 'lock',
  });
  assert.equal(errorCorrection, 'H');
  assert.ok(svg.includes('fill="#eff6ff"'));
  assert.ok(svg.includes('fill="#1d4ed8"'));
  assert.ok(svg.includes('<path d="M8 11V7a4 4 0 0 1 8 0v4"/>'));
  assert.ok(svg.endsWith('</svg>'));
});

test('getContrastRatio and checkQrScannability flag low contrast and inverted colors', () => {
  assert.ok(getContrastRatio('#000000', '#ffffff') > 20);
  assert.equal(checkQrScannability('#000000', '#ffffff').warning, null);

  const low = checkQrScannability('#cccccc', '#ffffff');
  assert.equal(low.isReadable, false);
  assert.ok(low.warning?.includes('Low contrast'));

  const inverted = checkQrScannability('#ffffff', '#000000');
  assert.equal(inverted.isInverted, true);
  assert.ok(inverted.warning?.includes('Light-on-dark'));
});

test('buildQrMatrix falls back to level L for large content', () => {
  const matrix = buildQrMatrix('A'.repeat(2500));
  assert.equal(matrix.errorCorrection, 'L');
});

test('buildDownloadFilename distinguishes encrypted and standard exports', () => {
  assert.equal(buildDownloadFilename('png', false), 'qr-code.png');
  assert.equal(buildDownloadFilename('svg', true), 'qr-code-encrypted.svg');
});
