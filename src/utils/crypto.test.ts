import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENCRYPTION_PREFIX_V1,
  ENCRYPTION_PREFIX_V2,
  CryptoError,
  encryptPayload,
  decryptPayload,
  isEncryptedPayload,
  inspectEncryptedPayload,
  buildUnlockLink,
  buildKeyCardText,
  generateEncryptionKey,
  getKeyStrength,
  getSafeHttpUrl,
  extractPayloadFromTextOrHash,
} from './crypto';

test('encrypt and decrypt round-trip preserves ASCII, URLs, and Unicode (QRS1)', async () => {
  const samples = [
    'https://example.com/private?token=abc&ref=123',
    'Wi-Fi: StudioNet / Pass: café-2026 🔐',
    'Line one\nLine two\nLine three',
  ];
  const key = 'Correct-Horse-99';

  for (const plaintext of samples) {
    const encrypted = await encryptPayload(plaintext, key);
    assert.equal(encrypted.startsWith(ENCRYPTION_PREFIX_V1), true);
    assert.equal(isEncryptedPayload(encrypted), true);
    assert.equal(encrypted.includes(plaintext), false);

    const { plaintext: decrypted, metadata } = await decryptPayload(encrypted, key);
    assert.equal(decrypted, plaintext);
    assert.equal(metadata.version, 1);
    assert.equal(metadata.hint, undefined);
    assert.equal(metadata.expiresAt, undefined);
  }
});

test('QRS2 stores authenticated public hint and future expiry date', async () => {
  const futureExpiry = Date.now() + 60 * 60 * 1000;
  const encrypted = await encryptPayload('Confidential draft', 'VaultKey-2026', {
    hint: 'Ask Alex',
    expiresAt: futureExpiry,
  });

  assert.equal(encrypted.startsWith(ENCRYPTION_PREFIX_V2), true);
  assert.equal(isEncryptedPayload(encrypted), true);

  const inspected = inspectEncryptedPayload(encrypted);
  assert.ok(inspected);
  assert.equal(inspected.version, 2);
  assert.equal(inspected.hint, 'Ask Alex');
  assert.equal(inspected.expiresAt, Math.round(futureExpiry));
  assert.equal(inspected.isExpired, false);

  const { plaintext } = await decryptPayload(encrypted, 'VaultKey-2026');
  assert.equal(plaintext, 'Confidential draft');
});

test('QRS2 refuses to decrypt expired payloads', async () => {
  const pastExpiry = Date.now() - 10_000;
  const encrypted = await encryptPayload('One-time code', 'VaultKey-2026', {
    hint: 'Expired demo',
    expiresAt: pastExpiry,
  });

  const inspected = inspectEncryptedPayload(encrypted);
  assert.ok(inspected);
  assert.equal(inspected.isExpired, true);

  await assert.rejects(
    () => decryptPayload(encrypted, 'VaultKey-2026'),
    (error: unknown) => error instanceof CryptoError && error.code === 'EXPIRED'
  );
});

test('QRS2 rejects tampered metadata via AES-GCM AAD authentication', async () => {
  const futureExpiry = Date.now() + 60 * 60 * 1000;
  const encrypted = await encryptPayload('Sensitive text', 'VaultKey-2026', {
    hint: 'Original',
    expiresAt: futureExpiry,
  });

  const parts = encrypted.slice(ENCRYPTION_PREFIX_V2.length).split('.');
  const forgedMeta = btoa(JSON.stringify({ h: 'Tampered', e: futureExpiry + 999999 }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const tampered = `${ENCRYPTION_PREFIX_V2}${forgedMeta}.${parts[1]}.${parts[2]}.${parts[3]}`;

  await assert.rejects(
    () => decryptPayload(tampered, 'VaultKey-2026'),
    (error: unknown) => error instanceof CryptoError && error.code === 'WRONG_KEY'
  );
});

test('encryptPayload uses fresh salt and IV on each invocation', async () => {
  const a = await encryptPayload('same secret', 'shared-key-123');
  const b = await encryptPayload('same secret', 'shared-key-123');
  assert.notEqual(a, b);
});

test('decryptPayload rejects wrong key and tampered ciphertext', async () => {
  const encrypted = await encryptPayload('top secret note', 'right-key-2026');
  await assert.rejects(
    () => decryptPayload(encrypted, 'wrong-key-2026'),
    (error: unknown) => error instanceof CryptoError && error.code === 'WRONG_KEY'
  );

  const parts = encrypted.split('.');
  const ct = parts[2];
  const mid = Math.floor(ct.length / 2);
  const flippedChar = ct[mid] === 'A' ? 'B' : 'A';
  parts[2] = ct.slice(0, mid) + flippedChar + ct.slice(mid + 1);
  const tampered = parts.join('.');
  await assert.rejects(
    () => decryptPayload(tampered, 'right-key-2026'),
    (error: unknown) => error instanceof CryptoError && error.code === 'WRONG_KEY'
  );
});

test('buildUnlockLink and extractPayloadFromTextOrHash round-trip full URLs', () => {
  const raw = 'QRS2:abc.def.ghi.jkl';
  const link = buildUnlockLink(raw, 'https://example.com/');
  assert.equal(link, `https://example.com/#unlock=${encodeURIComponent(raw)}`);
  assert.equal(extractPayloadFromTextOrHash(link), raw);
  assert.equal(extractPayloadFromTextOrHash(`#unlock=${encodeURIComponent(raw)}`), raw);
  assert.equal(isEncryptedPayload(link), true);
});

test('buildKeyCardText includes key, hint, and expiry details', () => {
  const text = buildKeyCardText({
    key: 'AbCd-EfGh-1234-5678',
    hint: 'Office Wi-Fi',
    expiresAt: Date.UTC(2027, 0, 1, 12, 0),
    createdAt: Date.UTC(2026, 11, 24, 12, 0),
  });
  assert.ok(text.includes('AbCd-EfGh-1234-5678'));
  assert.ok(text.includes('Office Wi-Fi'));
  assert.ok(text.includes('Keep this key separate'));
});

test('generateEncryptionKey and getKeyStrength work accurately', () => {
  const key = generateEncryptionKey(4, 4);
  assert.match(key, /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
  assert.equal(getKeyStrength(key).label, 'Strong');
  assert.equal(getKeyStrength('ab').score, 0);
  assert.equal(getKeyStrength('password').score, 1);
  assert.equal(getKeyStrength('Pass1234').score, 2);
});

test('getSafeHttpUrl only accepts http and https URLs', () => {
  assert.equal(getSafeHttpUrl('https://example.com/path'), 'https://example.com/path');
  assert.equal(getSafeHttpUrl('http://localhost:3000'), 'http://localhost:3000/');
  assert.equal(getSafeHttpUrl('javascript:alert(1)'), null);
  assert.equal(getSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(getSafeHttpUrl('plain note'), null);
});
