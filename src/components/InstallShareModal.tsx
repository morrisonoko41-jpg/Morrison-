import React, { useState } from 'react';
import { Check, Copy, Download, Package, Share2, Smartphone, X } from 'lucide-react';
import { BrandLogo } from './BrandMark.tsx';

interface InstallShareModalProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onClose: () => void;
}

export const InstallShareModal: React.FC<InstallShareModalProps> = ({
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [kitStatus, setKitStatus] = useState('');

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'MORRISONS MOD STORE',
          text: 'Discover. Verify. Download. Free Android APK marketplace.',
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall back to copy
      }
    }
    handleCopy();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadKit = async () => {
    setDownloadingKit(true);
    setKitStatus('');
    try {
      const res = await fetch('/api/export/android-kit');
      if (!res.ok) throw new Error('Could not generate Android packaging kit.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'morrisons-mod-store-android-kit.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setKitStatus('Downloaded morrisons-mod-store-android-kit.zip');
    } catch (err) {
      setKitStatus(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingKit(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Install and share app"
    >
      <div className="w-full md:max-w-lg max-h-[90vh] bg-[#0a0a0a] border-t md:border border-[#262626] rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={28} />
            <h2 className="text-base font-bold text-white">Install &amp; Share</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install and share"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#151515] hover:bg-[#222222] text-white cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Instant Install */}
          <section className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
            <div className="flex items-center gap-2.5 text-white">
              <Smartphone size={18} className="text-[#FFD700] shrink-0" />
              <h3 className="text-sm font-semibold">1. Install directly on Android</h3>
            </div>
            {isInstalled ? (
              <p className="text-xs text-[#FFD700]">App is already installed on this device.</p>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onInstall();
                  if (ok) onClose();
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download size={16} />
                <span>Install MORRISONS MOD STORE</span>
              </button>
            ) : isIOS ? (
              <p className="text-xs text-[#D0D0D0] leading-relaxed">
                In Safari tap the <strong className="text-white">Share</strong> button, then choose <strong className="text-white">Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs text-[#D0D0D0] leading-relaxed">
                Open this published link in <strong className="text-white">Chrome on Android</strong>, tap the menu (<strong className="text-white">⋮</strong>), and tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
              </p>
            )}
          </section>

          {/* Share with friends */}
          <section className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
            <div className="flex items-center gap-2.5 text-white">
              <Share2 size={18} className="text-[#FFD700] shrink-0" />
              <h3 className="text-sm font-semibold">2. Share with friends</h3>
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-black border border-[#262626]">
              <span className="text-xs font-mono text-[#D0D0D0] truncate flex-1">{shareUrl}</span>
              <button
                type="button"
                onClick={handleCopy}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#151515] hover:bg-[#222222] text-[#FFD700] shrink-0 cursor-pointer"
                aria-label="Copy app link"
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleShare}
              className="w-full min-h-[44px] rounded-xl bg-black hover:bg-[#1c1c1c] border border-[#3a3a3a] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Share2 size={15} />
              <span>{copied ? 'Link copied to clipboard' : 'Share Link'}</span>
            </button>
          </section>

          {/* Download Android APK / Play Store Packaging Kit */}
          <section className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
            <div className="flex items-center gap-2.5 text-white">
              <Package size={18} className="text-[#FFD700] shrink-0" />
              <h3 className="text-sm font-semibold">3. Android APK &amp; Play Store Kit</h3>
            </div>
            <p className="text-xs text-[#A0A0A0] leading-relaxed">
              Signed <span className="font-mono text-white">.apk</span> and <span className="font-mono text-white">.aab</span> binaries must be compiled with Android Studio, Bubblewrap, or Capacitor. Download the ready-made kit containing <span className="font-mono text-white">capacitor.config.json</span>, <span className="font-mono text-white">twa-manifest.json</span>, <span className="font-mono text-white">assetlinks.json</span>, launcher icons, and build steps.
            </p>
            <button
              type="button"
              disabled={downloadingKit}
              onClick={handleDownloadKit}
              className="w-full min-h-[46px] rounded-xl bg-[#FFD700] hover:bg-[#f0c800] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download size={16} />
              <span>{downloadingKit ? 'Preparing kit…' : 'Download Android Kit (.zip)'}</span>
            </button>
            {kitStatus && <p className="text-xs text-[#FFD700]">{kitStatus}</p>}
            <p className="text-[11px] text-[#A0A0A0] leading-relaxed pt-2 border-t border-[#262626]">
              Google Play note: Play Store policies generally restrict third-party APK/mod marketplaces from distributing executable APKs directly. Share the signed APK or web link with friends, and review the included Play Store checklist before submitting.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};
