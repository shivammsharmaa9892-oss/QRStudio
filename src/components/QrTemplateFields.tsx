import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { MAX_CONTENT_LENGTH } from '../utils/qr';
import type {
  EmailTemplateData,
  QrTemplate,
  VCardTemplateData,
  WifiSecurity,
  WifiTemplateData,
} from '../utils/templates';

interface QrTemplateFieldsProps {
  formId: string;
  template: QrTemplate;
  textValue: string;
  onTextChange: (value: string) => void;
  wifiData: WifiTemplateData;
  onWifiChange: (next: WifiTemplateData) => void;
  vcardData: VCardTemplateData;
  onVCardChange: (next: VCardTemplateData) => void;
  emailData: EmailTemplateData;
  onEmailChange: (next: EmailTemplateData) => void;
  hasTextError: boolean;
}

const inputClass =
  'h-10 w-full rounded-[10px] border border-[#32323a] bg-black px-3 text-sm text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20';

export function QrTemplateFields({
  formId,
  template,
  textValue,
  onTextChange,
  wifiData,
  onWifiChange,
  vcardData,
  onVCardChange,
  emailData,
  onEmailChange,
  hasTextError,
}: QrTemplateFieldsProps) {
  const [showWifiPassword, setShowWifiPassword] = useState(false);

  if (template === 'text') {
    return (
      <div>
        <label
          htmlFor={`${formId}-text`}
          className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
        >
          Text or URL
        </label>
        <textarea
          id={`${formId}-text`}
          rows={4}
          maxLength={MAX_CONTENT_LENGTH}
          value={textValue}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="https://example.com or a private message"
          spellCheck={false}
          aria-invalid={hasTextError}
          className="min-h-[112px] w-full resize-y rounded-[10px] border border-[#32323a] bg-black px-3.5 py-3 text-sm leading-relaxed text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
        />
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#a1a1aa]">
          <span>Enter the link or note you want to turn into a QR code.</span>
          <span className="shrink-0 font-mono tabular-nums">
            {textValue.length} / {MAX_CONTENT_LENGTH}
          </span>
        </div>
      </div>
    );
  }

  if (template === 'wifi') {
    return (
      <div className="space-y-3.5">
        <div>
          <label
            htmlFor={`${formId}-wifi-ssid`}
            className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
          >
            Network name (SSID)
          </label>
          <input
            id={`${formId}-wifi-ssid`}
            type="text"
            value={wifiData.ssid}
            onChange={(e) => onWifiChange({ ...wifiData, ssid: e.target.value })}
            placeholder="StudioNet"
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.2fr_0.8fr]">
          <div>
            <label
              htmlFor={`${formId}-wifi-pass`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Password
            </label>
            <div className="relative flex items-center">
              <input
                id={`${formId}-wifi-pass`}
                type={showWifiPassword ? 'text' : 'password'}
                disabled={wifiData.security === 'nopass'}
                value={wifiData.password}
                onChange={(e) => onWifiChange({ ...wifiData, password: e.target.value })}
                placeholder={wifiData.security === 'nopass' ? 'Open network' : 'Wi-Fi password'}
                className={`${inputClass} pr-10 disabled:opacity-45`}
              />
              <button
                type="button"
                onClick={() => setShowWifiPassword((prev) => !prev)}
                disabled={wifiData.security === 'nopass'}
                aria-label={showWifiPassword ? 'Hide Wi-Fi password' : 'Show Wi-Fi password'}
                className="absolute right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] hover:bg-[#1a1a22] hover:text-white disabled:opacity-40"
              >
                {showWifiPassword ? (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor={`${formId}-wifi-security`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Security
            </label>
            <select
              id={`${formId}-wifi-security`}
              value={wifiData.security}
              onChange={(e) =>
                onWifiChange({ ...wifiData, security: e.target.value as WifiSecurity })
              }
              className={`${inputClass} cursor-pointer`}
            >
              <option value="WPA">WPA / WPA2</option>
              <option value="WEP">WEP</option>
              <option value="nopass">None (open)</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[#a1a1aa]">
          <input
            type="checkbox"
            checked={wifiData.hidden}
            onChange={(e) => onWifiChange({ ...wifiData, hidden: e.target.checked })}
            className="h-4 w-4 rounded border-[#32323a] bg-black accent-[#2563eb]"
          />
          <span>Hidden network</span>
        </label>
      </div>
    );
  }

  if (template === 'vcard') {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-vc-name`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Full name
            </label>
            <input
              id={`${formId}-vc-name`}
              type="text"
              value={vcardData.fullName}
              onChange={(e) => onVCardChange({ ...vcardData, fullName: e.target.value })}
              placeholder="Alex Rivera"
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-vc-org`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Organization
            </label>
            <input
              id={`${formId}-vc-org`}
              type="text"
              value={vcardData.organization}
              onChange={(e) => onVCardChange({ ...vcardData, organization: e.target.value })}
              placeholder="Studio Inc."
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-vc-phone`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Phone
            </label>
            <input
              id={`${formId}-vc-phone`}
              type="tel"
              value={vcardData.phone}
              onChange={(e) => onVCardChange({ ...vcardData, phone: e.target.value })}
              placeholder="+1 555 0100"
              className={inputClass}
            />
          </div>
          <div>
            <label
              htmlFor={`${formId}-vc-email`}
              className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
            >
              Email
            </label>
            <input
              id={`${formId}-vc-email`}
              type="email"
              value={vcardData.email}
              onChange={(e) => onVCardChange({ ...vcardData, email: e.target.value })}
              placeholder="alex@example.com"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`${formId}-vc-url`}
            className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
          >
            Website
          </label>
          <input
            id={`${formId}-vc-url`}
            type="url"
            value={vcardData.website}
            onChange={(e) => onVCardChange({ ...vcardData, website: e.target.value })}
            placeholder="https://example.com"
            className={inputClass}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor={`${formId}-email-to`}
          className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
        >
          Recipient email
        </label>
        <input
          id={`${formId}-email-to`}
          type="email"
          value={emailData.to}
          onChange={(e) => onEmailChange({ ...emailData, to: e.target.value })}
          placeholder="hello@example.com"
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor={`${formId}-email-subject`}
          className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
        >
          Subject
        </label>
        <input
          id={`${formId}-email-subject`}
          type="text"
          value={emailData.subject}
          onChange={(e) => onEmailChange({ ...emailData, subject: e.target.value })}
          placeholder="Quick question"
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor={`${formId}-email-body`}
          className="mb-1.5 block text-xs font-semibold text-[#e4e4e7]"
        >
          Message
        </label>
        <textarea
          id={`${formId}-email-body`}
          rows={3}
          value={emailData.body}
          onChange={(e) => onEmailChange({ ...emailData, body: e.target.value })}
          placeholder="Write your email message..."
          className="min-h-[84px] w-full resize-y rounded-[10px] border border-[#32323a] bg-black px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
        />
      </div>
    </div>
  );
}
