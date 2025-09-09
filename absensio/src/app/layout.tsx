import type { Metadata } from "next";
// Temporarily disabled Google Fonts due to Turbopack issue
// import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppCacheProvider } from '@/lib/contexts/app-cache-context';

export const metadata: Metadata = {
  title: "Absensio - Leave Management System",
  description: "Modern attendance and leave management system for Bulgarian companies",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <AppCacheProvider>
          {children}
        </AppCacheProvider>
      </body>
    </html>
  );
}
