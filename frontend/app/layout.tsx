import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/hooks/useAuth";
import { LazyLightCove } from "@/components/LazyLightCove";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ThemeProvider } from "@/components/ThemeProvider";

const THEME_INIT_SCRIPT = `(function(){try{var k="callshield_theme";var s=window.localStorage.getItem(k);var t=(s==="light"||s==="dark")?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.setAttribute("data-theme","dark");}})();`;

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
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] antialiased">
        <a
          href="#main-content"
          className="button-sm sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-[var(--accent-primary-hover)] focus:bg-[var(--surface-card)] focus:px-4 focus:py-2 focus:text-[var(--text-primary)]"
        >
          Skip to main content
        </a>
        <ThemeProvider>
          <LazyLightCove />
          <div className="relative z-10 min-h-screen">
            <AuthProvider>
              <LocaleProvider>{children}</LocaleProvider>
            </AuthProvider>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
