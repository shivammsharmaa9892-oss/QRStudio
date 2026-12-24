/**
 * Client-side AES-256-GCM encryption & decryption utilities for QR Studio.
 * Uses the standard Web Crypto API (supported in browsers and Node.js 20+).
 *
 * Wire formats:
 *   QRS1:<salt_b64url>.<iv_b64url>.<ciphertext_and_tag_b64url>
 *   QRS2:<meta_b64url>.<salt_b64url>.<iv_b64url>.<ciphertext_and_tag_b64url>
 *
 * In QRS2, <meta_b64url> is UTF-8 JSON containing optional public metadata:
 *   { h?: string (public hint), e?: number (expiration unix ms) }
 * It is bound to the ciphertext via AES-GCM Additional Authenticated Data (AAD),
 * so tampering with the hint or expiry date fails authentication.
 */

export const ENCRYPTION_PREFIX_V1 = 'QRS1:';
export const ENCRYPTION_PREFIX_V2 = 'QRS2:';
export const ENCRYPTION_PREFIX = ENCRYPTION_PREFIX_V1;
export const MIN_KEY_LENGTH = 4;
export const MAX_HINT_LENGTH = 60;

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export type CryptoErrorCode =
  | 'INVALID_FORMAT'
  | 'WRONG_KEY'
  | 'EMPTY_KEY'
  | 'EMPTY_CONTENT'
  | 'KEY_TOO_SHORT'
  | 'EXPIRED'
  | 'UNSUPPORTED';

export class CryptoError extends Error {
  readonly code: CryptoErrorCode;

  constructor(code: CryptoErrorCode, message: string) {
    super(message);
    this.name = 'CryptoError';
    this.code = code;
  }
}

export interface KeyStrength {
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong';
  score: 0 | 1 | 2 | 3;
  hint: string;
}

export interface EncryptOptions {
  hint?: string;
  /** Unix timestamp in milliseconds after which Unlock QR refuses to reveal content. */
  expiresAt?: number | null;
}

export interface EncryptedMetadata {
  version: 1 | 2;
  hint?: string;
  expiresAt?: number;
  isExpired: boolean;
}

function getSubtleCrypto(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.subtle) {
    throw new CryptoError(
      'UNSUPPORTED',
      'Your browser does not support Web Crypto encryption.'
    );
  }
  return cryptoObj.subtle;
}

function getRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new CryptoError(
      'UNSUPPORTED',
      'Your browser does not support secure random generation.'
    );
  }
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  cryptoObj.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new CryptoError(
      'INVALID_FORMAT',
      'This QR data is not a valid encrypted QR Studio payload.'
    );
  }
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new CryptoError('INVALID_FORMAT', 'This QR data could not be decoded.');
  }
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeUtf8Bytes(value: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(value);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const bytes = new Uint8Array(buffer);
  bytes.set(encoded);
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const baseKey = await subtle.importKey(
    'raw',
    encodeUtf8Bytes(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export function extractPayloadFromTextOrHash(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('#unlock=')) {
    try {
      return decodeURIComponent(trimmed.slice('#unlock='.length)).trim();
    } catch {
      return trimmed.slice('#unlock='.length).trim();
    }
  }

  // Also support pasting full unlock links (e.g. https://example.com/#unlock=QRS2:...)
  const hashIndex = trimmed.indexOf('#unlock=');
  if (hashIndex !== -1) {
    const raw = trimmed.slice(hashIndex + '#unlock='.length);
    try {
      return decodeURIComponent(raw).trim();
    } catch {
      return raw.trim();
    }
  }

  return trimmed;
}

export function buildUnlockLink(encryptedPayload: string, origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/#unlock=${encodeURIComponent(encryptedPayload)}`;
}

export function isEncryptedPayload(value: string): boolean {
  const extracted = extractPayloadFromTextOrHash(value);
  if (extracted.startsWith(ENCRYPTION_PREFIX_V1)) {
    const parts = extracted.slice(ENCRYPTION_PREFIX_V1.length).split('.');
    return parts.length === 3 && parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
  }
  if (extracted.startsWith(ENCRYPTION_PREFIX_V2)) {
    const parts = extracted.slice(ENCRYPTION_PREFIX_V2.length).split('.');
    return parts.length === 4 && parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
  }
  return false;
}

export function inspectEncryptedPayload(
  rawPayload: string,
  now = Date.now()
): EncryptedMetadata | null {
  const payload = extractPayloadFromTextOrHash(rawPayload);
  if (payload.startsWith(ENCRYPTION_PREFIX_V1)) {
    const parts = payload.slice(ENCRYPTION_PREFIX_V1.length).split('.');
    if (parts.length !== 3 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) {
      return null;
    }
    return { version: 1, isExpired: false };
  }

  if (payload.startsWith(ENCRYPTION_PREFIX_V2)) {
    const parts = payload.slice(ENCRYPTION_PREFIX_V2.length).split('.');
    if (parts.length !== 4 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) {
      return null;
    }
    try {
      const metaBytes = base64UrlToBytes(parts[0]);
      const parsed = JSON.parse(new TextDecoder().decode(metaBytes)) as {
        h?: unknown;
        e?: unknown;
      };
      const hint =
        typeof parsed.h === 'string' && parsed.h.trim()
          ? parsed.h.trim().slice(0, MAX_HINT_LENGTH)
          : undefined;
      const expiresAt =
        typeof parsed.e === 'number' && Number.isFinite(parsed.e) && parsed.e > 0
          ? parsed.e
          : undefined;
      return {
        version: 2,
        hint,
        expiresAt,
        isExpired: expiresAt !== undefined ? now >= expiresAt : false,
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function formatExpiryDate(timestampMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestampMs));
}

export async function encryptPayload(
  plaintext: string,
  key: string,
  options?: EncryptOptions
): Promise<string> {
  if (!plaintext.trim()) {
    throw new CryptoError('EMPTY_CONTENT', 'Enter text or a URL to encrypt.');
  }
  if (!key) {
    throw new CryptoError('EMPTY_KEY', 'Enter an encryption key or generate one.');
  }
  if (key.length < MIN_KEY_LENGTH) {
    throw new CryptoError(
      'KEY_TOO_SHORT',
      `Use an encryption key with at least ${MIN_KEY_LENGTH} characters.`
    );
  }

  const subtle = getSubtleCrypto();
  const salt = getRandomBytes(SALT_BYTES);
  const iv = getRandomBytes(IV_BYTES);
  const aesKey = await deriveAesKey(key, salt, 'encrypt');

  const trimmedHint = options?.hint?.trim().slice(0, MAX_HINT_LENGTH) ?? '';
  const hasExpiry =
    typeof options?.expiresAt === 'number' &&
    Number.isFinite(options.expiresAt) &&
    options.expiresAt > 0;

  // Keep simple encrypted QR codes compact with QRS1 when no public metadata is requested.
  if (!trimmedHint && !hasExpiry) {
    const ciphertextBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encodeUtf8Bytes(plaintext)
    );
    const ciphertext = new Uint8Array(ciphertextBuffer);
    return `${ENCRYPTION_PREFIX_V1}${bytesToBase64Url(salt)}.${bytesToBase64Url(iv)}.${bytesToBase64Url(ciphertext)}`;
  }

  const metaObj: { h?: string; e?: number } = {};
  if (trimmedHint) metaObj.h = trimmedHint;
  if (hasExpiry && options?.expiresAt) metaObj.e = Math.round(options.expiresAt);

  const metaB64 = bytesToBase64Url(encodeUtf8Bytes(JSON.stringify(metaObj)));
  const aad = encodeUtf8Bytes(metaB64);

  const ciphertextBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    aesKey,
    encodeUtf8Bytes(plaintext)
  );
  const ciphertext = new Uint8Array(ciphertextBuffer);
  return `${ENCRYPTION_PREFIX_V2}${metaB64}.${bytesToBase64Url(salt)}.${bytesToBase64Url(iv)}.${bytesToBase64Url(ciphertext)}`;
}

export async function decryptPayload(
  rawPayload: string,
  key: string,
  now = Date.now()
): Promise<{ plaintext: string; metadata: EncryptedMetadata }> {
  const payload = extractPayloadFromTextOrHash(rawPayload);
  if (!key) {
    throw new CryptoError('EMPTY_KEY', 'Enter the encryption key to unlock this QR code.');
  }

  const metadata = inspectEncryptedPayload(payload, now);
  if (!metadata) {
    throw new CryptoError(
      'INVALID_FORMAT',
      'This does not look like an encrypted QR Studio payload (it should start with QRS1: or QRS2:).'
    );
  }

  if (metadata.expiresAt !== undefined && now >= metadata.expiresAt) {
    throw new CryptoError(
      'EXPIRED',
      `This QR code expired on ${formatExpiryDate(metadata.expiresAt)} and can no longer be unlocked.`
    );
  }

  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  let additionalData: Uint8Array<ArrayBuffer> | undefined;

  if (metadata.version === 1) {
    const [saltPart, ivPart, cipherPart] = payload
      .slice(ENCRYPTION_PREFIX_V1.length)
      .split('.');
    salt = base64UrlToBytes(saltPart);
    iv = base64UrlToBytes(ivPart);
    ciphertext = base64UrlToBytes(cipherPart);
  } else {
    const [metaPart, saltPart, ivPart, cipherPart] = payload
      .slice(ENCRYPTION_PREFIX_V2.length)
      .split('.');
    additionalData = encodeUtf8Bytes(metaPart);
    salt = base64UrlToBytes(saltPart);
    iv = base64UrlToBytes(ivPart);
    ciphertext = base64UrlToBytes(cipherPart);
  }

  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length < 16) {
    throw new CryptoError(
      'INVALID_FORMAT',
      'The encrypted QR data is incomplete or corrupted.'
    );
  }

  const subtle = getSubtleCrypto();
  const aesKey = await deriveAesKey(key, salt, 'decrypt');

  try {
    const params: AesGcmParams = additionalData
      ? { name: 'AES-GCM', iv, additionalData }
      : { name: 'AES-GCM', iv };
    const plaintextBuffer = await subtle.decrypt(params, aesKey, ciphertext);
    return {
      plaintext: new TextDecoder().decode(plaintextBuffer),
      metadata,
    };
  } catch {
    throw new CryptoError(
      'WRONG_KEY',
      'Wrong encryption key or corrupted QR data. Check your key and try again.'
    );
  }
}

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generateEncryptionKey(groups = 4, groupLength = 4): string {
  const total = groups * groupLength;
  const random = getRandomBytes(total);
  const chars: string[] = [];
  for (let i = 0; i < total; i += 1) {
    chars.push(KEY_ALPHABET[random[i] % KEY_ALPHABET.length]);
    if ((i + 1) % groupLength === 0 && i + 1 < total) {
      chars.push('-');
    }
  }
  return chars.join('');
}

export function getKeyStrength(key: string): KeyStrength {
  if (key.length < MIN_KEY_LENGTH) {
    return {
      label: 'Too short',
      score: 0,
      hint: `Minimum ${MIN_KEY_LENGTH} characters required.`,
    };
  }

  let variety = 0;
  if (/[a-z]/.test(key)) variety += 1;
  if (/[A-Z]/.test(key)) variety += 1;
  if (/\d/.test(key)) variety += 1;
  if (/[^A-Za-z0-9]/.test(key)) variety += 1;

  if (key.length >= 12 && variety >= 3) {
    return {
      label: 'Strong',
      score: 3,
      hint: 'Strong key. Keep a copy before downloading.',
    };
  }

  if (key.length >= 8 && variety >= 2) {
    return {
      label: 'Fair',
      score: 2,
      hint: 'Good baseline. Add more length or symbols for extra safety.',
    };
  }

  return {
    label: 'Weak',
    score: 1,
    hint: 'Consider a longer passphrase or use Generate key.',
  };
}

export function getSafeHttpUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface KeyCardInput {
  key: string;
  hint?: string;
  expiresAt?: number | null;
  createdAt?: number;
}

export function buildKeyCardText({
  key,
  hint,
  expiresAt,
  createdAt = Date.now(),
}: KeyCardInput): string {
  const lines = [
    'QR Studio — Encryption Key Card',
    '================================',
    `Created: ${formatExpiryDate(createdAt)}`,
  ];
  if (hint?.trim()) {
    lines.push(`Public hint: ${hint.trim()}`);
  }
  if (expiresAt) {
    lines.push(`Expires: ${formatExpiryDate(expiresAt)}`);
  } else {
    lines.push('Expires: Never');
  }
  lines.push('');
  lines.push(`Encryption Key: ${key}`);
  lines.push('');
  lines.push('Keep this key separate from the QR code image.');
  lines.push('If this key is lost, the encrypted QR code cannot be unlocked.');
  return lines.join('\n');
}
