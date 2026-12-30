import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Providers } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ExamPrepOnline — JAMB, WAEC, NECO & POST-UTME preparation', template: '%s · ExamPrepOnline' },
  description: 'Practise, take computer-based tests and learn with teachers for Nigerian examinations.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#10275c' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG">
      <body><Providers><Suspense fallback={null}>{children}</Suspense></Providers></body>
    </html>
  );
}
