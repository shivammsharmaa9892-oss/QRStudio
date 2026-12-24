import { getSafeHttpUrl } from './crypto';

export type QrTemplate = 'text' | 'wifi' | 'vcard' | 'email';

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export interface WifiTemplateData {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
}

export interface VCardTemplateData {
  fullName: string;
  phone: string;
  email: string;
  organization: string;
  website: string;
}

export interface EmailTemplateData {
  to: string;
  subject: string;
  body: string;
}

export type ParsedQrContent =
  | { type: 'email'; data: EmailTemplateData; raw: string; mailtoUrl: string }
  | { type: 'wifi'; data: WifiTemplateData; raw: string }
  | { type: 'vcard'; data: VCardTemplateData; raw: string }
  | { type: 'url'; url: string; raw: string }
  | { type: 'text'; text: string; raw: string };

export function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

export function unescapeWifiField(value: string): string {
  return value.replace(/\\([\\;,:"])/g, '$1');
}

export function formatWifiPayload(data: WifiTemplateData): string {
  const ssid = data.ssid.trim();
  if (!ssid) return '';
  const security = data.security;
  const parts = [`T:${security}`, `S:${escapeWifiField(ssid)}`];
  if (security !== 'nopass' && data.password) {
    parts.push(`P:${escapeWifiField(data.password)}`);
  }
  if (data.hidden) {
    parts.push('H:true');
  }
  return `WIFI:${parts.join(';')};;`;
}

export function escapeVCardField(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function unescapeVCardField(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\;/g, ';')
    .replace(/\\,/g, ',')
    .replace(/\\\\/g, '\\');
}

export function formatVCardPayload(data: VCardTemplateData): string {
  const fullName = data.fullName.trim();
  const phone = data.phone.trim();
  const email = data.email.trim();
  const org = data.organization.trim();
  const website = data.website.trim();

  if (!fullName && !phone && !email && !org && !website) {
    return '';
  }

  const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
  if (fullName) {
    lines.push(`FN:${escapeVCardField(fullName)}`);
  }
  if (org) {
    lines.push(`ORG:${escapeVCardField(org)}`);
  }
  if (phone) {
    lines.push(`TEL:${phone}`);
  }
  if (email) {
    lines.push(`EMAIL:${email}`);
  }
  if (website) {
    lines.push(`URL:${website}`);
  }
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function formatEmailPayload(data: EmailTemplateData): string {
  const to = data.to.trim();
  const subject = data.subject.trim();
  const body = data.body.trim();

  if (!to && !subject && !body) {
    return '';
  }

  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const query = params.toString().replace(/\+/g, '%20');
  return `mailto:${to}${query ? `?${query}` : ''}`;
}

function safeDecodeParam(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, '%20'));
  } catch {
    return value;
  }
}

function parseWifiString(raw: string): WifiTemplateData | null {
  if (!/^WIFI:/i.test(raw)) return null;
  const body = raw.slice(5).replace(/;;\s*$/, '');
  const fields: Record<string, string> = {};

  // Split on unescaped semicolons only.
  let current = '';
  let escaped = false;
  const tokens: string[] = [];
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (escaped) {
      current += ch;
      escaped = false;
    } else if (ch === '\\') {
      current += ch;
      escaped = true;
    } else if (ch === ';') {
      if (current) tokens.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);

  for (const token of tokens) {
    const colon = token.indexOf(':');
    if (colon === -1) continue;
    const key = token.slice(0, colon).toUpperCase();
    const val = token.slice(colon + 1);
    fields[key] = unescapeWifiField(val);
  }

  if (!fields.S) return null;
  const secRaw = (fields.T ?? 'WPA').toUpperCase();
  const security: WifiSecurity =
    secRaw === 'WEP' ? 'WEP' : secRaw === 'NOPASS' ? 'nopass' : 'WPA';

  return {
    ssid: fields.S,
    password: fields.P ?? '',
    security,
    hidden: (fields.H ?? '').toLowerCase() === 'true',
  };
}

function parseVCardString(raw: string): VCardTemplateData | null {
  if (!/^BEGIN:VCARD/i.test(raw)) return null;
  const lines = raw.split(/\r?\n/);
  const data: VCardTemplateData = {
    fullName: '',
    phone: '',
    email: '',
    organization: '',
    website: '',
  };

  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const keyPart = line.slice(0, colon).split(';')[0].toUpperCase();
    const value = line.slice(colon + 1).trim();
    if (!value) continue;

    if (keyPart === 'FN') data.fullName = unescapeVCardField(value);
    else if (keyPart === 'ORG') data.organization = unescapeVCardField(value);
    else if (keyPart === 'TEL') data.phone = value;
    else if (keyPart === 'EMAIL') data.email = value;
    else if (keyPart === 'URL') data.website = value;
  }

  if (!data.fullName && !data.phone && !data.email && !data.organization && !data.website) {
    return null;
  }
  return data;
}

