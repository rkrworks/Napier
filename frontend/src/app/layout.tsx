import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { withBasePath } from "@/lib/basePath";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-body",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1016" },
  ],
};

export const metadata: Metadata = {
  title: "NAPIER · National Airfare Price Index & Route Telemetry",
  description:
    "Live one-way Indian airfare quotes aligned with Google Flights, Jevons price index tracking, corridor watchlists, and demand forecasts.",
  manifest: withBasePath("/manifest.webmanifest"),
  icons: {
    icon: withBasePath("/icons/icon-192.svg"),
    apple: withBasePath("/icons/icon-192.svg"),
  },
};

const themeInitScript = `try{
  var s = localStorage.getItem("napier-theme");
  var m = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  var t = (s === "light" || s === "dark") ? s : (m ? "dark" : "light");
  var r = document.documentElement;
  r.classList.toggle("dark", t === "dark");
  r.setAttribute("data-theme", t);
}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:px-4 focus:py-2 type-14 font-semibold"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-ink)",
          }}
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
