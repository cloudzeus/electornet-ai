// SVG γραφήματα και διαγράμματα για την αναφορά — χρώματα DG (επικυρωμένη σειρά: μπλε, κόκκινο, πράσινο, γκρι, πορτοκαλί)
export const C = { brand: "#E31E2A", brandDark: "#A10A13", brandSoft: "#FFF1F2", ink: "#201F1E", t2: "#5C5C5C", t3: "#8A8A8A", canvas: "#F3F2F1", hover: "#EDEBE9", blue: "#0078D4", blueDark: "#005A9E", blueSoft: "#EFF6FC", green: "#107C10", greenSoft: "#DFF6DD", warn: "#CA5D00", warnSoft: "#FFF4CE", border: "#D1D1D1", line: "#EDEBE9", gray: "#8A8A8A" };
const nf = (n) => Number(n).toLocaleString("el-GR");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** οριζόντιες μπάρες, ταξινομημένες όπως δίνονται */
export function hbar(rows, { w = 640, label = 210, color = C.blue, unit = "", max, valueFmt = nf, bar = 18, gap = 10 } = {}) {
  const m = max ?? Math.max(...rows.map((r) => r.v));
  const plotW = w - label - 70;
  const h = rows.length * (bar + gap) + 8;
  const out = rows.map((r, i) => {
    const y = 4 + i * (bar + gap);
    const bw = Math.max(3, (r.v / m) * plotW);
    const c = r.color ?? color;
    return `<text x="${label - 10}" y="${y + bar / 2 + 4}" text-anchor="end" class="lb">${esc(r.l)}</text>
<path d="M${label},${y} h${bw - 4} a4,4 0 0 1 4,4 v${bar - 8} a4,4 0 0 1 -4,4 h-${bw - 4} z" fill="${c}"/>
<text x="${label + bw + 8}" y="${y + bar / 2 + 4}" class="vl">${valueFmt(r.v)}${unit}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" class="chart-svg"><line x1="${label}" y1="0" x2="${label}" y2="${h}" stroke="${C.border}"/>${out.join("")}</svg>`;
}

/** ντόνατ με ετικέτες στο πλάι */
export function donut(parts, { size = 220, center = "", sub = "" } = {}) {
  const total = parts.reduce((s, p) => s + p.v, 0);
  const r = 80, cx = 110, cy = 110, sw = 34;
  let a = -Math.PI / 2;
  const arcs = parts.map((p) => {
    const da = (p.v / total) * Math.PI * 2;
    const g = parts.length > 1 ? 0.012 : 0;
    const a0 = a + g, a1 = a + da - g;
    a += da;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
    return `<path d="M${p0[0]},${p0[1]} A${r},${r} 0 ${large} 1 ${p1[0]},${p1[1]}" fill="none" stroke="${p.c}" stroke-width="${sw}"/>`;
  });
  const legend = parts.map((p, i) => `<g transform="translate(250,${22 + i * 30})"><rect width="12" height="12" rx="3" fill="${p.c}"/><text x="20" y="11" class="lb2">${esc(p.l)}</text><text x="20" y="25" class="mut">${nf(p.v)} · ${((p.v / total) * 100).toLocaleString("el-GR", { maximumFractionDigits: 1 })}%</text></g>`);
  const lh = 22 + parts.length * 30;
  return `<svg viewBox="0 0 640 ${Math.max(size, lh)}" width="100%" class="chart-svg">${arcs.join("")}<text x="${cx}" y="${cy + 2}" text-anchor="middle" class="big">${center}</text><text x="${cx}" y="${cy + 22}" text-anchor="middle" class="mut">${sub}</text>${legend.join("")}</svg>`;
}

/** χωνί: κάθε επίπεδο μικρότερο */
export function funnel(steps, { w = 640 } = {}) {
  const m = steps[0].v, bh = 44, gap = 10;
  const out = steps.map((s, i) => {
    const bw = Math.max(80, (s.v / m) * (w - 220));
    const x = (w - 220 - bw) / 2;
    const y = i * (bh + gap);
    return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="8" fill="${s.c}"/>
<text x="${x + bw / 2}" y="${y + 28}" text-anchor="middle" class="inbar">${nf(s.v)}</text>
<text x="${w - 205}" y="${y + 19}" class="lb2">${esc(s.l)}</text><text x="${w - 205}" y="${y + 35}" class="mut">${esc(s.d ?? "")}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${steps.length * (bh + gap)}" width="100%" class="chart-svg">${out.join("")}</svg>`;
}

/** στοιβαγμένη μπάρα 100% ανά γραμμή (π.χ. ανά κατηγορία) */
export function stack100(rows, keys, { w = 640, label = 190 } = {}) {
  const plotW = w - label - 50, bh = 18, gap = 12;
  const legend = keys.map((k, i) => `<g transform="translate(${label + i * 130},0)"><rect width="11" height="11" rx="3" fill="${k.c}"/><text x="16" y="10" class="mut">${esc(k.l)}</text></g>`).join("");
  const out = rows.map((r, i) => {
    const y = 26 + i * (bh + gap);
    const tot = keys.reduce((s, k) => s + (r[k.k] ?? 0), 0);
    let x = label;
    const segs = keys.map((k) => {
      const v = r[k.k] ?? 0;
      if (!v) return "";
      const sw = (v / tot) * plotW;
      const s = `<rect x="${x}" y="${y}" width="${Math.max(1, sw - 2)}" height="${bh}" rx="3" fill="${k.c}"/>`;
      x += sw;
      return s;
    }).join("");
    const okPct = ((r[keys[0].k] ?? 0) / tot) * 100;
    return `<text x="${label - 10}" y="${y + 13}" text-anchor="end" class="lb">${esc(r.l)}</text>${segs}<text x="${label + plotW + 8}" y="${y + 13}" class="vl">${okPct.toLocaleString("el-GR", { maximumFractionDigits: 0 })}%</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${26 + rows.length * (bh + gap)}" width="100%" class="chart-svg">${legend}${out.join("")}</svg>`;
}

/** ομαδοποιημένες κάθετες μπάρες: δύο σειρές */
export function groupedBars(groups, series, { w = 640, h = 240 } = {}) {
  const m = Math.max(...groups.flatMap((g) => series.map((s) => g[s.k])));
  const top = 30, bottom = 46, plotH = h - top - bottom;
  const gw = (w - 40) / groups.length, bw = Math.min(46, (gw - 40) / series.length);
  const legend = series.map((s, i) => `<g transform="translate(${40 + i * 170},0)"><rect width="11" height="11" rx="3" fill="${s.c}"/><text x="16" y="10" class="mut">${esc(s.l)}</text></g>`).join("");
  const out = groups.map((g, gi) => {
    const gx = 40 + gi * gw + (gw - series.length * (bw + 4)) / 2;
    const bars = series.map((s, si) => {
      const v = g[s.k], bh = (v / m) * plotH, x = gx + si * (bw + 4), y = top + plotH - bh;
      return `<path d="M${x},${top + plotH} v-${bh - 4} a4,4 0 0 1 4,-4 h${bw - 8} a4,4 0 0 1 4,4 v${bh - 4} z" fill="${s.c}"/><text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" class="vl">${nf(v)}</text>`;
    }).join("");
    return `${bars}<text x="${40 + gi * gw + gw / 2}" y="${top + plotH + 20}" text-anchor="middle" class="lb">${esc(g.l)}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" class="chart-svg">${legend}<line x1="30" y1="${top + plotH}" x2="${w - 10}" y2="${top + plotH}" stroke="${C.border}"/>${out.join("")}</svg>`;
}

/** dumbbell: δύο τιμές ανά γραμμή */
export function dumbbell(rows, { w = 640, label = 250, a = "Νέο e-shop", b = "euronics.gr" } = {}) {
  const vals = rows.flatMap((r) => [r.a, r.b]);
  const lo = Math.floor(Math.min(...vals) / 100) * 100, hi = Math.ceil(Math.max(...vals) / 100) * 100;
  const plotW = w - label - 30, rh = 24;
  const X = (v) => label + ((v - lo) / (hi - lo)) * plotW;
  const legend = `<g transform="translate(${label},0)"><circle cx="5" cy="6" r="5" fill="${C.blue}"/><text x="14" y="10" class="mut">${a}</text><circle cx="135" cy="6" r="5" fill="${C.warn}"/><text x="144" y="10" class="mut">${b}</text></g>`;
  const out = rows.map((r, i) => {
    const y = 30 + i * rh;
    return `<text x="${label - 10}" y="${y + 4}" text-anchor="end" class="lb">${esc(r.l)}</text><line x1="${X(r.a)}" y1="${y}" x2="${X(r.b)}" y2="${y}" stroke="${C.border}" stroke-width="2"/><circle cx="${X(r.a)}" cy="${y}" r="5.5" fill="${C.blue}" stroke="#fff" stroke-width="2"/><circle cx="${X(r.b)}" cy="${y}" r="5.5" fill="${C.warn}" stroke="#fff" stroke-width="2"/>`;
  });
  const ticks = [];
  for (let v = lo; v <= hi; v += (hi - lo) / 4) ticks.push(`<line x1="${X(v)}" y1="22" x2="${X(v)}" y2="${30 + rows.length * rh - 10}" stroke="${C.line}"/><text x="${X(v)}" y="${30 + rows.length * rh + 4}" text-anchor="middle" class="mut">${nf(Math.round(v))} €</text>`);
  return `<svg viewBox="0 0 ${w} ${40 + rows.length * rh}" width="100%" class="chart-svg">${legend}${ticks.join("")}${out.join("")}</svg>`;
}

/** μία οριζόντια μπάρα αναλογίας (μέρος / σύνολο) */
export function ratioBar(parts, { w = 640 } = {}) {
  const total = parts.reduce((s, p) => s + p.v, 0);
  let x = 0;
  const segs = parts.map((p) => { const sw = (p.v / total) * w; const s = `<rect x="${x}" y="0" width="${Math.max(1, sw - 2)}" height="30" rx="4" fill="${p.c}"/>${sw > 70 ? `<text x="${x + 10}" y="20" class="inbar-s">${nf(p.v)}</text>` : ""}`; x += sw; return s; }).join("");
  x = 0;
  const lbls = parts.map((p, i) => `<g transform="translate(${i * (w / parts.length)},44)"><rect width="11" height="11" rx="3" fill="${p.c}"/><text x="16" y="10" class="mut">${esc(p.l)} · ${((p.v / total) * 100).toLocaleString("el-GR", { maximumFractionDigits: 1 })}%</text></g>`).join("");
  return `<svg viewBox="0 0 ${w} 62" width="100%" class="chart-svg">${segs}${lbls}</svg>`;
}

// ── διαγράμματα (κουτιά + βέλη)
const box = (x, y, w, h, title, lines = [], { c = C.blue, fill = "#fff", eyebrow = "" } = {}) => `<g filter="url(#sh)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${C.border}"/></g><rect x="${x}" y="${y}" width="4" height="${h}" rx="2" fill="${c}"/>
${eyebrow ? `<text x="${x + 14}" y="${y + 18}" class="eb" fill="${c}">${esc(eyebrow)}</text>` : ""}<text x="${x + 14}" y="${y + (eyebrow ? 36 : 22)}" class="bt">${esc(title)}</text>${lines.map((l, i) => `<text x="${x + 14}" y="${y + (eyebrow ? 54 : 40) + i * 15}" class="bl">${esc(l)}</text>`).join("")}`;
const arrow = (x1, y1, x2, y2, label = "", c = C.t2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1.8" marker-end="url(#ar)"/>${label ? `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 7}" text-anchor="middle" class="al">${esc(label)}</text>` : ""}`;
const defs = `<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity="0.10"/><feDropShadow dx="0" dy="6" stdDeviation="10" flood-opacity="0.06"/></filter><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${C.t2}"/></marker></defs>`;
export const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="100%" class="diagram">${defs}${body}</svg>`;
export { box, arrow };

export const diagSync = () => svg(680, 330, `
${box(10, 20, 170, 150, "SoftOne ERP", ["MTRL · είδη", "MTREXTRA · Τιμή Web,", "  Εξαίρεση Web", "MTRBALSHEET · απόθεμα", "SPCS · Set ειδών", "CCCAVAIL · κείμενο"], { c: C.brand, eyebrow: "ΠΗΓΗ" })}
${arrow(182, 95, 250, 95, "GetTable")}
<text x="216" y="113" text-anchor="middle" class="al">ανάγνωση</text>
${box(252, 20, 170, 150, "Καθρέφτης", ["9.278 είδη", "720 σετ", "τιμές & ιστορικό τιμών", "απόθεμα ανά αποθήκη", "κατηγορίες & χαρακτηρ."], { c: C.blue, eyebrow: "ΒΑΣΗ E-SHOP" })}
${arrow(424, 95, 492, 95, "προβολή")}
${box(494, 20, 176, 150, "Βιτρίνα e-shop", ["κανόνες ορατότητας", "κανόνες διαθεσιμότητας", "σετ & συνδυασμοί", "φίλτρα & αναζήτηση", "euronics.dgsoft.gr"], { c: C.green, eyebrow: "ΠΕΛΑΤΗΣ" })}
${box(10, 210, 660, 100, "Αυτόματες εργασίες μέσα στην εφαρμογή", ["Τιμές SoftOne (Τιμή Web): κάθε 10′  ·  Διαστάσεις & βάρος: κάθε 10′  ·  Κατάλογος (απόθεμα, Εξαίρεση Web, σετ): κάθε 30′", "Πλήρης συγχρονισμός: 03:30  ·  Πίνακες αναφοράς: 03:00  ·  Δύο εργασίες δεν τρέχουν ποτέ μαζί", "Κάθε εργασία γράφει ιστορικό και μήνυμα στα ελληνικά · «Τρέξε τώρα» και «Παύση» από τη Διαχείριση"], { c: C.warn, eyebrow: "ΧΡΟΝΟΠΡΟΓΡΑΜΜΑΤΙΣΜΟΣ" })}
${arrow(340, 208, 340, 174)}`);

export const diagSchedule = () => {
  const w = 680, x0 = 160, pw = 500, X = (h) => x0 + (h / 24) * pw;
  const rows = [
    { l: "Τιμές SoftOne", every: 1 / 6, c: C.blue },
    { l: "Διαστάσεις & βάρος", every: 1 / 6, c: C.blue },
    { l: "Κατάλογος (αλλαγές)", every: 0.5, c: C.green },
    { l: "Πίνακες αναφοράς", at: 3, c: C.warn },
    { l: "Πλήρης συγχρονισμός", at: 3.5, c: C.brand },
  ];
  let b = "";
  for (let h = 0; h <= 24; h += 3) b += `<line x1="${X(h)}" y1="18" x2="${X(h)}" y2="${30 + rows.length * 30}" stroke="${C.line}"/><text x="${X(h)}" y="12" text-anchor="middle" class="mut">${String(h).padStart(2, "0")}:00</text>`;
  rows.forEach((r, i) => {
    const y = 34 + i * 30;
    b += `<text x="${x0 - 10}" y="${y + 4}" text-anchor="end" class="lb">${r.l}</text>`;
    if (r.every) for (let t = 0; t < 24; t += r.every) b += `<rect x="${X(t)}" y="${y - 6}" width="${r.every < 0.2 ? 1.4 : 2.4}" height="12" fill="${r.c}"/>`;
    else b += `<circle cx="${X(r.at)}" cy="${y}" r="6" fill="${r.c}"/><text x="${X(r.at) + 12}" y="${y + 4}" class="vl">${String(Math.floor(r.at)).padStart(2, "0")}:${r.at % 1 ? "30" : "00"}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${40 + rows.length * 30}" width="100%" class="chart-svg">${b}</svg>`;
};

export const diagRecon = () => svg(680, 300, `
${box(10, 10, 200, 76, "SoftOne", ["9.278 είδη · 720 Set ειδών", "απόθεμα ανά αποθήκη, Τιμή Web"], { c: C.brand, eyebrow: "ΠΗΓΗ 1" })}
${box(10, 104, 200, 76, "Νέο e-shop", ["κάθε προϊόν και σετ της βιτρίνας", "διαθεσιμότητα, τιμή, σύνδεσμος"], { c: C.blue, eyebrow: "ΠΗΓΗ 2" })}
${box(10, 198, 200, 76, "Υφιστάμενο euronics.gr", ["2.180 σελίδες προϊόντων (sitemap)", "0 σφάλματα ανάγνωσης"], { c: C.warn, eyebrow: "ΠΗΓΗ 3" })}
${arrow(212, 48, 262, 130)}${arrow(212, 142, 262, 142)}${arrow(212, 236, 262, 154)}
${box(264, 92, 190, 100, "Αντιστοίχιση ανά MTRL", ["κάθε σελίδα του υφιστάμενου", "γράφει «BarCode … - MTRL»", "→ 1 προς 1 με το SoftOne"], { c: C.ink, eyebrow: "ΤΑΥΤΟΤΗΤΑ" })}
${arrow(456, 142, 496, 142)}
${box(498, 40, 172, 204, "Σύγκριση ανά είδος", ["1. φαίνεται ή όχι", "2. διαθεσιμότητα", "3. τιμή", "4. αιτία όταν λείπει", "", "→ Excel με 4 φύλλα", "   και φίλτρα σε κάθε στήλη"], { c: C.green, eyebrow: "ΑΠΟΤΕΛΕΣΜΑ" })}`);

export const diagVisibility = () => {
  const gates = [
    ["1", "Ενεργό στο SoftOne", "καρτέλα είδους"],
    ["2", "Χωρίς «Εξαίρεση Web»", "MTREXTRA.BOOL04"],
    ["3", "Τιμή Web > 0", "MTREXTRA.NUM04"],
    ["4", "Ορατή φωτογραφία", "Διαχείριση › Κατάλογος"],
    ["5", "Πωλείται και μόνο του", "π.χ. όχι η εσωτ. μονάδα"],
  ];
  let b = "";
  gates.forEach((g, i) => {
    const x = 6 + i * 134;
    b += box(x, 20, 122, 86, g[1].length > 18 ? g[1].slice(0, 18) : g[1], [g[1].length > 18 ? g[1].slice(18).trim() : "", g[2]].filter(Boolean), { c: i < 3 ? C.brand : C.blue, eyebrow: `ΚΑΝΟΝΑΣ ${g[0]}` });
    if (i < gates.length - 1) b += arrow(x + 123, 63, x + 133, 63);
  });
  b += `<text x="6" y="132" class="mut">Κανόνες 1–3: ορίζονται στο SoftOne · Κανόνες 4–5: στη Διαχείριση του e-shop · Αν περάσει όλους → εμφανίζεται στη βιτρίνα</text>`;
  return svg(680, 140, b);
};

export const diagAvail = () => svg(680, 250, `
${box(10, 10, 190, 70, "Κείμενο διαθεσιμότητας", ["CCCAVAIL του είδους στο SoftOne", "υπερισχύει όταν υπάρχει"], { c: C.brand, eyebrow: "ΒΗΜΑ 1" })}
${arrow(202, 45, 238, 45, "αλλιώς")}
${box(240, 10, 190, 70, "Κανόνας Διαχείρισης", ["ανά μάρκα, κατηγορία ή απόθεμα", "Κατάλογος › Διαθεσιμότητα"], { c: C.blue, eyebrow: "ΒΗΜΑ 2" })}
${arrow(432, 45, 468, 45, "αλλιώς")}
${box(470, 10, 200, 70, "Απόθεμα πωλήσιμων αποθηκών", ["όλες εκτός 2, 9, 55, 90, 91, 99, 1000", "και των προμηθευτών (π.χ. 56)"], { c: C.green, eyebrow: "ΒΗΜΑ 3" })}
${arrow(570, 82, 570, 112)}
${box(470, 114, 200, 40, "6+ τεμάχια", ["«Άμεσα διαθέσιμο»"], { c: C.green })}
${box(470, 160, 200, 40, "1–5 τεμάχια", ["«Διαθέσιμο σε 2-4 εργάσιμες ημέρες»"], { c: C.warn })}
${box(470, 206, 200, 40, "0 τεμάχια", ["«Διαθέσιμο κατόπιν παραγγελίας»"], { c: C.gray })}
${box(10, 114, 420, 132, "Σετ και φίλτρο «Άμεσα διαθέσιμα»", ["Το σετ παίρνει τη φράση του κύριου είδους του.", "Το σετ είναι «Άμεσα» μόνο όταν υπάρχουν όλα του τα μέλη.", "«Τελευταία N τεμάχια» εμφανίζεται μόνο δίπλα σε «Άμεσα».", "Το φίλτρο «Άμεσα διαθέσιμα» ακολουθεί ακριβώς ό,τι βλέπει ο πελάτης.", "Αλλαγή ορίου (π.χ. 6 → 4) = ένας κανόνας στη Διαχείριση, χωρίς κώδικα."], { c: C.ink, eyebrow: "ΕΙΔΙΚΕΣ ΠΕΡΙΠΤΩΣΕΙΣ" })}`);

export const diagShipping = () => svg(680, 250, `
${box(10, 10, 300, 52, "1 · Περιοχή χωρίς συμφωνημένη τιμή", ["→ «Κατόπιν συνεννόησης», χωρίς πληρωμή"], { c: C.gray })}
${arrow(160, 64, 160, 80, "")}
${box(10, 82, 300, 52, "2 · Τιμολογημένη περιοχή (32 περιοχές)", ["→ χρέωση, ακόμη κι αν υπάρχει κατάστημα"], { c: C.warn })}
${arrow(160, 136, 160, 152)}
${box(10, 154, 300, 52, "3 · Περιοχή με κατάστημα Euronics", ["→ Δωρεάν, χωρίς ελάχιστο ποσό καλαθιού"], { c: C.green })}
${arrow(160, 208, 160, 222)}
<text x="20" y="240" class="bt">4 · Οπουδήποτε αλλού → χρέωση courier</text>
${box(350, 10, 320, 196, "Πώς ορίζεται η «περιοχή»", ["Ίδιος Τ.Κ. ή ίδια πόλη (τρία πρώτα ψηφία).", "Στα νησιά μετρά μόνο ο ακριβής Τ.Κ.", "(το 840xx απλώνεται σε δέκα νησιά).", "", "Η κάλυψη βγαίνει από το μητρώο καταστημάτων:", "287 ενεργά καταστήματα → 206 Τ.Κ.", "→ 562 από τους 1.201 ελληνικούς Τ.Κ.", "", "Νέο κατάστημα = νέα δωρεάν περιοχή,", "χωρίς αλλαγή κώδικα."], { c: C.blue, eyebrow: "ΚΑΝΟΝΑΣ" })}`);

export const diagCheckout = () => {
  const st = [["Καλάθι", "Μερικό σύνολο", C.gray], ["Τ.Κ. πρώτος", "μεταφορικά αμέσως", C.blue], ["Τρόπος παράδοσης", "κατάστημα πρώτο", C.green], ["Στοιχεία", "ώρες επικοινωνίας", C.blue], ["Πληρωμή", "κάρτα, IRIS, κ.ά.", C.brand], ["Επιβεβαίωση", "email · SoftOne", C.ink]];
  let b = "";
  st.forEach((s, i) => { const x = 4 + i * 113; b += box(x, 14, 102, 66, s[0], [s[1]], { c: s[2], eyebrow: `ΒΗΜΑ ${i + 1}` }); if (i < st.length - 1) b += arrow(x + 103, 47, x + 112, 47); });
  return svg(680, 92, b);
};

export const diagWarranty = () => svg(680, 120, `
${box(4, 14, 150, 92, "Επιλέξιμο είδος", ["CCCWARRANTY στο", "SoftOne = δέχεται", "επέκταση"], { c: C.blue, eyebrow: "SOFTONE" })}
${arrow(156, 60, 176, 60)}
${box(178, 14, 150, 92, "Προαιρετική επιλογή", ["σελίδα προϊόντος", "και καλάθι, με", "την τιμή δίπλα"], { c: C.green, eyebrow: "ΠΕΛΑΤΗΣ" })}
${arrow(330, 60, 350, 60)}
${box(352, 14, 150, 92, "Υπολογισμός", ["15,5% της τιμής", "της συσκευής, πάντα", "από τον server"], { c: C.brand, eyebrow: "ΧΡΕΩΣΗ" })}
${arrow(504, 60, 524, 60)}
${box(526, 14, 150, 92, "Παραγγελία", ["γραμμή ΕΓΓΥΗΣΗ", "«Οι συσκευές μου»", "υπενθυμίσεις email/SMS"], { c: C.ink, eyebrow: "ΜΕΤΑ" })}`);

export const diagGoLive = () => {
  const items = [["Ασφάλεια", "Next.js 16.4.6", C.brand], ["Build", "154 σελίδες", C.blue], ["Tests", "1.227 / 1.227", C.green], ["Σελίδες", "30 × 2 οθόνες", C.blue], ["Ταμείο", "22 Τ.Κ. · 10 ροές", C.green], ["Κατάλογος", "2.180 σελίδες", C.warn]];
  let b = "";
  items.forEach((s, i) => { const x = 4 + i * 113; b += box(x, 14, 104, 66, s[0], [s[1]], { c: s[2], eyebrow: "✓ ΕΛΕΓΧΟΣ" }); });
  return svg(680, 92, b);
};
