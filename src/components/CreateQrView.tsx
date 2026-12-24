import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import {
  CryptoError,
  MAX_HINT_LENGTH,
  MIN_KEY_LENGTH,
  buildKeyCardText,
  buildUnlockLink,
  encryptPayload,
  formatExpiryDate,
  generateEncryptionKey,
  getKeyStrength,
} from '../utils/crypto';
import {
  DEFAULT_QR_APPEARANCE,
  MAX_CONTENT_LENGTH,
  QR_SIZES,
  buildDownloadFilename,
  buildQrDataUrl,
  type QrAppearance,
  type QrErrorCorrection,
  type QrFormat,
} from '../utils/qr';
import {
  formatEmailPayload,
  formatVCardPayload,
  formatWifiPayload,
  parseQrContent,
  type EmailTemplateData,
  type QrTemplate,
  type VCardTemplateData,
  type WifiTemplateData,
} from '../utils/templates';
import { QrTemplateFields } from './QrTemplateFields';
import { AppearancePanel } from './AppearancePanel';

interface CreateQrViewProps {
  onTestUnlock: (encryptedPayload: string) => void;
}

type ExpiryPreset = 'never' | '24h' | '7d' | '30d' | 'custom';

interface GeneratedResult {
  sourceContent: string;
  encryptedPayload: string;
  encodedPayload: string;
  dataUrl: string;
  format: QrFormat;
  size: number;
  encrypted: boolean;
  directLink: boolean;
  errorCorrection: QrErrorCorrection;
  keySnapshot: string;
  hintSnapshot: string;
  expiresAtSnapshot: number | null;
  appearanceKey: string;
}

const TEMPLATE_OPTIONS: Array<{ id: QrTemplate; label: string }> = [
  { id: 'text', label: 'Text / URL' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'vcard', label: 'Contact' },
  { id: 'email', label: 'Email' },
];

