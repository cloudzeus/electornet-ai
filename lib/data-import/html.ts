// HTML → απλό κείμενο — καθαρή TS, χωρίς project imports (μετακινήθηκε από lib/softone/describe.ts).

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', "#39": "'", apos: "'", lt: "<", gt: ">", deg: "°", euro: "€", middot: "·", bull: "•", ndash: "–", mdash: "—", laquo: "«", raquo: "»" };

/** HTML → απλό κείμενο με παραγράφους. Τα script/style/iframe φεύγουν μαζί με το περιεχόμενό τους. */
export function toPlainText(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|noscript)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\s*(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/ul|\/ol)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? (/^#\d+$/.test(e) ? String.fromCodePoint(Number(e.slice(1))) : m))
    .replace(/\r/g, "")
    .split("\n").map((l) => l.replace(/[ \t ]+/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Κανόνας «μοιάζει με ετικέτα» (≤ 7 λέξεις, όχι μόνο αριθμός, όχι URL, όχι πρόταση): «https://…», ώρες «10:30» δεν είναι χαρακτηριστικά. */
export function looksLikeSpecLabel(label: string, value: string): boolean {
  return label.split(/\s+/).filter(Boolean).length <= 7 && !/https?$/i.test(label) && !/^\d+$/.test(label) && !value.startsWith("//") && !/[.!;]\s/.test(label);
}
