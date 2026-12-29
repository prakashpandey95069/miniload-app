import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Copy,
  Download,
  PlusSquare,
  QrCode,
  Share,
  Smartphone,
  WifiOff,
  Bell,
  Navigation,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallModal({ isOpen, onClose }) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState(() => {
    if (isIOS) return 'ios';
    if (isAndroid) return 'android';
    return 'qr';
  });
  const [installing, setInstalling] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const appUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://miniload.app/';

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="miniload-install-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14161D] border border-black/10 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-4 border-b border-black/8 dark:border-white/10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="MiniLoad App Icon"
              className="w-12 h-12 rounded-2xl shadow-sm shrink-0 border border-black/10 dark:border-white/15"
            />
            <div className="min-w-0">
              <h2
                id="miniload-install-title"
                className="font-display font-extrabold text-lg text-brand-black leading-tight"
              >
                Get MiniLoad App
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Install on Android &amp; iOS for full-screen native experience
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="p-2 rounded-xl text-muted hover:text-brand-black hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Platform Switcher */}
        <div className="shrink-0 px-5 pt-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-surface-alt">
            {[
              { id: 'android', label: 'Android' },
              { id: 'ios', label: 'iOS / iPhone' },
              { id: 'qr', label: 'Scan QR' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-yellow text-brand-black shadow-xs'
                      : 'text-muted hover:text-brand-black'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto overscroll-contain">
          {isInstalled ? (
            <div className="rounded-2xl bg-success/10 border border-success/30 p-4 text-sm text-brand-black font-medium">
              MiniLoad is already installed and running as an app on this device.
            </div>
          ) : activeTab === 'android' ? (
            <div className="space-y-4">
              {isInstallable ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted leading-relaxed">
                    Your browser supports one-tap installation. Add MiniLoad directly to your Android home screen and app drawer.
                  </p>
                  <button
                    type="button"
                    onClick={handleNativeInstall}
                    disabled={installing}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-brand-yellow text-brand-black font-display font-bold text-sm hover:brightness-95 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {installing ? 'Opening Install Prompt...' : 'Install MiniLoad on Android'}
                  </button>
                </div>
              ) : (
                <ol className="space-y-3 text-sm text-brand-black">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span className="leading-relaxed">
                      Open MiniLoad in <strong>Google Chrome</strong> on your Android phone.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span className="leading-relaxed">
                      Tap the <strong>⋮ menu</strong> in the top-right corner of Chrome.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span className="leading-relaxed">
                      Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) and confirm.
                    </span>
                  </li>
                </ol>
              )}
            </div>
          ) : activeTab === 'ios' ? (
            <div className="space-y-3">
              <p className="text-xs text-muted leading-relaxed">
                Apple iOS installs apps directly via Safari without needing an App Store download:
              </p>
              <ol className="space-y-3.5 text-sm text-brand-black">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="leading-relaxed">
                    Open this page in <strong>Safari</strong> on your iPhone or iPad.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="leading-relaxed">
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-lg bg-surface-alt font-semibold text-xs align-middle whitespace-nowrap">
                      <Share className="w-3.5 h-3.5 shrink-0" />
                      <span>Share</span>
                    </span>{' '}
                    button in the bottom Safari bar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand-yellow text-brand-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="leading-relaxed">
                    Scroll down and tap{' '}
                    <span className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-lg bg-surface-alt font-semibold text-xs align-middle">
                        <PlusSquare className="w-3.5 h-3.5 shrink-0" />
                        <span>Add to Home Screen</span>
                      </span>
                      ,
                    </span>{' '}
                    then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="p-3.5 rounded-2xl bg-white border border-black/10 shadow-xs">
                <QRCodeSVG value={appUrl} size={160} level="M" includeMargin={false} />
              </div>
              <p className="text-xs text-muted max-w-xs">
                Point your Android or iPhone camera at this QR code to open MiniLoad on your phone and install it to your home screen.
              </p>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-black/12 dark:border-white/15 bg-surface-alt text-xs font-semibold text-brand-black hover:brightness-95 transition cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-success" /> Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy App Link
                  </>
                )}
              </button>
            </div>
          )}

          {/* Capabilities Strip */}
          <div className="pt-3 border-t border-black/8 dark:border-white/10 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-surface-alt p-2.5">
              <Navigation className="w-4 h-4 mx-auto text-brand-yellow mb-1" />
              <p className="text-[11px] font-semibold text-brand-black">Live GPS</p>
            </div>
            <div className="rounded-xl bg-surface-alt p-2.5">
              <Bell className="w-4 h-4 mx-auto text-brand-yellow mb-1" />
              <p className="text-[11px] font-semibold text-brand-black">Push Alerts</p>
            </div>
            <div className="rounded-xl bg-surface-alt p-2.5">
              <WifiOff className="w-4 h-4 mx-auto text-brand-yellow mb-1" />
              <p className="text-[11px] font-semibold text-brand-black">Offline Shell</p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function PWAInstallButton({ compact = false }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  // Automatically suppress once running as an installed standalone Android/iOS app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowModal(true);
      }
      return;
    }
    setShowModal(true);
  };

  const label = isInstallable ? 'Install App' : isIOS ? 'Install iOS' : 'Get App';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install MiniLoad on Android or iOS"
        className={`inline-flex items-center gap-1.5 rounded-xl font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-yellow ${
          isInstallable
            ? 'h-9 px-3 bg-brand-yellow text-brand-black text-xs shadow-xs hover:brightness-95'
            : 'h-9 px-2.5 sm:px-3 border border-black/10 dark:border-white/15 bg-surface-alt hover:bg-black/8 dark:hover:bg-white/12 text-brand-black text-xs'
        }`}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : compact ? (
          <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0 text-brand-yellow" aria-hidden="true" />
        )}
        <span className={compact ? 'hidden sm:inline' : 'inline'}>{label}</span>
      </button>

      <PWAInstallModal isOpen={showModal} onClose={() => setShowModal(false)} />
    </>
  );
}
