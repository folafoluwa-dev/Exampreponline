'use client';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from './ui';
export function Providers({ children }: any) {
  return <ToastProvider><AuthProvider>{children}</AuthProvider></ToastProvider>;
}
