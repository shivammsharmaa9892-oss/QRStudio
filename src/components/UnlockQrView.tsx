import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Info,
  Lock,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  CryptoError,
  decryptPayload,
  formatExpiryDate,
  inspectEncryptedPayload,
  isEncryptedPayload,
} from '../utils/crypto';
import { decodeQrFromFile } from '../utils/qr';
import { formatParsedContentForCopy, parseQrContent } from '../utils/templates';
import { CameraScanner } from './CameraScanner';
import { DecodedContentCard, DecodedPrimaryAction } from './DecodedContentCard';

interface UnlockQrViewProps {
  initialPayload: string;
  onConsumeInitialPayload: () => void;
}

export function UnlockQrView({
  initialPayload,
  onConsumeInitialPayload,
}: UnlockQrViewProps) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [payloadInput, setPayloadInput] = useState(initialPayload);
  const [encryptionKey, setEncryptionKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isDecodingImage, setIsDecodingImage] = useState(false);
  const [imageNotice, setImageNotice] = useState('');

  const [isUnlocking, setIsUnlocking] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [unlockedText, setUnlockedText] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialPayload) {
      setPayloadInput(initialPayload);
      setUnlockedText(null);
      setShowRaw(false);
      setErrorMessage('');
      setImageNotice('');
      onConsumeInitialPayload();
    }
  }, [initialPayload, onConsumeInitialPayload]);

  const trimmedInput = payloadInput.trim();
  const inputIsEncrypted = trimmedInput ? isEncryptedPayload(trimmedInput) : false;

  const inspectedMeta = useMemo(
    () => (inputIsEncrypted ? inspectEncryptedPayload(trimmedInput) : null),
    [inputIsEncrypted, trimmedInput]
  );

  // If the scanned/uploaded/pasted QR is NOT encrypted, show its formatted content immediately!
  const displayedText = unlockedText !== null
    ? unlockedText
    : trimmedInput && !inputIsEncrypted
      ? trimmedInput
      : null;

  const parsedDisplayed = useMemo(
    () => (displayedText !== null ? parseQrContent(displayedText) : null),
    [displayedText]
  );

  const hasSecondaryAction = Boolean(
    parsedDisplayed &&
      (parsedDisplayed.type === 'url' ||
        parsedDisplayed.type === 'email' ||
        parsedDisplayed.type === 'vcard')
  );

  const handleDecodedPayload = (decoded: string, sourceLabel: string) => {
    setPayloadInput(decoded);
    setUnlockedText(null);
    setShowRaw(false);
    setErrorMessage('');
    setCopied(false);
    if (isEncryptedPayload(decoded)) {
      setImageNotice(`Encrypted QR code loaded from ${sourceLabel}. Enter the encryption key below.`);
    } else {
      setImageNotice(
        `Standard QR code loaded from ${sourceLabel}. No key needed—its readable content is shown on the right.`
      );
    }
  };

  const processQrImage = async (file: File) => {
    setErrorMessage('');
    setImageNotice('');
    setIsDecodingImage(true);
    try {
      const decoded = await decodeQrFromFile(file);
      handleDecodedPayload(decoded, 'image');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not read a QR code from that image.'
      );
    } finally {
      setIsDecodingImage(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processQrImage(file);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trimmedInput) {
      setErrorMessage('Scan a QR code, upload an image, or paste the QR text.');
      document.getElementById(`${formId}-payload`)?.focus();
      return;
    }
    if (!inputIsEncrypted) {
      setErrorMessage('');
      return;
    }
    if (!encryptionKey) {
      setErrorMessage('Enter the encryption key to unlock this QR code.');
      document.getElementById(`${formId}-unlock-key`)?.focus();
      return;
    }

    setErrorMessage('');
    setIsUnlocking(true);
    try {
      const { plaintext } = await decryptPayload(trimmedInput, encryptionKey);
      setUnlockedText(plaintext);
      setShowRaw(false);
      setCopied(false);
    } catch (error) {
      setUnlockedText(null);
      if (error instanceof CryptoError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not unlock this QR code. Check the data and key.');
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleCopy = async () => {
    if (!parsedDisplayed) return;
    const textToCopy = showRaw
      ? parsedDisplayed.raw
      : formatParsedContentForCopy(parsedDisplayed);
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMessage('Could not copy automatically. Select the revealed text and copy manually.');
    }
  };

  const handleLockAgain = () => {
    setUnlockedText(null);
    setEncryptionKey('');
    setShowRaw(false);
    setCopied(false);
    setErrorMessage('');
  };

  const handleClear = () => {
    setPayloadInput('');
    setUnlockedText(null);
    setEncryptionKey('');
    setShowRaw(false);
    setImageNotice('');
    setErrorMessage('');
    setCopied(false);
  };

  return (
    <section
      className="grid items-stretch gap-5 lg:grid-cols-[1.08fr_0.92fr]"
      aria-label="Scan and unlock QR code"
    >
      {/* Step 1: Scan/Upload/Paste QR data */}
      <div className="min-w-0 rounded-2xl border border-[#232329] bg-[#0b0b0d] p-6 sm:p-7">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#60a5fa]">Step 1</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.02em] text-white">
              QR code input
            </h2>
          </div>
          <span className="text-xs text-[#a1a1aa]">
            {trimmedInput
              ? inputIsEncrypted
                ? 'Locked QR'
                : 'Standard QR'
              : 'Read locally'}
          </span>
        </div>

        {/* Camera scanner + image upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mb-5 rounded-xl border border-dashed p-5 text-center transition-colors ${
            isDragging
              ? 'border-[#3b82f6] bg-[#3b82f6]/10'
              : 'border-[#32323a] bg-[#050506]'
          }`}
        >
          <div className="space-y-3">
            <CameraScanner
              onDetected={(decoded) => handleDecodedPayload(decoded, 'camera')}
              onError={(msg) => setErrorMessage(msg)}
            />

            <div className="flex items-center gap-3 text-xs text-[#71717a]">
              <span className="h-px flex-1 bg-[#232329]" />
              <span>or</span>
              <span className="h-px flex-1 bg-[#232329]" />
            </div>

            <div className="flex flex-col items-center">
              <p className="text-xs text-[#a1a1aa]">
                {isDecodingImage
                  ? 'Reading QR code image…'
                  : 'Drop a PNG, JPG, or SVG image here, or choose a file.'}
              </p>
              <input
                ref={fileInputRef}
                id={`${formId}-file`}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void processQrImage(file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isDecodingImage}
                className="mt-2.5 flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#32323a] bg-[#121216] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#3b82f6]"
              >
                <Upload className="h-3.5 w-3.5 text-[#60a5fa]" aria-hidden="true" />
                <span>Choose image</span>
              </button>
            </div>
          </div>

          {imageNotice && (
            <p className="mt-3 text-xs text-[#60a5fa]">{imageNotice}</p>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label
              htmlFor={`${formId}-payload`}
              className="text-xs font-semibold text-[#e4e4e7]"
            >
              Or paste scanned text / unlock link
            </label>
            {payloadInput && (
              <button
                type="button"
                onClick={handleClear}
                className="cursor-pointer text-xs text-[#a1a1aa] transition-colors hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            id={`${formId}-payload`}
            rows={3}
            value={payloadInput}
            onChange={(e) => {
              setPayloadInput(e.target.value);
              setUnlockedText(null);
              setShowRaw(false);
              setImageNotice('');
              if (errorMessage) setErrorMessage('');
            }}
            placeholder="Paste scanned QR text, QRS1:/QRS2: data, or an unlock link"
            spellCheck={false}
            className="min-h-[88px] w-full resize-y rounded-[10px] border border-[#32323a] bg-black px-3.5 py-3 font-mono text-xs leading-relaxed text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
          />

          {/* Only show Encryption Key field & Unlock CTA when input is empty or encrypted */}
          {(!trimmedInput || inputIsEncrypted) && (
            <>
              {inspectedMeta && (inspectedMeta.hint || inspectedMeta.expiresAt) && (
                <div className="mt-3 space-y-1.5 border-t border-[#1f1f24] pt-3 text-xs">
                  {inspectedMeta.hint && (
                    <p className="flex items-center gap-2 text-[#e4e4e7]">
                      <Info className="h-3.5 w-3.5 shrink-0 text-[#60a5fa]" aria-hidden="true" />
                      <span>
                        <span className="text-[#a1a1aa]">Hint:</span> {inspectedMeta.hint}
                      </span>
                    </p>
                  )}
                  {inspectedMeta.expiresAt && (
                    <p
                      className={`flex items-center gap-2 ${
                        inspectedMeta.isExpired ? 'text-[#ff8b96]' : 'text-[#a1a1aa]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {inspectedMeta.isExpired
                          ? `Expired on ${formatExpiryDate(inspectedMeta.expiresAt)}`
                          : `Expires on ${formatExpiryDate(inspectedMeta.expiresAt)}`}
                      </span>
                    </p>
                  )}
                </div>
              )}

              <div className="mt-5">
                <label
                  htmlFor={`${formId}-unlock-key`}
                  className="mb-2 block text-xs font-semibold text-[#e4e4e7]"
                >
                  Encryption key
                </label>
                <div className="relative flex items-center">
                  <input
                    id={`${formId}-unlock-key`}
                    type={showKey ? 'text' : 'password'}
                    value={encryptionKey}
                    onChange={(e) => {
                      setEncryptionKey(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    autoComplete="off"
                    placeholder="Enter the key used to lock this QR code"
                    className="h-11 w-full rounded-[10px] border border-[#32323a] bg-black pl-3.5 pr-11 font-mono text-sm text-white placeholder-[#71717a] transition-colors focus:border-[#3b82f6] focus:outline-none focus:ring-3 focus:ring-[#3b82f6]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Hide encryption key' : 'Show encryption key'}
                    className="absolute right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] transition-colors hover:bg-[#1a1a22] hover:text-white"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <p
                role="alert"
                aria-live="polite"
                className={`mt-4 text-xs leading-relaxed text-[#ff8b96] ${errorMessage ? 'min-h-[18px]' : 'sr-only'}`}
              >
                {errorMessage}
              </p>

              <button
                type="submit"
                disabled={isUnlocking || Boolean(inspectedMeta?.isExpired)}
                className="mt-6 flex h-12 w-full cursor-pointer items-center justify-between rounded-[10px] bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span>
                  {inspectedMeta?.isExpired
                    ? 'QR code expired'
                    : isUnlocking
                      ? 'Unlocking…'
                      : 'Unlock content'}
                </span>
                <Unlock className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}

          {trimmedInput && !inputIsEncrypted && (
            <p className="mt-4 flex items-center gap-2 text-xs text-[#a1a1aa]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#60a5fa]" aria-hidden="true" />
              <span>This QR code is not password-protected, so it decoded automatically.</span>
            </p>
          )}
        </form>

        <p className="mt-4 text-xs leading-relaxed text-[#a1a1aa]">
          Reading and decryption run entirely in your browser. Nothing leaves your device.
        </p>
      </div>

      {/* Step 2: Formatted decoded / unlocked content */}
      <aside
        className="flex min-w-0 flex-col rounded-2xl border border-[#232329] bg-[#0b0b0d] p-6 sm:p-7"
        aria-label="Decoded content"
      >
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#60a5fa]">Step 2</p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.02em] text-white">
              Decoded content
            </h2>
          </div>
          <span className="text-xs text-[#a1a1aa]">
            {unlockedText !== null
              ? 'Verified'
              : inspectedMeta?.isExpired
                ? 'Expired'
                : parsedDisplayed
                  ? 'Unencrypted'
                  : inputIsEncrypted
                    ? 'Locked'
                    : 'Waiting'}
          </span>
        </div>

        <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#32323a] bg-[#050506] p-6">
          {parsedDisplayed ? (
            <div className="w-full space-y-4">
              {unlockedText !== null ? (
                <div className="flex items-center gap-2 text-xs font-medium text-[#4ade80]">
                  <Unlock className="h-4 w-4" aria-hidden="true" />
                  <span>Key verified · Content unlocked</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-[#60a5fa]">
                  <Info className="h-4 w-4" aria-hidden="true" />
                  <span>Standard QR · Ready to use</span>
                </div>
              )}
              <DecodedContentCard
                parsed={parsedDisplayed}
                showRaw={showRaw}
                onToggleRaw={() => setShowRaw((prev) => !prev)}
              />
            </div>
          ) : inspectedMeta?.isExpired ? (
            <div className="max-w-[260px] text-center">
              <div
                aria-hidden="true"
                className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#3a2628] bg-[#1a1012]"
              >
                <Clock className="h-7 w-7 text-[#ff8b96]" />
              </div>
              <h3 className="font-display text-sm font-bold text-white">
                This QR code has expired
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                It stopped unlocking on {formatExpiryDate(inspectedMeta.expiresAt!)}.
              </p>
            </div>
          ) : inputIsEncrypted ? (
            <div className="max-w-[240px] text-center">
              <div
                aria-hidden="true"
                className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#303038] bg-[#111114]"
              >
                <Lock className="h-7 w-7 text-[#3b82f6]" />
              </div>
              <h3 className="font-display text-sm font-bold text-white">
                Waiting for the right key
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                Enter the encryption key on the left to reveal the protected content.
              </p>
            </div>
          ) : (
            <div className="max-w-[240px] text-center">
              <div
                aria-hidden="true"
                className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#303038] bg-[#111114]"
              >
                <Lock className="h-7 w-7 text-[#3b82f6]" />
              </div>
              <h3 className="font-display text-sm font-bold text-white">
                Ready to read a QR code
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                Scan with your camera, upload a QR image, or paste QR text. Standard codes open right away; locked ones ask for the key.
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 space-y-3">
          <div className={`grid gap-3 ${hasSecondaryAction ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!parsedDisplayed}
              className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#3b82f6] bg-transparent px-4 text-sm font-semibold text-[#60a5fa] transition-colors hover:bg-[#3b82f6]/12 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#4ade80]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy content</span>
                </>
              )}
            </button>

            {parsedDisplayed && <DecodedPrimaryAction parsed={parsedDisplayed} />}
          </div>

          {unlockedText !== null && (
            <button
              type="button"
              onClick={handleLockAgain}
              className="w-full cursor-pointer py-2 text-center text-xs font-medium text-[#a1a1aa] transition-colors hover:text-white"
            >
              Lock again and clear key
            </button>
          )}
        </div>
      </aside>
    </section>
  );
}
