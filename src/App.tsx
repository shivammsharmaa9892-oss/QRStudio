import { useCallback, useEffect, useState } from 'react';
import { Header, type AppView } from './components/Header';
import { CreateQrView } from './components/CreateQrView';
import { UnlockQrView } from './components/UnlockQrView';
import { HowItWorksSection } from './components/HowItWorksSection';
import { extractPayloadFromTextOrHash, isEncryptedPayload } from './utils/crypto';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('create');
  const [pendingPayload, setPendingPayload] = useState('');

  // Support direct unlock links formatted as #unlock=QRS1:...
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#unlock=')) {
      try {
        const extracted = extractPayloadFromTextOrHash(hash);
        if (isEncryptedPayload(extracted)) {
          setPendingPayload(extracted);
          setActiveView('unlock');
        }
      } catch {
        // Ignore malformed URL hash fragments.
      }
    }
  }, []);

  const handleTestUnlock = useCallback((encryptedPayload: string) => {
    setPendingPayload(encryptedPayload);
    setActiveView('unlock');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleConsumeInitialPayload = useCallback(() => {
    setPendingPayload('');
  }, []);

  return (
    <div id="top" className="min-h-screen bg-black text-white">
      <Header activeView={activeView} onSelectView={setActiveView} />

      <main className="mx-auto w-full max-w-[1080px] px-5 pb-12 pt-8 sm:px-8 sm:pt-10">
        <section className="mx-auto mb-7 max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-[0.14em] text-[#3b82f6]">
            {activeView === 'create' ? 'QR code generator' : 'Encrypted QR reader'}
          </p>
          <h1 className="mt-2 font-display text-[clamp(2rem,4.5vw,3rem)] font-extrabold leading-[1.1] tracking-[-0.04em] text-balance text-white">
            {activeView === 'create' ? (
              <>
                Turn any info into{' '}
                <span className="text-[#3b82f6]">a QR code.</span>
              </>
            ) : (
              <>
                Unlock a protected{' '}
                <span className="text-[#3b82f6]">QR code.</span>
              </>
            )}
          </h1>
          <p className="mx-auto mt-3 max-w-[520px] text-sm leading-relaxed text-[#a1a1aa]">
            {activeView === 'create'
              ? 'Create crisp PNG or SVG QR codes in seconds. Optionally lock sensitive content with an encryption key so nobody can read it without the password.'
              : 'Scan with your camera, upload a QR image, or paste QR text. Standard codes open right away; protected ones unlock only with the right key.'}
          </p>
        </section>

        {activeView === 'create' ? (
          <CreateQrView onTestUnlock={handleTestUnlock} />
        ) : (
          <UnlockQrView
            initialPayload={pendingPayload}
            onConsumeInitialPayload={handleConsumeInitialPayload}
          />
        )}

        <HowItWorksSection />

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-[#1f1f24] pt-7 text-xs text-[#a1a1aa]">
          <span className="font-semibold text-[#e4e4e7]">QR Studio</span>
          <span>Encrypted locally with Web Crypto AES-256-GCM. No data leaves your browser.</span>
        </footer>
      </main>
    </div>
  );
}
