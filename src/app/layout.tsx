import type { Metadata, Viewport } from 'next';
import {
  Barlow_Condensed,
  Chakra_Petch,
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Lora,
  Newsreader,
  Outfit,
  Plus_Jakarta_Sans,
  Space_Grotesk,
  Syne,
} from 'next/font/google';
import './globals.css';

const interSans = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains',
  subsets: ['latin'],
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
  display: 'swap',
});

const barlowCondensed = Barlow_Condensed({
  variable: '--font-barlow-condensed',
  weight: ['600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const newsreaderSerif = Newsreader({
  variable: '--font-newsreader',
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: '--font-plex-mono',
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const loraSerif = Lora({
  variable: '--font-lora',
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const chakraPetch = Chakra_Petch({
  variable: '--font-chakra-petch',
  weight: ['600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const outfitSans = Outfit({
  variable: '--font-outfit',
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
});

const syneDisplay = Syne({
  variable: '--font-syne',
  weight: ['600', '700', '800'],
  subsets: ['latin'],
  display: 'swap',
});

import { InstallPromptModal } from '@/components/pwa/InstallPromptModal';
import { ServiceWorkerRegistrar } from '@/components/pwa/ServiceWorkerRegistrar';

const IOS_SPLASH_VIEWPORTS = [
  { slug: 'iphone-16-pro-max', width: 440, height: 956, ratio: 3 },
  { slug: 'iphone-16-pro', width: 402, height: 874, ratio: 3 },
  { slug: 'iphone-15-pro-max', width: 430, height: 932, ratio: 3 },
  { slug: 'iphone-15-pro', width: 393, height: 852, ratio: 3 },
  { slug: 'iphone-14-plus', width: 428, height: 926, ratio: 3 },
  { slug: 'iphone-14', width: 390, height: 844, ratio: 3 },
  { slug: 'iphone-13-mini', width: 375, height: 812, ratio: 3 },
  { slug: 'iphone-se', width: 375, height: 667, ratio: 2 },
] as const;

const APPLE_STARTUP_IMAGES = IOS_SPLASH_VIEWPORTS.flatMap((vp) => [
  {
    url: `/splash/${vp.slug}-light.png`,
    media: `(prefers-color-scheme: light) and (device-width: ${vp.width}px) and (device-height: ${vp.height}px) and (-webkit-device-pixel-ratio: ${vp.ratio}) and (orientation: portrait)`,
  },
  {
    url: `/splash/${vp.slug}-dark.png`,
    media: `(prefers-color-scheme: dark) and (device-width: ${vp.width}px) and (device-height: ${vp.height}px) and (-webkit-device-pixel-ratio: ${vp.ratio}) and (orientation: portrait)`,
  },
]);

export const metadata: Metadata = {
  title: 'COACH',
  description: 'The no-nonsense gym partner',
  manifest: '/manifest.json',
  applicationName: 'COACH',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'COACH',
    startupImage: APPLE_STARTUP_IMAGES,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico?v=8', sizes: 'any' },
      { url: '/icons/icon-192.png?v=8', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=8', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon.ico?v=8'],
    apple: [{ url: '/icons/apple-touch-icon.png?v=8', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F5F2' },
    { media: '(prefers-color-scheme: dark)', color: '#111214' },
  ],
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('coach_theme');if(t==='stone_slate'){t='stone';localStorage.setItem('coach_theme','stone');}if(t==='stone'||t==='carbon'||t==='iron'||t==='chalk'||t==='terminal'||t==='editorial'||t==='matcha'||t==='linen'||t==='lavender'||t==='honey'||t==='espresso'||t==='volt'||t==='sunrise'||t==='synth'){document.documentElement.dataset.theme=t;}else{document.documentElement.dataset.theme='stone';}var m=localStorage.getItem('coach_color_mode');if(m==='light'||m==='dark'){document.documentElement.dataset.colorMode=m;}else{var d=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.colorMode=d?'dark':'light';}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${interSans.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable} ${barlowCondensed.variable} ${newsreaderSerif.variable} ${ibmPlexMono.variable} ${plusJakartaSans.variable} ${loraSerif.variable} ${chakraPetch.variable} ${outfitSans.variable} ${syneDisplay.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-[100dvh] bg-canvas text-ink selection:bg-accent/20 selection:text-accent">
        <ServiceWorkerRegistrar />
        <InstallPromptModal />
        {children}
      </body>
    </html>
  );
}
