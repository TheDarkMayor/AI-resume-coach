import type { Metadata } from 'next';
import { AuthProvider } from '../context/auth-context';
import QueryProvider from '../providers/query-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI Resume Coach — Optimize Resumes & Tailor Applications',
  description: 'Upload your resume, get detailed AI suggestions, and match keywords against job descriptions to land your next interview.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>
        <QueryProvider>
          <AuthProvider>{children}</AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
