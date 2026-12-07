import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import logo from '../assets/solarji logo.jpeg';

const DISMISS_KEY = 'solarji_pwa_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isStandaloneMode() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function wasRecentlyDismissed() {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(() => wasRecentlyDismissed());

  useEffect(() => {
    if (isStandaloneMode() || dismissed) return undefined;

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Show iOS Add-to-Home-Screen hint on mobile Safari if not installed
    if (isIosDevice() && !isStandaloneMode()) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [dismissed]);

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  if (dismissed || isStandaloneMode() || (!deferredPrompt && !showIosTip)) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-50 bg-white border border-orange-200 rounded-2xl shadow-2xl p-3.5 flex items-center gap-3 no-print">
      <img
        src={logo}
        alt="SolarJi"
        className="w-11 h-11 rounded-xl object-cover border border-orange-300 shrink-0"
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-gray-900 leading-tight">Install SolarJi App</p>
        {deferredPrompt ? (
          <p className="text-xs text-gray-500 mt-0.5">
            Add to your home screen for quick full-screen access.
          </p>
        ) : (
          <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1 flex-wrap">
            Tap <Share className="w-3.5 h-3.5 inline text-orange-500" /> then{' '}
            <strong className="text-gray-700">Add to Home Screen</strong>.
          </p>
        )}
      </div>

      {deferredPrompt && (
        <button
          type="button"
          onClick={handleInstall}
          className="btn-primary py-2 px-3 text-xs shrink-0 gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          Install
        </button>
      )}

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
