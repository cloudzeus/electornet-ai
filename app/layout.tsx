import type { Metadata, Viewport } from "next";
import { Manrope, GFS_Didot, Roboto_Slab, Fira_Sans_Condensed, Syne, Ubuntu, Comfortaa, JetBrains_Mono } from "next/font/google";
import { DeviceProvider } from "@/components/fluid/DeviceProvider";
import { getDevice } from "@/lib/device";
import { getPublicSettings } from "@/lib/settings/store";
import { Analytics } from "@/components/site/Analytics";
import { cleanAnalyticsIds } from "@/lib/security/analytics-ids";
import { headers } from "next/headers";
import { BASE_SEO } from "@/lib/seo/pages";
import { NonceProvider } from "@/components/ui/SxStyleTag";
import "./globals.css";

// Brand typeface "Euronics" is proprietary. Manrope (variable, Greek +
// Latin from ONE family) replaces the Poppins+Manrope pair: mixing two
// families per glyph gave Greek text different weights and metrics.
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["greek", "latin"],
  display: "swap",
});
// Πρόσθετες γραμματοσειρές ΜΟΝΟ για τον ελεύθερο καμβά του hero (κείμενα πάνω σε slides) — όχι για το υπόλοιπο site.
// Επιλεγμένες από τη λίστα του next/font που όντως υποστηρίζει ελληνικά (greek subset) — ελέγχθηκε στο font-data.json.
const gfsDidot = GFS_Didot({ variable: "--font-gfs-didot", subsets: ["greek", "latin"], weight: "400", display: "swap" });
const robotoSlab = Roboto_Slab({ variable: "--font-roboto-slab", subsets: ["greek", "latin"], display: "swap" });
const firaCondensed = Fira_Sans_Condensed({ variable: "--font-fira-condensed", subsets: ["greek", "latin"], weight: ["600", "800"], display: "swap" });
const syne = Syne({ variable: "--font-syne", subsets: ["greek", "latin"], display: "swap" });
const ubuntu = Ubuntu({ variable: "--font-ubuntu", subsets: ["greek", "latin"], weight: ["400", "700"], display: "swap" });
const comfortaa = Comfortaa({ variable: "--font-comfortaa", subsets: ["greek", "latin"], display: "swap" });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["greek", "latin"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const pub = await getPublicSettings();
  const gsc = pub.analytics?.gsc as string | undefined;
  return {
    ...(gsc ? { verification: { google: gsc } } : {}),
  ...BASE_METADATA,
  };
}

const BASE_METADATA: Metadata = {
  // τίτλος, περιγραφή, canonical, Open Graph, Twitter, robots για κάθε σελίδα: lib/seo/pages.ts
  ...BASE_SEO,
  // Το Safari του iPhone κάνει μόνο του συνδέσμους τους μεγάλους αριθμούς (κωδικός, EAN) και αλλάζει το HTML πριν
  // φορτώσει το React — σφάλμα hydration. Τα τηλέφωνα καταστημάτων είναι ήδη ρητοί σύνδεσμοι tel:.
  formatDetection: { telephone: false, address: false, email: false, date: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1d428a",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [{ device, touch, saveData }, pub, h] = await Promise.all([getDevice(), getPublicSettings(), headers()]);
  // τα IDs μπαίνουν σε inline scripts: μόνο [A-Za-z0-9_-] (ο έλεγχος της φόρμας ρυθμίσεων τρέχει μόνο στον browser)
  // «Ενεργά στο site» κλειστό (προεπιλογή μέχρι το live) = κανένα tag
  const analytics = pub.analytics?.enabled === true ? cleanAnalyticsIds(pub.analytics) : {};
  return (
    <html
      lang="el"
      data-device={device}
      className={`${manrope.variable} ${gfsDidot.variable} ${robotoSlab.variable} ${firaCondensed.variable} ${syne.variable} ${ubuntu.variable} ${comfortaa.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-eu-ink">
        <NonceProvider nonce={h.get("x-nonce") ?? undefined}><DeviceProvider initial={{ device, touch, saveData }}>{children}</DeviceProvider></NonceProvider>
        <Analytics {...analytics} nonce={h.get("x-nonce") ?? undefined} />
      </body>
    </html>
  );
}
