import type { Metadata, Viewport } from 'next';
import {
  Barlow_Condensed,
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Newsreader,
  Space_Grotesk,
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

export const metadata: Metadata = {
  title: 'COACH',
  description: 'The no-nonsense gym partner',
  manifest: '/manifest.json',
  applicationName: 'COACH',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'COACH',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0A0A0C',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('coach_theme');if(t==='carbon'||t==='iron'||t==='chalk'||t==='terminal'||t==='editorial'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${interSans.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable} ${barlowCondensed.variable} ${newsreaderSerif.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-[100dvh] bg-canvas text-ink selection:bg-accent/20 selection:text-accent">
        {children}
      </body>
    </html>
  );
}
