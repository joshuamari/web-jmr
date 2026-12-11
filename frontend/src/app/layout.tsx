import type { Metadata } from 'next';
import { AppNav } from '@/components/AppNav';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import './globals.css';

export const metadata: Metadata = {
  title: 'Web JMR',
  description: 'Web JMR, including JMC import and reports',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <TooltipProvider delay={400}>
          <AppNav />
          {children}
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
