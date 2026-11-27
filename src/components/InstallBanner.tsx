import { useEffect, useState } from 'react';
import { Download, Share, Plus } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in window.navigator &&
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem('munqidh_install_dismissed') === '1'
  );

  useEffect(() => {
    if (isStandalone()) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (isStandalone() || dismissed) return null;

  const show =
    deferredPrompt != null || (isIos() && !isStandalone());
  if (!show) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        localStorage.setItem('munqidh_install_dismissed', '1');
      }
      setDeferredPrompt(null);
    } else {
      setShowIosHint(true);
    }
  };

  return (
    <div className="fixed inset-x-4 bottom-24 z-40 rounded-2xl bg-slate-ink p-4 text-white shadow-lifted animate-toast-in">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden>
            <path
              d="M12 21s-7-4.35-9.33-8.4C.9 9.5 2.15 5.9 5.4 5.1c1.9-.46 3.9.3 5.1 1.9l1.5 2 1.5-2c1.2-1.6 3.2-2.36 5.1-1.9 3.25.8 4.5 4.4 2.73 7.5C19 16.65 12 21 12 21z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold">Install Munqidh on your phone</p>
          {showIosHint ? (
            <p className="mt-1 flex items-center gap-1 text-xs leading-relaxed text-white/80">
              Tap <Share className="inline h-3.5 w-3.5" aria-hidden /> Share, then{' '}
              <Plus className="inline h-3.5 w-3.5" aria-hidden /> Add to Home Screen.
            </p>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-white/80">
              Full screen, offline-ready, one tap from your home screen.
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          onClick={handleInstall}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal py-2.5 text-sm font-bold transition active:scale-[0.98] hover:bg-teal-deep"
        >
          <Download className="h-4 w-4" aria-hidden />
          Install
        </button>
        <button
          onClick={() => {
            localStorage.setItem('munqidh_install_dismissed', '1');
            setDismissed(true);
          }}
          className="rounded-xl px-4 py-2.5 text-sm font-bold text-white/70 transition hover:text-white"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
