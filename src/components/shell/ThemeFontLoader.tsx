'use client';

import { useEffect } from 'react';

interface OptionalFontDef {
  cssVar: string;
  family: string;
  googleQuery: string;
}

const OPTIONAL_FONTS: Record<string, OptionalFontDef> = {
  barlow: {
    cssVar: '--font-barlow-condensed',
    family: '"Barlow Condensed", var(--font-inter), sans-serif',
    googleQuery: 'Barlow+Condensed:wght@600;700',
  },
  plexMono: {
    cssVar: '--font-plex-mono',
    family: '"IBM Plex Mono", var(--font-jetbrains), monospace',
    googleQuery: 'IBM+Plex+Mono:wght@400;500;600',
  },
  spaceGrotesk: {
    cssVar: '--font-space-grotesk',
    family: '"Space Grotesk", var(--font-inter), sans-serif',
    googleQuery: 'Space+Grotesk:wght@400;500;600;700',
  },
  newsreader: {
    cssVar: '--font-newsreader',
    family: '"Newsreader", Georgia, serif',
    googleQuery: 'Newsreader:wght@500;600;700',
  },
  plusJakarta: {
    cssVar: '--font-plus-jakarta',
    family: '"Plus Jakarta Sans", var(--font-inter), sans-serif',
    googleQuery: 'Plus+Jakarta+Sans:wght@400;500;600;700',
  },
  lora: {
    cssVar: '--font-lora',
    family: '"Lora", Georgia, serif',
    googleQuery: 'Lora:wght@500;600;700',
  },
  chakraPetch: {
    cssVar: '--font-chakra-petch',
    family: '"Chakra Petch", var(--font-inter), sans-serif',
    googleQuery: 'Chakra+Petch:wght@600;700',
  },
  outfit: {
    cssVar: '--font-outfit',
    family: '"Outfit", var(--font-inter), sans-serif',
    googleQuery: 'Outfit:wght@500;600;700',
  },
  syne: {
    cssVar: '--font-syne',
    family: '"Syne", var(--font-inter), sans-serif',
    googleQuery: 'Syne:wght@600;700;800',
  },
};

const THEME_OPTIONAL_FONTS: Record<string, Array<keyof typeof OPTIONAL_FONTS>> = {
  iron: ['barlow', 'plexMono'],
  chalk: ['spaceGrotesk'],
  terminal: ['plexMono'],
  editorial: ['newsreader', 'plexMono'],
  matcha: ['plusJakarta'],
  espresso: ['lora', 'plusJakarta', 'plexMono'],
  volt: ['chakraPetch', 'spaceGrotesk'],
  sunrise: ['outfit'],
  synth: ['syne', 'spaceGrotesk'],
  linen: ['lora', 'plusJakarta'],
  lavender: ['plusJakarta'],
  honey: ['outfit'],
};

function ensureThemeFontsLoaded(theme: string | undefined): void {
  if (!theme || typeof document === 'undefined') return;
  const fontKeys = THEME_OPTIONAL_FONTS[theme];
  if (!fontKeys || fontKeys.length === 0) return;

  for (const key of fontKeys) {
    const def = OPTIONAL_FONTS[key];
    if (!def) continue;
    document.documentElement.style.setProperty(def.cssVar, def.family);

    const linkId = `coach-theme-font-${key}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${def.googleQuery}&display=swap`;
      document.head.appendChild(link);
    }
  }
}

export function ThemeFontLoader() {
  useEffect(() => {
    const html = document.documentElement;
    ensureThemeFontsLoaded(html.dataset.theme);

    const observer = new MutationObserver(() => {
      ensureThemeFontsLoaded(html.dataset.theme);
    });
    observer.observe(html, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return null;
}
