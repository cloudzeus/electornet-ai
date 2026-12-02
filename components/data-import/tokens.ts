/**
 * Χρώματα των components εισαγωγής: μικρό σύνολο `--di-*` με fallback στις μεταβλητές του shadcn, ώστε να δουλεύουν σε κάθε
 * project· το project τα αντιστοιχίζει στα δικά του χρώματα σε ένα σημείο (globals.css). Τυπογραφία μόνο με `--fs-*`.
 */
export const di = {
  accent: "var(--di-accent, var(--primary))",
  accentInk: "var(--di-accent-ink, var(--primary))",
  accentSoft: "var(--di-accent-soft, var(--muted))",
  ok: "var(--di-ok, #1e7b3c)",
  warn: "var(--di-warn, #b5761a)",
  warnSoft: "var(--di-warn-soft, #fbf0db)",
  warnInk: "var(--di-warn-ink, #73480a)",
  reco: "var(--di-reco, #fff6cc)",
  recoLine: "var(--di-reco-line, #f0dc8a)",
  why: "var(--di-why, #fffbea)",
  okSoft: "var(--di-ok-soft, #e6f2ea)",
  okInk: "var(--di-ok-ink, #1d5a33)",
  badSoft: "var(--di-bad-soft, #fbe9e6)",
  badInk: "var(--di-bad-ink, #8f2414)",
  whyLine: "var(--di-why-line, #f3e4a6)",
} as const;

/** Χρώμα ανά κατάσταση γραμμής (RowStatus του lib/data-import) — πάντα με όνομα και αριθμό δίπλα, ποτέ μόνο του. */
export const statusColor = {
  create: "var(--di-new, var(--primary))",
  fill: "var(--di-fill, #2f8f5b)",
  update: "var(--di-update, #d39a2c)",
  unchanged: "var(--di-same, #b9bec8)",
  problem: "var(--di-problem, var(--destructive))",
} as const;

/** Προσαρμογή του shadcn Button: στόχος αφής 44px, ρευστή γραμματοσειρά, μόνο χρώματα στο transition. */
export const BTN = "h-auto min-h-11 gap-2 rounded-[10px] px-4 font-semibold text-[length:var(--fs-15)] transition-colors touch-manipulation whitespace-normal text-center";
