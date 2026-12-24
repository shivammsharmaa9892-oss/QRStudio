import { useRef, useState } from 'react';
import { ChevronDown, Lock, Palette, Upload, X } from 'lucide-react';
import {
  DEFAULT_QR_APPEARANCE,
  checkQrScannability,
  type QrAppearance,
  type QrCenterBadge,
} from '../utils/qr';

interface AppearancePanelProps {
  formId: string;
  appearance: QrAppearance;
  onChange: (next: QrAppearance) => void;
}

const FG_PRESETS = ['#000000', '#1d4ed8', '#0f172a', '#14532d', '#7f1d1d'];
const BG_PRESETS = ['#ffffff', '#f4f4f5', '#eff6ff', '#fefce8'];

export function AppearancePanel({ formId, appearance, onChange }: AppearancePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');

  const scannability = checkQrScannability(appearance.fgColor, appearance.bgColor);
  const hasCustom =
    appearance.fgColor.toLowerCase() !== DEFAULT_QR_APPEARANCE.fgColor ||
    appearance.bgColor.toLowerCase() !== DEFAULT_QR_APPEARANCE.bgColor ||
    appearance.centerBadge !== 'none';

  const handleLogoFile = (file: File) => {
    setLogoError('');
    if (!file.type.startsWith('image/')) {
      setLogoError('Choose a PNG, JPG, SVG, or WebP image.');
      return;
    }
    if (file.size > 1_500_000) {
      setLogoError('Keep the center logo under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({
          ...appearance,
          centerBadge: 'logo',
          logoDataUrl: reader.result,
        });
      }
    };
    reader.onerror = () => setLogoError('Could not read that logo file.');
    reader.readAsDataURL(file);
  };

  const setBadge = (badge: QrCenterBadge) => {
    if (badge === 'logo' && !appearance.logoDataUrl) {
      logoInputRef.current?.click();
      return;
    }
    onChange({ ...appearance, centerBadge: badge });
  };

  return (
    <div className="mt-5 border-t border-[#1f1f24] pt-4">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-white">
          <Palette className="h-4 w-4 text-[#60a5fa]" aria-hidden="true" />
          <span>Colors &amp; center icon</span>
          {hasCustom && (
            <span className="text-xs font-normal text-[#60a5fa]">· Customized</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#a1a1aa] transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Foreground color */}
            <div>
              <label
                htmlFor={`${formId}-fg`}
                className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
              >
                QR pattern color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={`${formId}-fg`}
                  type="color"
                  value={appearance.fgColor}
                  onChange={(e) => onChange({ ...appearance, fgColor: e.target.value })}
                  className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-[#32323a] bg-black p-0.5"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {FG_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChange({ ...appearance, fgColor: color })}
                      aria-label={`Set QR pattern color to ${color}`}
                      className={`h-6 w-6 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                        appearance.fgColor.toLowerCase() === color
                          ? 'border-[#60a5fa] ring-2 ring-[#3b82f6]/40'
                          : 'border-[#3a3a44]'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Background color */}
            <div>
              <label
                htmlFor={`${formId}-bg`}
                className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
              >
                Background color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={`${formId}-bg`}
                  type="color"
                  value={appearance.bgColor}
                  onChange={(e) => onChange({ ...appearance, bgColor: e.target.value })}
                  className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-[#32323a] bg-black p-0.5"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {BG_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => onChange({ ...appearance, bgColor: color })}
                      aria-label={`Set background color to ${color}`}
                      className={`h-6 w-6 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                        appearance.bgColor.toLowerCase() === color
                          ? 'border-[#60a5fa] ring-2 ring-[#3b82f6]/40'
                          : 'border-[#3a3a44]'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {scannability.warning && (
            <p className="text-xs leading-relaxed text-[#facc15]">
              {scannability.warning}
            </p>
          )}

          {/* Center badge */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#e4e4e7]">Center icon</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBadge('none')}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  appearance.centerBadge === 'none'
                    ? 'border-[#3b82f6] bg-[#2563eb]/20 text-white'
                    : 'border-[#32323a] text-[#a1a1aa] hover:text-white'
                }`}
              >
                None
              </button>
              <button
                type="button"
                onClick={() => setBadge('lock')}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  appearance.centerBadge === 'lock'
                    ? 'border-[#3b82f6] bg-[#2563eb]/20 text-white'
                    : 'border-[#32323a] text-[#a1a1aa] hover:text-white'
                }`}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lock badge</span>
              </button>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  appearance.centerBadge === 'logo'
                    ? 'border-[#3b82f6] bg-[#2563eb]/20 text-white'
                    : 'border-[#32323a] text-[#a1a1aa] hover:text-white'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{appearance.logoDataUrl ? 'Change logo' : 'Upload logo'}</span>
              </button>
              {appearance.logoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...appearance,
                      centerBadge: 'none',
                      logoDataUrl: null,
                    })
                  }
                  aria-label="Remove uploaded logo"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] hover:bg-[#1a1a22] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoFile(file);
                  e.target.value = '';
                }}
              />
            </div>
            {logoError && (
              <p className="mt-2 text-xs text-[#ff8b96]">{logoError}</p>
            )}
            <p className="mt-2 text-xs text-[#a1a1aa]">
              Adding a center icon automatically uses higher error correction so cameras can still scan reliably.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
