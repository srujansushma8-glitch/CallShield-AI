import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/hooks/useAuth";
import { LocaleProvider } from "@/components/LocaleProvider";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: "CALLSHIELD AI | Trust the person, not just the voice.",
    template: "%s | CALLSHIELD AI",
  },
  description:
    "Verify suspicious requests, analyze scam signals, and prepare your family for synthetic voice impersonation attacks.",
  openGraph: {
    title: "CALLSHIELD AI | Trust the person, not just the voice.",
    description:
      "Verify suspicious requests, analyze scam signals, and prepare your family for synthetic voice impersonation attacks.",
    type: "website",
    siteName: "CALLSHIELD AI",
    images: ["/og-image.svg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "CALLSHIELD AI | Trust the person, not just the voice.",
    description:
      "Verify suspicious requests, analyze scam signals, and prepare your family for synthetic voice impersonation attacks.",
    images: ["/og-image.svg"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-[#000000] text-[#FFFFFF] antialiased">
        <a
          href="#main-content"
          className="button-sm sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-[#3B82F6] focus:bg-[#181818] focus:px-4 focus:py-2 focus:text-[#FFFFFF]"
        >
          Skip to main content
        </a>
        <AuthProvider>
          <LocaleProvider>{children}</LocaleProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
