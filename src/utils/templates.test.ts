import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWifiPayload,
  formatVCardPayload,
  formatEmailPayload,
  parseQrContent,
  formatParsedContentForCopy,
} from './templates';

test('formatWifiPayload escapes special characters and round-trips through parseQrContent', () => {
  const encoded = formatWifiPayload({
    ssid: 'Studio;Net',
    password: 'pass:word,123',
    security: 'WPA',
    hidden: true,
  });
  assert.equal(encoded, 'WIFI:T:WPA;S:Studio\\;Net;P:pass\\:word\\,123;H:true;;');

  const parsed = parseQrContent(encoded);
  assert.equal(parsed.type, 'wifi');
  if (parsed.type === 'wifi') {
    assert.equal(parsed.data.ssid, 'Studio;Net');
    assert.equal(parsed.data.password, 'pass:word,123');
    assert.equal(parsed.data.security, 'WPA');
    assert.equal(parsed.data.hidden, true);
  }
});

test('formatVCardPayload round-trips cleanly through parseQrContent', () => {
  const card = formatVCardPayload({
    fullName: 'Alex Rivera',
    phone: '+1 555 0100',
    email: 'alex@example.com',
    organization: 'Studio, Inc.',
    website: 'https://example.com',
  });
  const parsed = parseQrContent(card);
  assert.equal(parsed.type, 'vcard');
  if (parsed.type === 'vcard') {
    assert.equal(parsed.data.fullName, 'Alex Rivera');
    assert.equal(parsed.data.organization, 'Studio, Inc.');
    assert.equal(parsed.data.phone, '+1 555 0100');
    assert.equal(parsed.data.email, 'alex@example.com');
    assert.equal(parsed.data.website, 'https://example.com');
  }
});

test('formatEmailPayload round-trips human-readable text without %20 artifacts', () => {
  const mailto = formatEmailPayload({
    to: 'hacker@gmail.com',
    subject: 'Regarding to Civic sense',
    body: 'Yung DSA vs Stan',
  });
  assert.equal(
    mailto,
    'mailto:hacker@gmail.com?subject=Regarding%20to%20Civic%20sense&body=Yung%20DSA%20vs%20Stan'
  );

  const parsed = parseQrContent(mailto);
  assert.equal(parsed.type, 'email');
  if (parsed.type === 'email') {
    assert.equal(parsed.data.to, 'hacker@gmail.com');
    assert.equal(parsed.data.subject, 'Regarding to Civic sense');
    assert.equal(parsed.data.body, 'Yung DSA vs Stan');
  }

  const copied = formatParsedContentForCopy(parsed);
  assert.ok(copied.includes('To: hacker@gmail.com'));
  assert.ok(copied.includes('Subject: Regarding to Civic sense'));
  assert.ok(copied.includes('Yung DSA vs Stan'));
  assert.equal(copied.includes('%20'), false);
});

test('parseQrContent detects safe URLs and rejects javascript URLs as plain text', () => {
  const urlParsed = parseQrContent('https://example.com/hello');
  assert.equal(urlParsed.type, 'url');

  const unsafeParsed = parseQrContent('javascript:alert(1)');
  assert.equal(unsafeParsed.type, 'text');
});
