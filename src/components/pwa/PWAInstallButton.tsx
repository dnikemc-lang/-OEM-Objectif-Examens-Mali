import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'dark' }> = ({ variant = 'light' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          variant === 'dark'
            ? 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
            : 'bg-[#F4F1FA] text-[#3B0F70] hover:bg-[#E8E1F5] border border-[#3B0F70]/20'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Installer l’application
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#F4F1FA] text-[#3B0F70] border border-[#3B0F70]/20 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Installer sur iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl border border-[#E5E0F0]">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#130724]">Installer OEM sur iPhone / iPad</h3>
                <button
                  type="button"
                  aria-label="Fermer le guide iOS"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-[#5C5470] hover:text-[#130724]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[#5C5470] leading-relaxed">
                1. Appuyez sur le bouton <strong>Partager</strong> de Safari.<br />
                2. Faites défiler et sélectionnez <strong>Sur l’écran d’accueil</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