function resolveExpiryTimestamp(preset: ExpiryPreset, customValue: string): number | null {
  const now = Date.now();
  if (preset === '24h') return now + 24 * 60 * 60 * 1000;
  if (preset === '7d') return now + 7 * 24 * 60 * 60 * 1000;
  if (preset === '30d') return now + 30 * 24 * 60 * 60 * 1000;
  if (preset === 'custom' && customValue) {
    const parsed = new Date(customValue).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function summarizeQrContent(raw: string): { label: string; detail: string } {
  const parsed = parseQrContent(raw);
  if (parsed.type === 'email') {
    const parts = [parsed.data.to, parsed.data.subject].filter(Boolean);
    return { label: 'Email', detail: parts.join(' — ') || parsed.data.body || raw };
  }
  if (parsed.type === 'wifi') {
    return {
      label: 'Wi-Fi',
      detail: `${parsed.data.ssid}${parsed.data.security !== 'nopass' ? ` (${parsed.data.security})` : ' (Open)'}`,
    };
  }
  if (parsed.type === 'vcard') {
    const parts = [parsed.data.fullName, parsed.data.organization, parsed.data.email || parsed.data.phone].filter(Boolean);
    return { label: 'Contact', detail: parts.join(' · ') || 'Contact card' };
  }
  if (parsed.type === 'url') {
    return { label: 'Link', detail: parsed.url };
  }
  return { label: 'Text', detail: parsed.text };
}

export function CreateQrView({ onTestUnlock }: CreateQrViewProps) {
  const formId = useId();
  const [template, setTemplate] = useState<QrTemplate>('text');
  const [content, setContent] = useState('');
  const [wifiData, setWifiData] = useState<WifiTemplateData>({
    ssid: '',
    password: '',
    security: 'WPA',
    hidden: false,
  });
  const [vcardData, setVCardData] = useState<VCardTemplateData>({
    fullName: '',
    phone: '',
    email: '',
    organization: '',
    website: '',
  });
  const [emailData, setEmailData] = useState<EmailTemplateData>({
    to: '',
    subject: '',
    body: '',
  });

  const [format, setFormat] = useState<QrFormat>('png');
  const [size, setSize] = useState<number>(300);
  const [appearance, setAppearance] = useState<QrAppearance>(DEFAULT_QR_APPEARANCE);

  const [protectWithKey, setProtectWithKey] = useState(false);
  const [encryptionKey, setEncryptionKey] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const [publicHint, setPublicHint] = useState('');
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>('never');
  const [customExpiry, setCustomExpiry] = useState('');
  const [useDirectUnlockLink, setUseDirectUnlockLink] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [result, setResult] = useState<GeneratedResult | null>(null);

  const strength = getKeyStrength(encryptionKey);
  const appearanceKey = JSON.stringify(appearance);

  const currentSourceContent =
    template === 'text'
      ? content.trim()
      : template === 'wifi'
        ? formatWifiPayload(wifiData)
        : template === 'vcard'
          ? formatVCardPayload(vcardData)
          : formatEmailPayload(emailData);

  const isDirty = Boolean(
    result &&
      (currentSourceContent !== result.sourceContent ||
        protectWithKey !== result.encrypted ||
        (protectWithKey &&
          (encryptionKey !== result.keySnapshot ||
            publicHint.trim() !== result.hintSnapshot ||
            useDirectUnlockLink !== result.directLink)))
  );

  // Re-render smoothly when format, size, or appearance changes after generating.
  useEffect(() => {
    if (!result) return;
    if (
      result.format === format &&
      result.size === size &&
      result.appearanceKey === appearanceKey
    ) {
      return;
    }

    let cancelled = false;
    buildQrDataUrl(result.encodedPayload, format, size, appearance)
      .then((rendered) => {
        if (cancelled) return;
        setResult((prev) =>
          prev
            ? {
                ...prev,
                dataUrl: rendered.dataUrl,
                format,
                size,
                errorCorrection: rendered.errorCorrection,
                appearanceKey,
              }
            : null
        );
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Could not re-render QR code with these style settings.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [format, size, appearance, appearanceKey, result]);

  const handleToggleProtection = () => {
    setProtectWithKey((prev) => !prev);
    setErrorMessage('');
  };

  const handleGenerateKey = () => {
    const newKey = generateEncryptionKey(4, 4);
    setEncryptionKey(newKey);
    setConfirmKey(newKey);
    setShowKey(true);
    setCopiedKey(false);
    setErrorMessage('');
  };

  const handleCopyText = async (text: string, onSuccess: () => void) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onSuccess();
    } catch {
      setErrorMessage('Could not copy automatically. Select the text and copy manually.');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!currentSourceContent) {
      const msg =
        template === 'text'
          ? 'Please enter some text or a URL before generating a QR code.'
          : template === 'wifi'
            ? 'Enter the Wi-Fi network name (SSID) before generating.'
            : template === 'vcard'
              ? 'Enter at least one contact field before generating.'
              : 'Enter a recipient email, subject, or message before generating.';
      setErrorMessage(msg);
      return;
    }

    if (currentSourceContent.length > MAX_CONTENT_LENGTH) {
      setErrorMessage('Please keep your content under 2,000 characters.');
      return;
    }

    let expiresAt: number | null = null;
    if (protectWithKey) {
      if (!encryptionKey) {
        setErrorMessage('Enter an encryption key or use Generate key.');
        document.getElementById(`${formId}-key`)?.focus();
        return;
      }
      if (encryptionKey.length < MIN_KEY_LENGTH) {
        setErrorMessage(`Use an encryption key with at least ${MIN_KEY_LENGTH} characters.`);
        document.getElementById(`${formId}-key`)?.focus();
        return;
      }
      if (encryptionKey !== confirmKey) {
        setErrorMessage('The two encryption key fields do not match.');
        document.getElementById(`${formId}-confirm`)?.focus();
        return;
      }
      if (expiryPreset === 'custom') {
        if (!customExpiry) {
          setErrorMessage('Pick an expiration date and time or switch to Never.');
          return;
        }
        expiresAt = resolveExpiryTimestamp(expiryPreset, customExpiry);
        if (!expiresAt || expiresAt <= Date.now()) {
          setErrorMessage('Choose an expiration date in the future.');
          return;
        }
      } else {
        expiresAt = resolveExpiryTimestamp(expiryPreset, customExpiry);
      }
    }

    setErrorMessage('');
    setIsGenerating(true);

    try {
      const encryptedPayload = protectWithKey
        ? await encryptPayload(currentSourceContent, encryptionKey, {
            hint: publicHint,
            expiresAt,
          })
        : currentSourceContent;

      const encodedPayload =
        protectWithKey && useDirectUnlockLink
          ? buildUnlockLink(encryptedPayload, window.location.origin)
          : encryptedPayload;

      const rendered = await buildQrDataUrl(encodedPayload, format, size, appearance);

      setResult({
        sourceContent: currentSourceContent,
        encryptedPayload,
        encodedPayload,
        dataUrl: rendered.dataUrl,
        format,
        size,
        encrypted: protectWithKey,
        directLink: protectWithKey && useDirectUnlockLink,
        errorCorrection: rendered.errorCorrection,
        keySnapshot: protectWithKey ? encryptionKey : '',
        hintSnapshot: protectWithKey ? publicHint.trim() : '',
        expiresAtSnapshot: protectWithKey ? expiresAt : null,
        appearanceKey,
      });
      setCopiedPayload(false);
    } catch (error) {
      setResult(null);
      if (error instanceof CryptoError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(
          protectWithKey
            ? 'This encrypted QR payload is too long. Shorten the text, remove the center icon, or turn off direct unlock link.'
            : 'This content is too long for one QR code. Please shorten it.'
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result.dataUrl;
    link.download = buildDownloadFilename(result.format, result.encrypted);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadKeyCard = () => {
    if (!result || !result.encrypted) return;
    const text = buildKeyCardText({
      key: result.keySnapshot,
      hint: result.hintSnapshot,
      expiresAt: result.expiresAtSnapshot,
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'qr-key-card.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      className="grid items-stretch gap-5 lg:grid-cols-[1.08fr_0.92fr]"
      aria-label="QR code generator"
    >
      {/* Step 1: Content, templates, encryption & styling */}
      <div className="min-w-0 rounded-2xl border border-[#232329] bg-[#0b0b0d] p-6 sm:p-7">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#60a5fa]">Step 1</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.02em] text-white">
              Your content
            </h2>
          </div>
          <span className="text-xs text-[#a1a1aa]">
            {protectWithKey ? 'AES-256-GCM enabled' : 'Standard QR'}
          </span>
        </div>

        {/* QR Template selector */}
        <div
          role="tablist"
          aria-label="QR content template"
          className="mb-5 grid grid-cols-4 gap-1 rounded-xl border border-[#232329] bg-black p-1"
        >
          {TEMPLATE_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={template === item.id}
              onClick={() => {
                setTemplate(item.id);
                setErrorMessage('');
              }}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                template === item.id
                  ? 'bg-[#1f2937] text-white'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <QrTemplateFields
            formId={formId}
            template={template}
            textValue={content}
            onTextChange={(value) => {
              setContent(value);
              if (errorMessage) setErrorMessage('');
            }}
            wifiData={wifiData}
            onWifiChange={(next) => {
              setWifiData(next);
              if (errorMessage) setErrorMessage('');
            }}
            vcardData={vcardData}
            onVCardChange={(next) => {
              setVCardData(next);
              if (errorMessage) setErrorMessage('');
            }}
            emailData={emailData}
            onEmailChange={(next) => {
              setEmailData(next);
              if (errorMessage) setErrorMessage('');
            }}
            hasTextError={Boolean(errorMessage && !currentSourceContent)}
          />

          {/* Optional encryption key section */}
          <div className="mt-6 border-t border-[#1f1f24] pt-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <label
                  htmlFor={`${formId}-protect-switch`}
                  className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-white"
                >
                  <Lock className="h-4 w-4 shrink-0 text-[#60a5fa]" aria-hidden="true" />
                  <span>Protect with encryption key</span>
                </label>
                <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">
                  Optional. If enabled, scanners only see encrypted data until someone enters this key.
                </p>
              </div>
              <button
                id={`${formId}-protect-switch`}
                type="button"
                role="switch"
                aria-checked={protectWithKey}
                onClick={handleToggleProtection}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  protectWithKey ? 'bg-[#2563eb]' : 'bg-[#27272e]'
                }`}
              >
                <span className="sr-only">Protect QR code with encryption key</span>
                <span
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full bg-white transition-transform duration-150 ${
                    protectWithKey ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {protectWithKey && (
              <div className="mt-5 space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label
                      htmlFor={`${formId}-key`}
                      className="text-xs font-semibold text-[#e4e4e7]"
                    >
                      Encryption key
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateKey}
                      className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#60a5fa] transition-colors hover:text-[#93c5fd]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Generate key</span>
                    </button>
                  </div>

                  <div className="relative flex items-center">
                    <input
                      id={`${formId}-key`}
                      type={showKey ? 'text' : 'password'}
                      value={encryptionKey}
                      onChange={(e) => {
                        setEncryptionKey(e.target.value);
                        setCopiedKey(false);
                        if (errorMessage) setErrorMessage('');
                      }}
                      autoComplete="new-password"
                      placeholder="Enter a secret password or key"
                      className="h-11 w-full rounded-[10px] border border-[#32323a] bg-black pl-3.5 pr-20 font-mono text-sm text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                    />
                    <div className="absolute right-1.5 flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(encryptionKey, () => {
                            setCopiedKey(true);
                            window.setTimeout(() => setCopiedKey(false), 1800);
                          })
                        }
                        disabled={!encryptionKey}
                        aria-label="Copy encryption key"
                        title="Copy encryption key"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-[#1a1a22] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {copiedKey ? (
                          <Check className="h-4 w-4 text-[#4ade80]" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowKey((prev) => !prev)}
                        aria-label={showKey ? 'Hide encryption key' : 'Show encryption key'}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-[#1a1a22] hover:text-white"
                      >
                        {showKey ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {encryptionKey.length > 0 && (
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <div className="flex flex-1 gap-1.5" aria-hidden="true">
                        {[1, 2, 3].map((level) => {
                          const active = strength.score >= level;
                          const color =
                            strength.score === 3
                              ? 'bg-[#22c55e]'
                              : strength.score === 2
                                ? 'bg-[#eab308]'
                                : 'bg-[#ef4444]';
                          return (
                            <span
                              key={level}
                              className={`h-1 flex-1 rounded-full ${active ? color : 'bg-[#232329]'}`}
                            />
                          );
                        })}
                      </div>
                      <span
                        className={`shrink-0 text-xs font-medium ${
                          strength.score === 3
                            ? 'text-[#4ade80]'
                            : strength.score === 2
                              ? 'text-[#facc15]'
                              : 'text-[#f87171]'
                        }`}
                      >
                        {strength.label}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={`${formId}-confirm`}
                    className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
                  >
                    Confirm encryption key
                  </label>
                  <input
                    id={`${formId}-confirm`}
                    type={showKey ? 'text' : 'password'}
                    value={confirmKey}
                    onChange={(e) => {
                      setConfirmKey(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    autoComplete="new-password"
                    placeholder="Re-enter your key"
                    className="h-11 w-full rounded-[10px] border border-[#32323a] bg-black px-3.5 font-mono text-sm text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                  />
                </div>

                {/* Public hint + Expiry date */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={`${formId}-hint`}
                      className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
                    >
                      Public hint (optional)
                    </label>
                    <input
                      id={`${formId}-hint`}
                      type="text"
                      maxLength={MAX_HINT_LENGTH}
                      value={publicHint}
                      onChange={(e) => setPublicHint(e.target.value)}
                      placeholder="e.g. Ask Alex"
                      className="h-10 w-full rounded-[10px] border border-[#32323a] bg-black px-3 text-sm text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${formId}-expiry`}
                      className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
                    >
                      Auto-expire (optional)
                    </label>
                    <div className="relative">
                      <select
                        id={`${formId}-expiry`}
                        value={expiryPreset}
                        onChange={(e) => {
                          setExpiryPreset(e.target.value as ExpiryPreset);
                          if (errorMessage) setErrorMessage('');
                        }}
                        className="h-10 w-full appearance-none cursor-pointer rounded-[10px] border border-[#32323a] bg-black pl-3 pr-9 text-sm text-white transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                      >
                        <option value="never">Never</option>
                        <option value="24h">After 24 hours</option>
                        <option value="7d">After 7 days</option>
                        <option value="30d">After 30 days</option>
                        <option value="custom">Custom date</option>
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a1a1aa]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                {expiryPreset === 'custom' && (
                  <div>
                    <label
                      htmlFor={`${formId}-expiry-custom`}
                      className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
                    >
                      Expiration date &amp; time
                    </label>
                    <input
                      id={`${formId}-expiry-custom`}
                      type="datetime-local"
                      value={customExpiry}
                      onChange={(e) => setCustomExpiry(e.target.value)}
                      className="h-10 w-full rounded-[10px] border border-[#32323a] bg-black px-3 text-sm text-white transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#a1a1aa]">
                  <input
                    type="checkbox"
                    checked={useDirectUnlockLink}
                    onChange={(e) => setUseDirectUnlockLink(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#32323a] bg-black accent-[#2563eb]"
                  />
                  <span>
                    <span className="font-medium text-[#e4e4e7]">
                      Encode as direct unlock link
                    </span>{' '}
                    — phone cameras open QR Studio directly to Unlock QR with this locked code loaded (still requires the key).
                  </span>
                </label>

                <p className="flex items-center gap-1.5 text-xs text-[#a1a1aa]">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Save this key safely. Lost keys cannot be recovered.</span>
                </p>
              </div>
            )}
          </div>

          {/* Collapsible Colors & center icon */}
          <AppearancePanel
            formId={formId}
            appearance={appearance}
            onChange={setAppearance}
          />

          <p
            role="alert"
            aria-live="polite"
            className={`mt-4 text-xs leading-relaxed text-[#ff8b96] ${errorMessage ? 'min-h-[18px]' : 'sr-only'}`}
          >
            {errorMessage}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-format`}
                className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
              >
                File format
              </label>
              <div className="relative">
                <select
                  id={`${formId}-format`}
                  value={format}
                  onChange={(e) => setFormat(e.target.value as QrFormat)}
                  className="h-11 w-full appearance-none cursor-pointer rounded-[10px] border border-[#32323a] bg-black pl-3.5 pr-10 text-sm text-white transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                >
                  <option value="png">PNG image</option>
                  <option value="svg">SVG vector</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a1a1aa]"
                  aria-hidden="true"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor={`${formId}-size`}
                className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
              >
                Image size
              </label>
              <div className="relative">
                <select
                  id={`${formId}-size`}
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="h-11 w-full appearance-none cursor-pointer rounded-[10px] border border-[#32323a] bg-black pl-3.5 pr-10 text-sm text-white transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                >
                  {QR_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s} × {s} px
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a1a1aa]"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="mt-6 flex h-12 w-full cursor-pointer items-center justify-between rounded-[10px] bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:cursor-wait disabled:opacity-70"
          >
            <span>
              {isGenerating
                ? 'Encrypting and generating…'
                : protectWithKey
                  ? 'Generate locked QR code'
                  : 'Generate QR code'}
            </span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <p className="mt-4 text-xs leading-relaxed text-[#a1a1aa]">
          Your QR code is created locally on your device. Nothing is uploaded to a server.
        </p>
      </div>

      {/* Step 2: Preview & export */}
      <aside
        className="flex min-w-0 flex-col rounded-2xl border border-[#232329] bg-[#0b0b0d] p-6 sm:p-7"
        aria-label="QR code preview"
      >
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#60a5fa]">Step 2</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.02em] text-white">
              Your QR code
            </h2>
          </div>
          <span className="text-xs text-[#a1a1aa]">
            {result ? (isDirty ? 'Needs update' : 'Generated') : 'Preview'}
          </span>
        </div>

        <div className="flex min-h-[240px] flex-1 items-center justify-center rounded-xl border border-dashed border-[#32323a] bg-[#050506] p-5">
          {result ? (
            <img
              src={result.dataUrl}
              alt={
                result.encrypted
                  ? 'Generated encrypted QR code preview'
                  : 'Generated QR code preview'
              }
              className="aspect-square w-full max-w-[236px] rounded-lg object-contain"
              data-testid="qr-preview-image"
            />
          ) : (
            <div className="max-w-[230px] text-center">
              <div
                aria-hidden="true"
                className="relative mx-auto mb-5 h-[88px] w-[88px] rounded-[14px] border border-[#303038] bg-[#111114]"
              >
                <span className="absolute left-2.5 top-2.5 h-6 w-6 rounded-[3px] border-[5px] border-[#3b82f6] after:absolute after:inset-[3px] after:rounded-[1px] after:bg-[#3b82f6]" />
                <span className="absolute right-2.5 top-2.5 h-6 w-6 rounded-[3px] border-[5px] border-[#3b82f6] after:absolute after:inset-[3px] after:rounded-[1px] after:bg-[#3b82f6]" />
                <span className="absolute bottom-2.5 left-2.5 h-6 w-6 rounded-[3px] border-[5px] border-[#3b82f6] after:absolute after:inset-[3px] after:rounded-[1px] after:bg-[#3b82f6]" />
                <span className="absolute bottom-4 right-[15px] h-[7px] w-[7px] rounded-[1px] bg-[#3b82f6]" />
                <span className="absolute bottom-7 right-[27px] h-[7px] w-[7px] rounded-[1px] bg-[#3b82f6]" />
                <span className="absolute bottom-[34px] right-[14px] h-[7px] w-[7px] rounded-[1px] bg-[#3b82f6]" />
              </div>
              <h3 className="font-display text-sm font-bold text-white">
                Your preview will appear here
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                Choose a template, enter your details, and select Generate QR code.
              </p>
            </div>
          )}
        </div>

        {result && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#a1a1aa]">
              <span className="font-medium text-white">{result.format.toUpperCase()}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {result.size} × {result.size} px
              </span>
              <span aria-hidden="true">·</span>
              <span className={result.encrypted ? 'text-[#60a5fa]' : ''}>
                {result.encrypted
                  ? result.directLink
                    ? 'Key protected · Direct link'
                    : 'Key protected (AES-256-GCM)'
                  : 'Standard'}
              </span>
              <span aria-hidden="true">·</span>
              <span>EC {result.errorCorrection}</span>
            </div>

            {result.encrypted && (result.hintSnapshot || result.expiresAtSnapshot) && (
              <p className="text-center text-xs text-[#a1a1aa]">
                {result.hintSnapshot ? `Hint: ${result.hintSnapshot}` : ''}
                {result.hintSnapshot && result.expiresAtSnapshot ? ' · ' : ''}
                {result.expiresAtSnapshot
                  ? `Expires ${formatExpiryDate(result.expiresAtSnapshot)}`
                  : ''}
              </p>
            )}

            {isDirty && (
              <p className="text-center text-xs text-[#facc15]">
                Content or lock settings changed. Generate again to update this preview.
              </p>
            )}

            {!result.encrypted && (() => {
              const summary = summarizeQrContent(result.sourceContent);
              return (
                <div className="min-w-0 overflow-hidden border-t border-[#1f1f24] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#e4e4e7]">
                      What scanners receive
                    </p>
                    <button
                      type="button"
                      onClick={() => onTestUnlock(result.encodedPayload)}
                      className="cursor-pointer whitespace-nowrap text-xs font-medium text-[#60a5fa] transition-colors hover:text-[#93c5fd]"
                    >
                      Preview decoded view
                    </button>
                  </div>
                  <p
                    data-testid="standard-content-summary"
                    className="mt-2 truncate rounded-lg border border-[#232329] bg-black px-3 py-2 text-xs text-[#a1a1aa]"
                    title={`${summary.label}: ${summary.detail}`}
                  >
                    <span className="font-medium text-white">{summary.label}:</span>{' '}
                    {summary.detail}
                  </p>
                </div>
              );
            })()}

            {result.encrypted && (
              <div className="min-w-0 overflow-hidden border-t border-[#1f1f24] pt-4">
                <p className="text-xs font-medium text-[#e4e4e7]">
                  What scanners see without your key
                </p>
                <p
                  data-testid="encrypted-payload-preview"
                  className="mt-2 w-full truncate rounded-lg border border-[#232329] bg-black px-3 py-2 font-mono text-xs text-[#a1a1aa]"
                  title={result.encodedPayload}
                >
                  {result.encodedPayload}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(result.encodedPayload, () => {
                        setCopiedPayload(true);
                        window.setTimeout(() => setCopiedPayload(false), 1800);
                      })
                    }
                    className="flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#32323a] px-2.5 text-xs font-semibold text-[#e4e4e7] transition-colors hover:border-[#60a5fa] hover:text-white"
                  >
                    {copiedPayload ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#4ade80]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy data</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadKeyCard}
                    className="flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#32323a] px-2.5 text-xs font-semibold text-[#e4e4e7] transition-colors hover:border-[#60a5fa] hover:text-white"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save key card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTestUnlock(result.encodedPayload)}
                    className="flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#32323a] px-2.5 text-xs font-semibold text-[#60a5fa] transition-colors hover:border-[#3b82f6] hover:bg-[#3b82f6]/10"
                  >
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Test unlock</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={!result}
          className="mt-6 flex h-12 w-full cursor-pointer items-center justify-between rounded-[10px] border border-[#3b82f6] bg-transparent px-4 text-sm font-semibold text-[#60a5fa] transition-colors hover:bg-[#3b82f6]/12 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Download QR code</span>
          <Download className="h-4 w-4" aria-hidden="true" />
        </button>

        <p className="mt-3 text-center text-xs text-[#a1a1aa]">
          {result
            ? result.encrypted
              ? 'Save the image and share the encryption key separately.'
              : 'Your QR code is ready to save.'
            : 'Generate a QR code to enable download.'}
        </p>
      </aside>
    </section>
  );
}
