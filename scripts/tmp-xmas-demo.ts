/**
 * Demo χριστουγεννιάτικο τεύχος καταλόγου (5 σελίδες) για παρουσίαση:
 *  - ανεβάζει 5 γιορτινά SVG vectors στη βιβλιοθήκη media (φάκελος «Χριστούγεννα (demo)»)
 *  - διαλέγει αληθινά προϊόντα του καταλόγου (ενεργά, με τιμή, απόθεμα και φωτογραφία)
 *  - γράφει το τεύχος ως ΠΡΟΧΕΙΡΟ (καμία δημοσίευση — δεν φαίνεται πουθενά δημόσια)
 * Τρέξιμο: npx tsx --conditions=react-server scripts/tmp-xmas-demo.ts
 */
import { db } from "@/lib/db";
import { storeBytes } from "@/lib/media/storage";
import { normalizeDoc, uid, type CatEl, type CatPage, type CatalogDoc, type ZoneItem } from "@/lib/katalogos/model";
import { saveIssueDraft } from "@/lib/katalogos/store";

const KEY = "xristougenna-2026-demo";

/* ---------------- SVG vectors ---------------- */
const flake = `<g id="f"><g stroke="#fff" stroke-width="3" stroke-linecap="round"><line x1="0" y1="-14" x2="0" y2="14"/><line x1="-12" y1="-7" x2="12" y2="7"/><line x1="-12" y1="7" x2="12" y2="-7"/><line x1="0" y1="-14" x2="-5" y2="-9"/><line x1="0" y1="-14" x2="5" y2="-9"/><line x1="0" y1="14" x2="-5" y2="9"/><line x1="0" y1="14" x2="5" y2="9"/></g></g>`;
const SVGS: { file: string; title: string; w: number; h: number; svg: string }[] = [
  {
    file: "xmas-tree.svg", title: "Χριστουγεννιάτικο δέντρο", w: 260, h: 380,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 380">
<polygon points="130,22 196,120 64,120" fill="#1d8a57"/>
<polygon points="130,78 212,196 48,196" fill="#157146"/>
<polygon points="130,146 228,284 32,284" fill="#0f5a37"/>
<rect x="112" y="284" width="36" height="48" rx="6" fill="#7a4a21"/>
<path d="M130 0l8 18 20 3-14 14 3 20-17-9-17 9 3-20-14-14 20-3z" fill="#f1c400"/>
<circle cx="104" cy="112" r="8" fill="#de3220"/><circle cx="158" cy="176" r="8" fill="#f1c400"/>
<circle cx="86" cy="250" r="9" fill="#f1c400"/><circle cx="178" cy="256" r="9" fill="#de3220"/><circle cx="130" cy="214" r="7" fill="#fff"/>
<ellipse cx="130" cy="348" rx="96" ry="14" fill="#ffffff" opacity=".35"/>
</svg>`,
  },
  {
    file: "xmas-snowflakes.svg", title: "Νιφάδες (διαφανές φόντο)", w: 794, h: 1123,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 794 1123"><defs>${flake}</defs>
${[[60, 90, 1, .8], [210, 40, .6, .5], [380, 130, .8, .7], [560, 60, 1.1, .6], [720, 150, .7, .8], [120, 300, .5, .4], [660, 320, .9, .5], [300, 260, .7, .6],
  [80, 520, .9, .6], [480, 470, .6, .4], [700, 560, 1, .7], [240, 620, .8, .5], [420, 700, .5, .5], [600, 760, .8, .6], [130, 820, 1.1, .7],
  [330, 900, .6, .5], [540, 950, .9, .6], [720, 880, .6, .4], [90, 1040, .7, .6], [430, 1070, .8, .5], [640, 1060, .5, .5]]
  .map(([x, y, s, o]) => `<use href="#f" transform="translate(${x} ${y}) scale(${s})" opacity="${o}"/>`).join("\n")}
</svg>`,
  },
  {
    file: "xmas-ornament.svg", title: "Μπάλα στολίδι", w: 120, h: 168,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 168">
<line x1="60" y1="0" x2="60" y2="26" stroke="#f1c400" stroke-width="3"/>
<rect x="48" y="24" width="24" height="18" rx="4" fill="#caa206"/>
<circle cx="60" cy="102" r="56" fill="#de3220"/>
<path d="M12 92a56 56 0 0 1 96-32" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width="10" stroke-linecap="round"/>
<path d="M4 102h112M60 46v112" stroke="#b01f12" stroke-width="6" opacity=".5"/>
<circle cx="42" cy="82" r="10" fill="#fff" opacity=".6"/>
</svg>`,
  },
  {
    file: "xmas-badge-dora.svg", title: "Σήμα «ΙΔΕΕΣ ΓΙΑ ΔΩΡΑ»", w: 170, h: 170,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 170">
<g transform="rotate(-8 85 85)">
<path d="M85 6l12 18 20-9 4 22 22-1-6 21 21 7-14 17 14 17-21 7 6 21-22-1-4 22-20-9-12 18-12-18-20 9-4-22-22 1 6-21-21-7 14-17-14-17 21-7-6-21 22 1 4-22 20 9z" fill="#f1c400"/>
<circle cx="85" cy="85" r="52" fill="none" stroke="#122a58" stroke-width="2" stroke-dasharray="3 5"/>
<text x="85" y="78" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="800" fill="#122a58">ΙΔΕΕΣ</text>
<text x="85" y="100" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="800" fill="#122a58">ΓΙΑ ΔΩΡΑ</text>
</g></svg>`,
  },
  {
    file: "xmas-ribbon.svg", title: "Κορδέλα γιορτινή", w: 682, h: 96,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 682 96">
<polygon points="0,18 46,48 0,78" fill="#a11a0e"/>
<polygon points="682,18 636,48 682,78" fill="#a11a0e"/>
<rect x="26" y="10" width="630" height="76" rx="10" fill="#de3220"/>
<rect x="26" y="10" width="630" height="20" rx="10" fill="#ffffff" opacity=".14"/>
<circle cx="56" cy="48" r="5" fill="#f1c400"/><circle cx="626" cy="48" r="5" fill="#f1c400"/>
</svg>`,
  },
];

async function uploadVectors() {
  const folder = await db.mediaFolder.upsert({
    where: { parentId_name: { parentId: null as unknown as string, name: "Χριστούγεννα (demo)" } },
    update: {}, create: { name: "Χριστούγεννα (demo)" },
  }).catch(async () => {
    const f = await db.mediaFolder.findFirst({ where: { name: "Χριστούγεννα (demo)", parentId: null } });
    return f ?? db.mediaFolder.create({ data: { name: "Χριστούγεννα (demo)" } });
  });
  const urls: Record<string, string> = {};
  for (const s of SVGS) {
    const existing = await db.mediaAsset.findFirst({ where: { folderId: folder.id, filename: s.file } });
    if (existing) { urls[s.file] = existing.url; continue; }
    const bytes = Buffer.from(s.svg, "utf8");
    const rel = `2026/12/xmas-demo/${s.file}`;
    const { storage, url } = await storeBytes(rel, bytes, "image/svg+xml");
    await db.mediaAsset.create({
      data: {
        kind: "image", folderId: folder.id, filename: s.file, title: s.title, alt: s.title,
        tags: ["χριστούγεννα", "demo", "vector"], mime: "image/svg+xml", size: bytes.length,
        width: s.w, height: s.h, storage, path: rel, url, createdBy: "xmas-demo-script",
      },
    });
    urls[s.file] = url;
    console.log(`↑ ${s.file} → ${url}`);
  }
  return urls;
}

/* ---------------- προϊόντα ---------------- */
async function pick(kws: string[], minPrice = 20, maxPrice?: number): Promise<string | null> {
  for (const kw of kws) {
    const p = await db.product.findFirst({
      where: {
        active: true, price: { gt: minPrice, ...(maxPrice ? { lte: maxPrice } : {}) }, stock: { gt: 0 },
        title: { contains: kw, mode: "insensitive" },
        media: { some: { kind: "image", hidden: false } },
      },
      orderBy: { stock: "desc" },
      select: { id: true, title: true, price: true },
    });
    if (p) { console.log(`✓ ${kw} → ${p.title} (${p.price} €)`); return p.id; }
  }
  console.log(`✗ τίποτα για: ${kws.join(", ")}`);
  return null;
}

/* ---------------- σύνθεση τεύχους ---------------- */
const SHOW_H = { image: true, brand: true, title: true, price: true, was: true, discount: true, energy: true, availability: true, view: true };
const prod = (productId: string, extra: Partial<Extract<ZoneItem, { type: "product" }>> = {}): ZoneItem =>
  ({ id: uid(), type: "product", productId, ...extra }) as ZoneItem;
type NoId<T> = T extends unknown ? Omit<T, "id"> : never; // distributive — αλλιώς η ένωση CatEl καταρρέει
const el = (e: NoId<CatEl>): CatEl => ({ ...e, id: uid() }) as CatEl;

/* Διακοσμητικά του χρήστη — φάκελος media «XMASS-elements» (Bunny CDN). */
const CDN = "https://euronics.b-cdn.net/2026/12";
const X = {
  garland: `${CDN}/89ef7bff869c422c-dino-elements-24.svg`,      // γιρλάντα με λαμπάκια
  starGarland: `${CDN}/9bf367f2264e4be4-dino-elements-16.svg`,  // γιρλάντα με αστέρια
  snowWhite: `${CDN}/d249aac74aaa49b1-dino-elements-30.svg`,    // λευκή νιφάδα
  gift: `${CDN}/7817788c8cce41aa-dino-elements-20.svg`,         // δώρο
  bauble: `${CDN}/fca39e6f167248cc-dino-elements-06.svg`,       // κόκκινη μπάλα
  candyCane: `${CDN}/2c43f0a298fc4369-dino-elements-08.svg`,    // ζαχαρωτό μπαστούνι
  santaLetter: `${CDN}/670617bbf17d4431-dino-elements-18.svg`,  // γράμμα «To Santa»
  pie: `${CDN}/a89baa7b965b4557-dino-elements-11.svg`,          // γιορτινή πίτα
  orange: `${CDN}/4a72cd6fcdea4d50-dino-elements-02.svg`,       // πορτοκάλι
  stocking: `${CDN}/ed4aa9836e474e9b-dino-elements-19.svg`,     // κάλτσα
  treeSmall: `${CDN}/aed4f08bcbba4bea-dino-elements-04.svg`,    // δεντράκι
  santaScene: `${CDN}/dfc0582f39b849d4-20-027.svg`,             // Άγιος Βασίλης σε βουνό (6000×4000)
  mistletoe: `${CDN}/512d0a3171e34b27-creative-christmas-mistletoe-illustration.svg`, // γκι (3000×2010)
  mittens: `${CDN}/1e7f360ba6a548e9-dino-elements-03.svg`,      // γάντια
  lollipop: `${CDN}/84e537c50e7a4683-dino-elements-09.svg`,     // γλειφιτζούρι
  blueCup: `${CDN}/b89a03cf42e64880-element-38.webp`,           // κούπα καφέ linocut
  beanie: `${CDN}/824f7a80671e49ce-element-31.webp`,            // σκούφος linocut
  blueMittens: `${CDN}/0cb35f3d4e8b46a9-element-32.webp`,       // γάντια linocut
  blueSnow1: `${CDN}/42ca32ca366e47a5-element-40.webp`,         // μπλε νιφάδα linocut
  blueSnow2: `${CDN}/28f2e7ee8d424bea-element-39.webp`,
  blueSquirrel: `${CDN}/c6e51a6989ef4411-element-34.webp`,      // σκίουρος linocut
  blueFir: `${CDN}/28a3dc8ee8534bea-element-12.webp`,           // κλαδί ελάτου linocut
  bluePinecone: `${CDN}/2e33b8350fd749bb-element-13.webp`,      // κουκουνάρι linocut
};


/* ---------------- vectors στα χρώματα Euronics ---------------- */
const BRAND = { navy: "#122a58", blue: "#1d428a", lightBlue: "#3663b4", yellow: "#f1c400", yellowDark: "#d9b000", red: "#de3220" };
function brandColor(hex: string): string {
  let h = hex.replace(/^#/, "").toLowerCase();
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510;
  const sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
  if (l > 0.93) return hex;                                   // λευκά/κρεμ μένουν
  if (sat < 0.14) return l > 0.55 ? "#c9d4e8" : BRAND.navy;   // ουδέτερα → αποχρώσεις μπλε
  let hue = 0; const d = mx - mn;
  if (d) { if (mx === r) hue = ((g - b) / d + 6) % 6; else if (mx === g) hue = (b - r) / d + 2; else hue = (r - g) / d + 4; hue *= 60; }
  if (hue < 15 || hue >= 330) return l < 0.35 ? "#a51f12" : BRAND.red;
  if (hue < 45) return l < 0.45 ? BRAND.red : BRAND.yellowDark;
  if (hue < 70) return l < 0.5 ? BRAND.yellowDark : BRAND.yellow;
  if (hue < 170) return l < 0.4 ? BRAND.navy : BRAND.blue;    // πράσινα → μπλε μάρκας
  if (hue < 260) return l < 0.4 ? BRAND.navy : l < 0.65 ? BRAND.blue : BRAND.lightBlue;
  return BRAND.red;
}
async function brandSvg(url: string, file: string, title: string, folderId: string): Promise<string> {
  const existing = await db.mediaAsset.findFirst({ where: { folderId, filename: file } });
  if (existing) return existing.url;
  const svg = await fetch(url).then((r) => r.text());
  const out = svg.replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, (m) => brandColor(m));
  const bytes = Buffer.from(out, "utf8");
  const rel = `2026/12/xmas-brand/${file}`;
  const { storage, url: u } = await storeBytes(rel, bytes, "image/svg+xml");
  await db.mediaAsset.create({ data: { kind: "image", folderId, filename: file, title, alt: title, tags: ["χριστούγεννα", "brand", "vector"], mime: "image/svg+xml", size: bytes.length, width: 1200, height: 1200, storage, path: rel, url: u, createdBy: "xmas-demo-script" } });
  console.log(`🎨 ${file}`);
  return u;
}
const BRAND_SVGS: (keyof typeof X)[] = ["garland", "starGarland", "gift", "bauble", "candyCane", "santaLetter", "pie", "orange", "stocking", "treeSmall", "mittens", "lollipop", "santaScene", "mistletoe"];
async function brandVectors() {
  const folder = await db.mediaFolder.findFirst({ where: { name: "XMASS brand", parentId: null } })
    ?? await db.mediaFolder.create({ data: { name: "XMASS brand" } });
  for (const k of BRAND_SVGS) X[k] = await brandSvg(X[k], `${k}.svg`, `Χριστούγεννα brand: ${k}`, folder.id);
}

async function main() {
  const urls = await uploadVectors();
  await brandVectors();
  const snow = urls["xmas-snowflakes.svg"], badge = urls["xmas-badge-dora.svg"];

  const [tv, sound, head, phone, game, laptop, tabletP, fryer, mixer, blender, multi, coffee, kettle, toaster, robot, iron, dryer, shaver, brush, straight, heater, blanket, dehum, ...cheapRaw] = await Promise.all([
    pick(["OLED", "QLED", "τηλεόραση", 'TV 55"', "TV"], 300),
    pick(["soundbar", "ηχείο"], 60),
    pick(["ακουστικά"], 30),
    pick(["iPhone", "κινητό"], 150),
    pick(["playstation", "κονσόλα", "nintendo"], 150),
    pick(["laptop", "macbook"], 400),
    pick(["iPad", "tablet"], 120),
    pick(["φριτέζα αέρος", "φριτέζα"], 50),
    pick(["κουζινομηχανή", "μίξερ"], 50),
    pick(["μπλέντερ", "ραβδομπλέντερ"], 25),
    pick(["πολυκόφτης", "κόφτης"], 20),
    pick(["εσπρέσο", "espresso", "καφετιέρα"], 60),
    pick(["βραστήρας"], 15),
    pick(["τοστιέρα", "σαντουιτσιέρα", "φρυγανιέρα"], 15),
    pick(["σκούπα ρομπότ", "ρομπότ", "σκούπα stick", "σκούπα"], 80),
    pick(["ατμοσίδερο", "σύστημα σιδερώματος"], 50),
    pick(["σεσουάρ", "πιστολάκι", "στεγνωτήρας μαλλιών"], 20),
    pick(["ξυριστική", "ξυριστικές"], 30),
    pick(["οδοντόβουρτσα"], 25),
    pick(["ισιωτικό", "ψαλίδι μαλλιών"], 20),
    pick(["αερόθερμο", "θερμοπομπός", "καλοριφέρ"], 25),
    pick(["ηλεκτρική κουβέρτα", "θερμοφόρα"], 15),
    pick(["αφυγραντήρας", "υγραντήρας"], 60),
    // δώρα έως 50 € (μικρές χαρές)
    pick(["power bank"], 10, 50),
    pick(["κουρευτική"], 10, 50),
    pick(["ζυγαριά"], 10, 50),
    pick(["σκουπάκι"], 10, 50),
    pick(["θερμός", "μύλος"], 8, 50),
    pick(["στίφτης", "αποχυμωτής"], 10, 50),
  ]);
  const ok = (xs: (string | null)[]) => xs.filter((x): x is string => !!x);
  const tech = ok([tv, sound, head, tabletP]);
  const gaming = ok([phone, laptop, game]);
  const kitchen = ok([fryer, mixer, blender, multi]);
  const cafe = ok([coffee, kettle, toaster]);
  const home = ok([robot, iron]);
  const care = ok([dryer, shaver, brush, straight]);
  const warm = ok([heater, blanket, dehum]);
  const cheap = ok(cheapRaw).slice(0, 6);

  const LOGO = "/design/logo.svg";            // σκούρο, για ανοιχτό φόντο (560×97)
  const LOGO_WHITE = "/design/logo-on-blue.svg"; // λευκό, για σκούρο φόντο

  /* Φωτογραφίες του χρήστη (λευκό φόντο) — μπάντες και κάρτες στις λευκές σελίδες. */
  const PH = {
    branchWide: `${CDN}/969979341c454dfe-festive-christmas-tree-branch-and-glittering-ornam-2026-09-2.webp`, // 1920×769
    pineGold: `${CDN}/f16c0023e7e0413a-festive-pine-branches-with-golden-christmas-bauble-2026-11-2.webp`,
    snowBranches: `${CDN}/57cc2c8db9b74222-snow-covered-evergreen-branches-on-white-backgroun-2026-09-2.webp`,
    treesRow: `${CDN}/fc0b72ae74424787-christmas-trees-in-a-row-on-white-background-2026-09-23-12-4.webp`,
    baublesGreen: `${CDN}/01703291f9074ca1-festive-holiday-baubles-and-greenery-on-white-surf-2026-09-2.webp`,
    ornamentsBranch: `${CDN}/bfe892b683444184-festive-christmas-ornaments-and-evergreen-branch-b-2026-09-2.webp`,
  };
  /* Lifestyle φωτογραφίες (πραγματικές σκηνές) — μία «στιγμή» ανά σελίδα. */
  const LIFE = {
    boy: `${CDN}/4bf6058f8bc749dd-boy-looks-at-christmas-tree-with-ornaments-2026-09-23-17-48-.webp`,        // νύχτα, παιδί με κίτρινο μπουφάν
    familyNight: `${CDN}/54665b9f018f44fe-child-and-adult-posing-near-christmas-tree-at-nigh-2026-09-2.webp`, // μπαμπάς+παιδί πανηγυρίζουν
    outdoors: `${CDN}/238c8cf29c6949d2-family-enjoying-christmas-decorations-outdoors-in-2026-09-21.webp`,  // οικογένεια έξω, μέρα
    girl: `${CDN}/af1f7d7e6f5e45a2-little-girl-celebrating-christmas-holiday-at-home-2026-09-24.webp`,      // κορίτσι σε καναπέ, πετρόλ σαλόνι
    cozy: `${CDN}/231d6dd56b5740ce-cozy-christmas-eve-moment-with-hot-drink-2026-09-23-23-46-10.webp`,      // πράσινο πουλόβερ, κούπα, φωτάκια
    cookie: `${CDN}/1b91e07602dd4966-woman-holding-christmas-cookie-and-cup-indoors-2026-09-23-23.webp`,    // κοντινό: μπισκότο-δεντράκι + κούπα
    tree: `${CDN}/32f0972926324fa5-christmas-tree-decorated-with-colorful-ornaments-i-2026-09-2.webp`,      // κατακόρυφο στολισμένο δέντρο (1241×1920)
  };
  const logoLight = (x: number, y: number, w = 190) => el({ type: "image", url: LOGO, alt: "Euronics", x, y, w, h: Math.round(w / 5.77) });
  const footnote = "Οι τιμές είναι οι τρέχουσες τιμές του eshop — πάτησε ένα προϊόν για τη σελίδα του.";

  const pages: CatPage[] = [
    // ---- 1. Εξώφυλλο: αφίσα σε βαθύ μπλε, μεγάλος Άγιος Βασίλης ----
    { id: uid(), name: "Εξώφυλλο", bg: { color: "#122a58", color2: "#1d428a" }, els: [
      el({ type: "image", url: snow, alt: "", fit: "cover", x: 0, y: 0, w: 794, h: 1123, opacity: 0.35, locked: true }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 247, y: 64, w: 300, h: 52 }),
      el({ type: "image", url: X.snowWhite, alt: "", x: 70, y: 200, w: 110, h: 110, opacity: 0.9 }),
      el({ type: "image", url: X.snowWhite, alt: "", x: 620, y: 240, w: 80, h: 80, opacity: 0.6 }),
      el({ type: "text", text: "Χριστουγεννιάτικος\nκατάλογος 2026", size: 56, weight: 800, color: "#ffffff", align: "center", lh: 1.08, x: 64, y: 330, w: 666, h: 190 }),
      el({ type: "shape", shape: "line", fill: "#f1c400", x: 322, y: 540, w: 150, h: 6 }),
      el({ type: "text", text: "Δώρα που φωτίζουν τις γιορτές — τεχνολογία, κουζίνα και έξυπνο σπίτι, με τις τιμές του eshop.", size: 18, weight: 500, color: "#dbe4f5", align: "center", lh: 1.5, x: 147, y: 575, w: 500, h: 90 }),
      // νυχτερινή φωτογραφία με το παιδί στο κίτρινο μπουφάν — δένει με το navy φόντο
      el({ type: "image", url: LIFE.boy, alt: "Παιδί μπροστά σε στολισμένο δέντρο", fit: "cover", x: 0, y: 680, w: 794, h: 443, locked: true }),
    ] },
    // ---- 2. Τεχνολογία: το στολισμένο δέντρο γεμίζει όλη τη σελίδα ----
    { id: uid(), name: "Τεχνολογία", bg: { color: "#122a58" }, els: [
      el({ type: "image", url: LIFE.tree, alt: "Στολισμένο δέντρο", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "Τεχνολογία κάτω απ' το δέντρο", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 480, h: 62, shadow: 1 }),
      el({ type: "image", url: badge, alt: "Ιδέες για δώρα", x: 614, y: 36, w: 140, h: 140, shadow: 1 }),
      el({ type: "zone", layout: "grid", cols: 2, pad: 14, gap: 14, bg: "#ffffff", radius: 16, x: 56, y: 196, w: 682, h: 780, items: tech.map((id) => prod(id)), shadow: 2 }),
      el({ type: "text", text: footnote, size: 11, weight: 500, color: "#122a58", bg: "#ffffff", pad: 8, radius: 10, x: 56, y: 1004, w: 452, h: 34, shadow: 1 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 558, y: 1046, w: 180, h: 31 }),
    ] },
    // ---- 3. Gaming: σκούρα σελίδα ----
    { id: uid(), name: "Gaming", bg: { color: "#122a58", color2: "#0d1f42" }, els: [
      el({ type: "image", url: snow, alt: "", fit: "cover", x: 0, y: 0, w: 794, h: 1123, opacity: 0.3, locked: true }),
      el({ type: "text", text: "Κινητά & laptop\nγια δώρα που μετράνε", size: 38, weight: 800, color: "#ffffff", lh: 1.1, x: 56, y: 60, w: 420, h: 110 }),
      el({ type: "text", text: "ΕΩΣ 24 ΑΤΟΚΕΣ ΔΟΣΕΙΣ", size: 14, weight: 800, color: "#122a58", align: "center", bg: "#f1c400", pad: 10, radius: 999, x: 520, y: 72, w: 220, h: 42 }),
      el({ type: "image", url: X.starGarland, alt: "", x: 560, y: 130, w: 200, h: 200, opacity: 0.95 }),
      el({ type: "zone", layout: "v", pad: 16, gap: 14, bg: "#0d1f42", radius: 16, x: 56, y: 230, w: 682, h: 560, items: gaming.map((id) => prod(id, { layout: "h", show: SHOW_H, priceSize: "xl" })), shadow: 2 }),
      // η χαρά του δώρου: μπαμπάς και παιδί πανηγυρίζουν — νυχτερινή, δένει με το navy
      el({ type: "image", url: LIFE.familyNight, alt: "Πατέρας και παιδί πανηγυρίζουν μπροστά στο δέντρο", fit: "cover", radius: 18, x: 56, y: 812, w: 682, h: 218, shadow: 2 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 560, y: 1046, w: 180, h: 31 }),
    ] },
    // ---- 4. Γιορτινή κουζίνα: χρυσά στολίδια σε όλη τη σελίδα ----
    { id: uid(), name: "Γιορτινή κουζίνα", bg: { color: "#ffffff" }, els: [
      // η γιρλάντα της φωτογραφίας είναι μόνο στην κορυφή της — πάνω κανονικά, κάτω καθρεφτισμένη = κορνίζα
      el({ type: "image", url: PH.pineGold, alt: "", fit: "contain", x: 0, y: -10, w: 794, h: 537, locked: true }),
      el({ type: "image", url: PH.pineGold, alt: "", fit: "contain", x: 0, y: 596, w: 794, h: 537, rot: 180, locked: true }),
      el({ type: "text", text: "Γιορτινή κουζίνα", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 320, h: 62, shadow: 1 }),
      el({ type: "image", url: X.santaLetter, alt: "", x: 614, y: 46, w: 125, h: 125, rot: 8, shadow: 1 }),
      el({ type: "zone", layout: "grid", cols: 2, pad: 14, gap: 14, bg: "#fdf6ec", radius: 16, border: "#eadfce", x: 56, y: 196, w: 682, h: 740, items: kitchen.map((id) => prod(id)), shadow: 2 }),
      el({ type: "image", url: X.mistletoe, alt: "", x: 40, y: 975, w: 190, h: 127 }),
      el({ type: "shape", shape: "rect", fill: "#ffffff", radius: 12, opacity: 0.92, x: 290, y: 1036, w: 214, h: 50 }),
      logoLight(302, 1046, 190),
    ] },
    // ---- 5. Καφές & πρωινό: το κοντινό με την κούπα γεμίζει τη σελίδα ----
    { id: uid(), name: "Καφές & πρωινό", bg: { color: "#122a58" }, els: [
      el({ type: "image", url: LIFE.cookie, alt: "Κούπα καφέ και χριστουγεννιάτικο μπισκότο", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "Πρωινά των γιορτών", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 380, h: 62, shadow: 1 }),
      el({ type: "zone", layout: "v", pad: 16, gap: 12, bg: "#ffffff", radius: 16, x: 380, y: 160, w: 358, h: 790, items: cafe.map((id) => prod(id, { priceSize: "m" })), shadow: 2 }),
      el({ type: "text", text: "Αργά πρωινά, ζεστές κούπες και μυρωδιά φρέσκου καφέ σε όλο το σπίτι.", size: 14, weight: 600, color: "#122a58", bg: "#f1c400", pad: 12, radius: 14, lh: 1.45, x: 56, y: 170, w: 280, h: 90, shadow: 1 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 558, y: 1046, w: 180, h: 31 }),
    ] },
    // ---- 6. Έξυπνο σπίτι + δόσεις: το σαλόνι με το κορίτσι είναι το φόντο ----
    { id: uid(), name: "Έξυπνο σπίτι", bg: { color: "#122a58" }, els: [
      el({ type: "image", url: LIFE.girl, alt: "Κορίτσι σε στολισμένο σαλόνι", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "Καθαρό σπίτι, χαλαρές γιορτές", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 490, h: 62, shadow: 1 }),
      el({ type: "zone", layout: "v", pad: 16, gap: 14, bg: "#ffffff", radius: 16, x: 56, y: 150, w: 682, h: 440, items: [
        ...home.flatMap((id, i) => [...(i ? [{ id: uid(), type: "divider", color: "#e2e6f0", thickness: 1 } as ZoneItem] : []), prod(id, { layout: "h", show: SHOW_H, priceSize: "l" })]),
      ], shadow: 2 }),
      // η προσφορά των δόσεων δεξιά, το σαλόνι φαίνεται αριστερά
      el({ type: "zone", layout: "v", pad: 24, gap: 10, bg: "#122a58", radius: 20, x: 410, y: 650, w: 328, h: 320, items: [
        { id: uid(), type: "heading", level: 3, text: "Όλα τα δώρα, με άτοκες δόσεις", size: 24, weight: 800, color: "#ffffff" },
        { id: uid(), type: "text", text: "Με κάρτα στο ταμείο του eshop — και παραλαβή από κατάστημα ή παράδοση στην πόρτα σου, πριν από τις γιορτές.", size: 14, color: "#dbe4f5", lh: 1.5 },
        { id: uid(), type: "spacer", size: 6 },
        { id: uid(), type: "button", kind: "button", label: "Δες όλες τις προσφορές", href: "/prosfores", bg: "#f1c400", color: "#122a58", size: 15, radius: 999 },
      ], shadow: 2 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 558, y: 1046, w: 180, h: 31 }),
    ] },
    // ---- 7. Προσωπική φροντίδα: στολίδια και πράσινο σε όλη τη σελίδα ----
    { id: uid(), name: "Προσωπική φροντίδα", bg: { color: "#ffffff" }, els: [
      el({ type: "image", url: PH.baublesGreen, alt: "", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "Περιποίηση με το πάσο σου", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 440, h: 62, shadow: 1 }),
      el({ type: "zone", layout: "grid", cols: 2, pad: 14, gap: 14, bg: "#ffffff", radius: 16, x: 56, y: 196, w: 682, h: 700, items: care.map((id) => prod(id)), shadow: 2 }),
      el({ type: "image", url: X.mittens, alt: "", x: 44, y: 980, w: 115, h: 115 }),
      el({ type: "image", url: X.lollipop, alt: "", x: 650, y: 990, w: 90, h: 90, rot: -10 }),
      el({ type: "shape", shape: "rect", fill: "#ffffff", radius: 12, opacity: 0.92, x: 290, y: 1036, w: 214, h: 50 }),
      logoLight(302, 1046, 190),
    ] },
    // ---- 8. Ζεστά βράδια: η βραδιά με την κούπα γεμίζει τη σελίδα ----
    { id: uid(), name: "Ζεστά βράδια", bg: { color: "#122a58" }, els: [
      el({ type: "image", url: LIFE.cozy, alt: "Ζεστό ρόφημα δίπλα στο δέντρο", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "ΖΕΣΤΑΣΙΑ ΣΤΟ ΛΕΠΤΟ", size: 13, weight: 800, color: "#ffffff", align: "center", bg: "#122a58", pad: 9, radius: 999, x: 56, y: 56, w: 210, h: 38, shadow: 1 }),
      el({ type: "text", text: "Βράδια με κουβέρτα και ταινία", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 108, w: 500, h: 62, shadow: 1 }),
      el({ type: "zone", layout: "v", pad: 16, gap: 14, bg: "#fdf6ec", radius: 16, border: "#eadfce", x: 56, y: 206, w: 682, h: warm.length >= 3 ? 620 : 440, items: [
        ...warm.flatMap((id, i) => [...(i ? [{ id: uid(), type: "divider", color: "#eadfce", thickness: 1 } as ZoneItem] : []), prod(id, { layout: "h", show: SHOW_H, priceSize: "l" })]),
      ], shadow: 2 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 297, y: 1048, w: 200, h: 35 }),
    ] },
    // ---- 9. Δώρα έως 50 €: η οικογένεια έξω είναι το φόντο ----
    { id: uid(), name: "Δώρα έως 50 €", bg: { color: "#ffffff" }, els: [
      el({ type: "image", url: LIFE.outdoors, alt: "Οικογένεια σε στολισμένη αυλή", fit: "cover", x: 0, y: 0, w: 794, h: 1123, locked: true }),
      el({ type: "text", text: "Μικρές χαρές", size: 30, weight: 800, color: "#122a58", bg: "#ffffff", pad: 14, radius: 16, x: 56, y: 56, w: 280, h: 62, shadow: 1 }),
      el({ type: "text", text: "ΟΛΑ ΚΑΤΩ ΑΠΟ 50 €", size: 14, weight: 800, color: "#122a58", align: "center", bg: "#f1c400", pad: 10, radius: 999, x: 540, y: 66, w: 200, h: 42, shadow: 1 }),
      el({ type: "zone", layout: "grid", cols: 3, pad: 12, gap: 12, bg: "#ffffff", radius: 16, x: 56, y: 160, w: 682, h: cheap.length > 3 ? 640 : 390, items: cheap.map((id) => prod(id, { priceSize: "s", show: { image: true, brand: true, title: true, price: true, was: true, discount: true, cart: true } })), shadow: 2 }),
      el({ type: "shape", shape: "rect", fill: "#ffffff", radius: 12, opacity: 0.92, x: 290, y: 1036, w: 214, h: 50 }),
      logoLight(302, 1046, 190),
    ] },
    // ---- 10. Οπισθόφυλλο ----
    { id: uid(), name: "Οπισθόφυλλο", bg: { color: "#122a58", color2: "#0d1f42" }, els: [
      el({ type: "image", url: snow, alt: "", fit: "cover", x: 0, y: 0, w: 794, h: 1123, opacity: 0.45, locked: true }),
      el({ type: "image", url: X.snowWhite, alt: "", x: 100, y: 110, w: 110, h: 110, opacity: 0.85 }),
      el({ type: "image", url: X.snowWhite, alt: "", x: 600, y: 170, w: 80, h: 80, opacity: 0.6 }),
      el({ type: "image", url: X.santaScene, alt: "Άγιος Βασίλης", x: 187, y: 270, w: 420, h: 280 }),
      el({ type: "text", text: "Καλές γιορτές!", size: 46, weight: 800, color: "#ffffff", align: "center", x: 97, y: 600, w: 600, h: 70 }),
      el({ type: "image", url: X.mistletoe, alt: "", x: 307, y: 690, w: 180, h: 121 }),
      el({ type: "image", url: LOGO_WHITE, alt: "Euronics", x: 267, y: 860, w: 260, h: 45 }),
      el({ type: "text", text: "Τα μεγαλύτερα brands, σε καταστήματα σε όλη την Ελλάδα και στο euronics.gr", size: 16, weight: 500, color: "#dbe4f5", align: "center", x: 97, y: 930, w: 600, h: 60 }),
      el({ type: "text", text: "Demo τεύχος για παρουσίαση. Οι τιμές του flipbook είναι οι τρέχουσες τιμές του eshop.", size: 11, weight: 400, color: "#9fb0d6", align: "center", x: 97, y: 1040, w: 600, h: 30 }),
    ] },
  ];

  const raw: CatalogDoc = {
    key: KEY, title: "Χριστούγεννα 2026 (demo)",
    description: "Δοκιμαστικό γιορτινό τεύχος για παρουσίαση του editor και του flipbook.",
    size: "a4", validFrom: "2026-12-01T00:00:00.000Z", validTo: "2027-01-07T23:59:59.000Z",
    pdf: null, pages,
  };
  const doc = normalizeDoc(raw);
  if (!doc) throw new Error("normalizeDoc απέρριψε το τεύχος");
  const staff = await db.staff.findFirst({ select: { id: true }, orderBy: { id: "asc" } });
  await saveIssueDraft(KEY, doc, staff?.id ?? "xmas-demo-script");
  console.log(`\n✔ Πρόχειρο τεύχος «${doc.title}» με ${doc.pages.length} σελίδες → /admin/katalogoi/${KEY}`);
  console.log(`  Προϊόντα: τεχνολογία ${tech.length}/4 · κουζίνα ${kitchen.length}/4 · σπίτι ${home.length}/2`);
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
