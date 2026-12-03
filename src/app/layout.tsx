import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const interSans = Inter({
  variable: '--font-sans-ui',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-mono-ui',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KINETIC V2',
  description: 'Precision Gym & Nutrition Companion',
  manifest: '/manifest.json',
  applicationName: 'KINETIC V2',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KINETIC',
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

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${interSans.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-[100dvh] bg-[#0A0A0C] text-[#F5F5F7] selection:bg-[#00E5FF]/20 selection:text-[#00E5FF]">
        {children}
      </body>
    </html>
  );
}
