import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';

export const ConceptMark: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="cm-bg-dark" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#071024" />
        <stop offset="100%" stopColor="#0B193D" />
      </linearGradient>
      <linearGradient id="cm-bg-blue" x1="160" y1="180" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1E3A8A" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="cm-cyan" x1="120" y1="190" x2="380" y2="390" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="55%" stopColor="#38BDF8" />
        <stop offset="100%" stopColor="#0EA5E9" />
      </linearGradient>
      <radialGradient id="cm-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
      </radialGradient>
      <clipPath id="cm-clip">
        <rect width="512" height="512" rx="112" />
      </clipPath>
    </defs>
    <g clipPath="url(#cm-clip)">
      <rect width="512" height="512" fill="url(#cm-bg-dark)" />
      <polygon points="512,0 512,512 0,512" fill="url(#cm-bg-blue)" />
      <circle cx="256" cy="256" r="46" fill="url(#cm-glow)" />
      <path
        d="M362 222C348 168 306 138 256 138C188 138 138 190 138 256"
        stroke="#FFFFFF"
        strokeWidth="34"
        strokeLinecap="round"
      />
      <path
        d="M144 256C144 322 194 374 260 374C308 374 348 346 364 300"
        stroke="url(#cm-cyan)"
        strokeWidth="36"
        strokeLinecap="round"
      />
      <path
        d="M322 214C308 190 284 178 256 178C212 178 182 212 182 256C182 300 212 334 256 334C284 334 308 322 322 298"
        stroke="#38BDF8"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <path
        d="M196 202C186 218 182 236 182 256C182 276 186 294 196 310"
        stroke="#0284C7"
        strokeOpacity="0.45"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <circle cx="256" cy="256" r="18" fill="#FFFFFF" />
    </g>
  </svg>
);

export const BlueprintMark = ConceptMark;
export const KernoMark = ConceptMark;

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
      >
        <Download className="w-4 h-4" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Download className="w-4 h-4" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Install Concept on iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-sm font-medium text-white hover:opacity-90 transition-opacity"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ pendingCount: number }> = ({ pendingCount }) => {
  const isOnline = useOnlineStatus();
  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {!isOnline
          ? `Offline mode · ${pendingCount > 0 ? `${pendingCount} change(s) queued` : 'Cached workspace active'}`
          : `Syncing ${pendingCount} queued change(s)…`}
      </span>
    </div>
  );
};