function parseMailtoString(raw: string): EmailTemplateData | null {
  if (!/^mailto:/i.test(raw)) return null;
  const rest = raw.slice('mailto:'.length);
  const qIndex = rest.indexOf('?');
  const toPart = qIndex === -1 ? rest : rest.slice(0, qIndex);
  const queryPart = qIndex === -1 ? '' : rest.slice(qIndex + 1);

  const data: EmailTemplateData = {
    to: safeDecodeParam(toPart).trim(),
    subject: '',
    body: '',
  };

  if (queryPart) {
    for (const pair of queryPart.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const k = safeDecodeParam(pair.slice(0, eq)).toLowerCase();
      const v = safeDecodeParam(pair.slice(eq + 1));
      if (k === 'subject') data.subject = v;
      else if (k === 'body') data.body = v;
    }
  }

  return data;
}

export function parseQrContent(rawInput: string): ParsedQrContent {
  const raw = rawInput.trim();

  const mailto = parseMailtoString(raw);
  if (mailto) {
    return {
      type: 'email',
      data: mailto,
      raw,
      mailtoUrl: formatEmailPayload(mailto) || `mailto:${mailto.to}`,
    };
  }

  const wifi = parseWifiString(raw);
  if (wifi) {
    return { type: 'wifi', data: wifi, raw };
  }

  const vcard = parseVCardString(raw);
  if (vcard) {
    return { type: 'vcard', data: vcard, raw };
  }

  const safeUrl = getSafeHttpUrl(raw);
  if (safeUrl) {
    return { type: 'url', url: safeUrl, raw };
  }

  return { type: 'text', text: rawInput, raw };
}

export function formatParsedContentForCopy(parsed: ParsedQrContent): string {
  if (parsed.type === 'email') {
    const lines: string[] = [];
    if (parsed.data.to) lines.push(`To: ${parsed.data.to}`);
    if (parsed.data.subject) lines.push(`Subject: ${parsed.data.subject}`);
    if (parsed.data.body) lines.push(`Message:\n${parsed.data.body}`);
    return lines.join('\n');
  }
  if (parsed.type === 'wifi') {
    const lines = [
      `Network: ${parsed.data.ssid}`,
      `Security: ${parsed.data.security === 'nopass' ? 'Open (no password)' : parsed.data.security}`,
    ];
    if (parsed.data.password && parsed.data.security !== 'nopass') {
      lines.push(`Password: ${parsed.data.password}`);
    }
    if (parsed.data.hidden) lines.push('Hidden network: Yes');
    return lines.join('\n');
  }
  if (parsed.type === 'vcard') {
    const lines: string[] = [];
    if (parsed.data.fullName) lines.push(`Name: ${parsed.data.fullName}`);
    if (parsed.data.organization) lines.push(`Organization: ${parsed.data.organization}`);
    if (parsed.data.phone) lines.push(`Phone: ${parsed.data.phone}`);
    if (parsed.data.email) lines.push(`Email: ${parsed.data.email}`);
    if (parsed.data.website) lines.push(`Website: ${parsed.data.website}`);
    return lines.join('\n');
  }
  return parsed.raw;
}
