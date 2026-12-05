import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiUrl } from '../lib/api';
import { BrandSettings } from '../types/oem';

interface BrandContextValue {
  brand: BrandSettings;
  loading: boolean;
  refreshBrand: () => Promise<void>;
  getLogoUrl: (surface?: 'main' | 'dark' | 'light') => string | null;
}

const DEFAULT_BRAND: BrandSettings = {
  id: 1,
  platformName: 'OEM — Objectif Examens Mali',
  tagline: "L'évaluation scolaire numérique au service du Mali",
  primaryColor: '#3B0F70',
  secondaryColor: '#5B21B6',
  accentColor: '#D4AF37',
  darkColor: '#130724',
  logoMainAssetId: null,
  logoDarkAssetId: null,
  logoLightAssetId: null,
  faviconAssetId: null,
  allowStudentSelfRecovery: true,
  autosaveIntervalSeconds: 10,
};

const BrandContext = createContext<BrandContextValue>({
  brand: DEFAULT_BRAND,
  loading: true,
  refreshBrand: async () => {},
  getLogoUrl: () => null,
});

export const BrandProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [brand, setBrand] = useState<BrandSettings>(DEFAULT_BRAND);
  const [loading, setLoading] = useState(true);

  const applyThemeVars = useCallback((settings: BrandSettings) => {
    const root = document.documentElement;
    root.style.setProperty('--oem-violet-primary', settings.primaryColor || '#3B0F70');
    root.style.setProperty('--oem-violet-secondary', settings.secondaryColor || '#5B21B6');
    root.style.setProperty('--oem-gold', settings.accentColor || '#D4AF37');
    root.style.setProperty('--oem-violet-dark', settings.darkColor || '#130724');

    if (settings.platformName) {
      document.title = settings.platformName;
    }

    if (settings.faviconAssetId) {
      const href = apiUrl(`/api/media/${settings.faviconAssetId}`);
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = href;
    }
  }, []);

  const refreshBrand = useCallback(async () => {
    try {
      const resp = await fetch(apiUrl('/api/brand'));
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && ct.includes('application/json')) {
        const data = (await resp.json()) as BrandSettings | null;
        if (data) {
          setBrand(data);
          applyThemeVars(data);
        }
      }
    } catch {
      // Keep defaults on static hosting or transient network issues
    } finally {
      setLoading(false);
    }
  }, [applyThemeVars]);

  useEffect(() => {
    refreshBrand();
  }, [refreshBrand]);

  const getLogoUrl = useCallback(
    (surface: 'main' | 'dark' | 'light' = 'main') => {
      const assetId =
        surface === 'dark'
          ? brand.logoDarkAssetId || brand.logoMainAssetId
          : surface === 'light'
          ? brand.logoLightAssetId || brand.logoMainAssetId
          : brand.logoMainAssetId || brand.logoLightAssetId || brand.logoDarkAssetId;
      return assetId ? apiUrl(`/api/media/${assetId}`) : null;
    },
    [brand]
  );

  return (
    <BrandContext.Provider value={{ brand, loading, refreshBrand, getLogoUrl }}>
      {children}
    </BrandContext.Provider>
  );
};

export function useBrand() {
  return useContext(BrandContext);
}

export const BrandLogo: React.FC<{
  surface?: 'main' | 'dark' | 'light';
  className?: string;
  compact?: boolean;
}> = ({ surface = 'light', className = '', compact = false }) => {
  const { brand, getLogoUrl } = useBrand();
  const logoUrl = getLogoUrl(surface);
  const isDarkSurface = surface === 'dark';

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={brand.platformName}
          referrerPolicy="no-referrer"
          className="h-9 w-auto max-w-[140px] object-contain shrink-0"
        />
      ) : (
        <span
          aria-label="Emplacement réservé au logo officiel OEM"
          className={`inline-flex items-center justify-center h-9 px-2.5 rounded-md border border-dashed text-xs font-mono tracking-wider shrink-0 ${
            isDarkSurface
              ? 'border-amber-300/60 bg-white/5 text-amber-200'
              : 'border-[#3B0F70]/30 bg-[#F4F1FA] text-[#3B0F70]'
          }`}
        >
          LOGO OEM
        </span>
      )}
      {!compact && (
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap shrink-0 text-sm sm:text-lg ${
            isDarkSurface ? 'text-white' : 'text-[#130724]'
          }`}
        >
          <span className="sm:hidden">OEM Mali</span>
          <span className="hidden sm:inline">Objectif Examens Mali</span>
        </span>
      )}
    </span>
  );
};
