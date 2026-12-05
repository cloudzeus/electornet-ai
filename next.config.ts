import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // αναβάθμιση ασφαλείας Next 16.4.3 → 16.4.6 (21/11/2026): δηλώνει ότι τις αναβαθμίσεις τις χειρίζεται agent
  experimental: { agentUpgrade: "security" },
  /** Coolify / Docker: self-contained server in .next/standalone */
  output: "standalone",
  images: {
    remotePatterns: [{ protocol: "https", hostname: "www.euronics.gr" }, { protocol: "https", hostname: "*.b-cdn.net" }, { protocol: "https", hostname: "cdn.brandfetch.io" }],
    formats: ["image/avif", "image/webp"],
  },
  typedRoutes: false,
  /** χωρίς «x-powered-by: Next.js» (δεν χρειάζεται να δηλώνουμε τεχνολογία) */
  poweredByHeader: false,
  /** οι παλιές σελίδες οδηγών και νέων έγιναν άρθρα του Blog (ίδια slugs): μόνιμη ανακατεύθυνση, για συνδέσμους και Google */
  async redirects() {
    return [
      { source: "/odigoi", destination: "/blog/k/odigoi-agoras", permanent: true },
      { source: "/nea", destination: "/blog/k/nea", permanent: true },
      { source: "/:old(odigoi|nea)/:slug", destination: "/blog/:slug", permanent: true },
    ];
  },
  /** κεφαλίδες ασφαλείας σε κάθε απάντηση */
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        // ο browser δεν «μαντεύει» τύπο αρχείου (π.χ. δεν εκτελεί ως script κάτι που δηλώνεται εικόνα)
        { key: "X-Content-Type-Options", value: "nosniff" },
        // παλιός μηχανισμός των browsers (οι σημερινοί τον αγνοούν — την προστασία τη δίνει το CSP του proxy.ts)· δηλώνεται για παλιούς browsers και ελέγχους ασφαλείας
        { key: "X-XSS-Protection", value: "1; mode=block" },
        // το site δεν μπαίνει σε iframe άλλου site (clickjacking)
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        // σε εξωτερικούς συνδέσμους φεύγει μόνο το domain, όχι η πλήρης διεύθυνση
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // μόνο https για έναν χρόνο
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        // δικαιώματα browser: μικρόφωνο (φωνητική αναζήτηση) και τοποθεσία (διευθύνσεις, καταστήματα) μόνο από εμάς· όχι κάμερα / USB
        { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(self), usb=(), browsing-topics=()" },
      ],
    }, {
      // η διαχείριση δεν μπαίνει σε μηχανές αναζήτησης (ούτε η σελίδα σύνδεσης)
      source: "/admin/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }, {
      source: "/admin",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    },
    // προσωπικές σελίδες και αποτελέσματα αναζήτησης: εκτός ευρετηρίου, αλλά οι σύνδεσμοί τους ακολουθούνται. Σε ένα σημείο,
    // ώστε νέα σελίδα λογαριασμού / ταμείου να μη χρειάζεται δικό της meta robots (το robots.txt κόβει μόνο τη σάρωση)
    ...["/kalathi", "/checkout", "/logariasmos", "/eisodos", "/eggrafi", "/syndesi", "/ksexasa-kodiko", "/anazitisi", "/sygkrisi", "/lista", "/entopismos", "/eg"].flatMap((p) => [p, `${p}/:path*`]).map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }] })),
    ];
  },
  /** τα screenshots του wiki (εκτός public/) μπαίνουν στο standalone για το /api/help-shot */
  /** η γραμματοσειρά (ελληνικά) του δελτίου παράδοσης PDF διαβάζεται από αρχείο */
  outputFileTracingIncludes: { "/api/help-shot/[name]": ["./help-shots/**"], "/api/admin/shipments/deltio": ["./lib/couriers/fonts/**"] },
};

export default nextConfig;
