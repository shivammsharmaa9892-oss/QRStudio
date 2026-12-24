import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  UserRound,
  Wifi,
} from 'lucide-react';
import { getSafeHttpUrl } from '../utils/crypto';
import type { ParsedQrContent } from '../utils/templates';

interface DecodedContentCardProps {
  parsed: ParsedQrContent;
  showRaw: boolean;
  onToggleRaw: () => void;
}

export function DecodedContentCard({
  parsed,
  showRaw,
  onToggleRaw,
}: DecodedContentCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyField = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Ignore clipboard permission errors cleanly.
    }
  };

  if (showRaw) {
    return (
      <div className="w-full space-y-2.5">
        <pre
          data-testid="decoded-raw-content"
          className="max-h-[240px] w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#232329] bg-[#0b0b0d] p-4 font-mono text-xs leading-relaxed text-[#e4e4e7]"
        >
          {parsed.raw}
        </pre>
        <button
          type="button"
          onClick={onToggleRaw}
          className="cursor-pointer text-xs font-medium text-[#60a5fa] hover:text-[#93c5fd]"
        >
          Show formatted view
        </button>
      </div>
    );
  }

  if (parsed.type === 'email') {
    return (
      <div className="w-full space-y-3" data-testid="decoded-email-card">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#60a5fa]">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Email</span>
        </div>
        <dl className="divide-y divide-[#1f1f24] rounded-lg border border-[#232329] bg-[#0b0b0d]">
          {parsed.data.to && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">To</dt>
              <dd className="mt-0.5 break-all text-sm font-medium text-white">
                {parsed.data.to}
              </dd>
            </div>
          )}
          {parsed.data.subject && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Subject</dt>
              <dd className="mt-0.5 break-words text-sm text-white">
                {parsed.data.subject}
              </dd>
            </div>
          )}
          {parsed.data.body && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Message</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-white">
                {parsed.data.body}
              </dd>
            </div>
          )}
        </dl>
        <button
          type="button"
          onClick={onToggleRaw}
          className="cursor-pointer text-xs text-[#a1a1aa] hover:text-white"
        >
          View raw QR data
        </button>
      </div>
    );
  }

  if (parsed.type === 'wifi') {
    return (
      <div className="w-full space-y-3" data-testid="decoded-wifi-card">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#60a5fa]">
          <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Wi-Fi network</span>
        </div>
        <dl className="divide-y divide-[#1f1f24] rounded-lg border border-[#232329] bg-[#0b0b0d]">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Network name</dt>
              <dd className="mt-0.5 break-words text-sm font-medium text-white">
                {parsed.data.ssid}
              </dd>
            </div>
            <button
              type="button"
              onClick={() => copyField('ssid', parsed.data.ssid)}
              aria-label="Copy network name"
              className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#32323a] px-2.5 text-xs text-[#e4e4e7] hover:border-[#60a5fa]"
            >
              {copiedField === 'ssid' ? (
                <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedField === 'ssid' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          {parsed.data.security !== 'nopass' && parsed.data.password && (
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <dt className="text-[11px] font-medium text-[#a1a1aa]">Password</dt>
                <dd className="mt-0.5 break-all font-mono text-sm text-white">
                  {parsed.data.password}
                </dd>
              </div>
              <button
                type="button"
                onClick={() => copyField('password', parsed.data.password)}
                aria-label="Copy Wi-Fi password"
                className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#32323a] px-2.5 text-xs text-[#e4e4e7] hover:border-[#60a5fa]"
              >
                {copiedField === 'password' ? (
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedField === 'password' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
          <div className="px-4 py-3">
            <dt className="text-[11px] font-medium text-[#a1a1aa]">Security</dt>
            <dd className="mt-0.5 text-sm text-white">
              {parsed.data.security === 'nopass'
                ? 'Open (no password)'
                : parsed.data.security === 'WEP'
                  ? 'WEP'
                  : 'WPA / WPA2'}
              {parsed.data.hidden ? ' · Hidden network' : ''}
            </dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={onToggleRaw}
          className="cursor-pointer text-xs text-[#a1a1aa] hover:text-white"
        >
          View raw QR data
        </button>
      </div>
    );
  }

  if (parsed.type === 'vcard') {
    const safeWebsite = parsed.data.website ? getSafeHttpUrl(parsed.data.website) : null;
    return (
      <div className="w-full space-y-3" data-testid="decoded-vcard-card">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#60a5fa]">
          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Contact card</span>
        </div>
        <dl className="divide-y divide-[#1f1f24] rounded-lg border border-[#232329] bg-[#0b0b0d]">
          {parsed.data.fullName && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Name</dt>
              <dd className="mt-0.5 text-sm font-semibold text-white">
                {parsed.data.fullName}
              </dd>
            </div>
          )}
          {parsed.data.organization && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Organization</dt>
              <dd className="mt-0.5 text-sm text-white">{parsed.data.organization}</dd>
            </div>
          )}
          {parsed.data.phone && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Phone</dt>
              <dd className="mt-0.5 text-sm text-white">{parsed.data.phone}</dd>
            </div>
          )}
          {parsed.data.email && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Email</dt>
              <dd className="mt-0.5 break-all text-sm text-white">{parsed.data.email}</dd>
            </div>
          )}
          {parsed.data.website && (
            <div className="px-4 py-3">
              <dt className="text-[11px] font-medium text-[#a1a1aa]">Website</dt>
              <dd className="mt-0.5 break-all text-sm text-white">
                {safeWebsite ? (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#60a5fa] hover:underline"
                  >
                    <span>{parsed.data.website}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : (
                  parsed.data.website
                )}
              </dd>
            </div>
          )}
        </dl>
        <button
          type="button"
          onClick={onToggleRaw}
          className="cursor-pointer text-xs text-[#a1a1aa] hover:text-white"
        >
          View raw QR data
        </button>
      </div>
    );
  }

  return (
    <pre
      data-testid="unlocked-content"
      className="max-h-[260px] w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#232329] bg-[#0b0b0d] p-4 font-sans text-sm leading-relaxed text-white"
    >
      {parsed.type === 'url' ? parsed.url : parsed.text}
    </pre>
  );
}

export function DecodedPrimaryAction({ parsed }: { parsed: ParsedQrContent }) {
  if (parsed.type === 'url') {
    return (
      <a
        href={parsed.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
      >
        <span>Open link</span>
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    );
  }

  if (parsed.type === 'email') {
    return (
      <a
        href={parsed.mailtoUrl}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
      >
        <Mail className="h-4 w-4" aria-hidden="true" />
        <span>Open email app</span>
      </a>
    );
  }

  if (parsed.type === 'vcard') {
    const handleSaveVcf = () => {
      const blob = new Blob([parsed.raw], { type: 'text/vcard;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeName = (parsed.data.fullName || 'contact')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      link.download = `${safeName || 'contact'}.vcf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };

    return (
      <button
        type="button"
        onClick={handleSaveVcf}
        className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Save contact (.vcf)</span>
      </button>
    );
  }

  return null;
}
