import { Lock, Unlock } from 'lucide-react';

export type AppView = 'create' | 'unlock';

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
}

export function Header({ activeView, onSelectView }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1f1f24] bg-black/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('create');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex shrink-0 items-center gap-3 whitespace-nowrap font-display text-[19px] font-extrabold tracking-[-0.03em] text-white"
          aria-label="QR Studio home"
        >
          <span
            aria-hidden="true"
            className="grid h-7 w-7 -rotate-4 grid-cols-2 gap-[3px] rounded-[7px] border-2 border-[#3b82f6] p-1"
          >
            <span className="rounded-[1px] bg-[#3b82f6]" />
            <span className="rounded-[1px] bg-[#3b82f6]/35" />
            <span className="rounded-[1px] bg-[#3b82f6]/55" />
            <span className="rounded-[1px] bg-[#3b82f6]" />
          </span>
          <span>
            QR<span className="font-medium text-[#8e8e99]">Studio</span>
          </span>
        </a>

        <nav className="hidden items-center gap-7 sm:flex" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => onSelectView('create')}
            className={`cursor-pointer whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
              activeView === 'create'
                ? 'text-white underline decoration-[#3b82f6] decoration-2 underline-offset-8'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Create QR
          </button>
          <button
            type="button"
            onClick={() => onSelectView('unlock')}
            className={`cursor-pointer whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
              activeView === 'unlock'
                ? 'text-white underline decoration-[#3b82f6] decoration-2 underline-offset-8'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Scan QR
          </button>
          <a
            href="#how-it-works"
            className="whitespace-nowrap shrink-0 text-sm font-medium text-[#a1a1aa] transition-colors hover:text-white"
          >
            How it works
          </a>
        </nav>

        <button
          type="button"
          onClick={() => onSelectView(activeView === 'create' ? 'unlock' : 'create')}
          className="flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#32323a] bg-[#0b0b0d] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#3b82f6] hover:bg-[#121218] sm:hidden"
        >
          {activeView === 'create' ? (
            <>
              <Unlock className="h-3.5 w-3.5 text-[#60a5fa]" aria-hidden="true" />
              <span>Unlock QR</span>
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5 text-[#60a5fa]" aria-hidden="true" />
              <span>Create QR</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
