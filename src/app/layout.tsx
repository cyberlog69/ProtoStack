import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ConsoleRail from '@/components/ConsoleRail';
import MotionProvider from '@/components/MotionProvider';
import { ProgressProvider } from '@/context/ProgressContext';
import { ATTACKS } from '@/data/attacks';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Interactive Network & IoT Protocols`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'computer networking',
    'network protocols',
    'OSI model',
    'TCP/IP',
    'IoT protocols',
    'packet visualization',
    'DNS',
    'TCP',
    'MQTT',
    'TLS',
  ],
  authors: [{ name: 'ProtoStack' }],
  creator: SITE_NAME,
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — Interactive Network & IoT Protocols`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: 'summary',
    title: `${SITE_NAME} — Interactive Network & IoT Protocols`,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-console-bg text-console-text antialiased selection:bg-console-lime selection:text-console-bg">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <MotionProvider>
          <ProgressProvider>
            <ConsoleRail />
            <div className="flex min-h-screen flex-col lg:pl-[72px]">
              <Navbar attackCount={ATTACKS.length} />
              <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
                {children}
              </main>
              <Footer />
            </div>
          </ProgressProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
