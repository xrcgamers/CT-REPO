import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Caretake Staff',
  description:
    'Caretake manager and administrator operations',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
