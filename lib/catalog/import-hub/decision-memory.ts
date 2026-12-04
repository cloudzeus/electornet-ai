import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { embedTexts, toVector } from "@/lib/vector/embed";
import { searchVector } from "@/lib/vector";
import { categoryMemoryKey, labelNorm } from "@/lib/data-import";
import { DECISION_KIND, decisionText, pickHint, LABEL_KIND, labelText, pickLabelHint, type Decision, type DecisionHint, type DecisionMeta, type LabelDecision, type LabelHint, type LabelMeta } from "./decision-memory-core";

/** Ένα κλειδί ανά διαδρομή (κανονικοποιημένη, όπως η μνήμη κατηγοριών): η νεότερη απόφαση για την ίδια διαδρομή αντικαθιστά την παλιά. */
export const decisionRef = (path: string) => createHash("sha1").update(categoryMemoryKey(path)).digest("hex");

/** Ένα embedding ανά έγγραφο, όλα σε μία κλήση· upsert ανά (kind, refId) — η νεότερη απόφαση αντικαθιστά την παλιά. */
async function upsertDocs(kind: string, docs: { ref: string; title: string; text: string; meta: object }[]) {
  if (!docs.length) return;
  const { vectors } = await embedTexts(docs.map((d) => d.text));
  for (const [i, d] of docs.entries()) {
    await db.$executeRawUnsafe(
      `INSERT INTO "VectorDoc" (id, kind, "refId", title, text, meta, hash, dims, embedding, stale, "embeddedAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $3, $7, $8::vector, false, now(), now())
       ON CONFLICT (kind, "refId") DO UPDATE SET title = EXCLUDED.title, text = EXCLUDED.text, meta = EXCLUDED.meta, embedding = EXCLUDED.embedding, dims = EXCLUDED.dims, stale = false, "embeddedAt" = now(), "updatedAt" = now()`,
      randomUUID(), kind, d.ref, d.title.slice(0, 120), d.text, JSON.stringify(d.meta), vectors[i].length, toVector(vectors[i]),
    );
  }
}

/**
 * Γράφει τις αποφάσεις στη μνήμη RAG (VectorDoc, kind "import-decision"). Ένα embedding ανά απόφαση, όλα σε μία κλήση
 * (~0,02 $ ανά 1.000). Αποτυχία embedding (π.χ. χωρίς κλειδί AI) = καμία εγγραφή, ο οδηγός συνεχίζει.
 */
export async function rememberDecisions(list: Decision[], file: string | null): Promise<number> {
  if (!list.length) return 0;
  const cats = new Map((await db.category.findMany({ where: { id: { in: list.flatMap((d) => (d.categoryId ? [d.categoryId] : [])) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  const valid = list.filter((d) => d.decision !== "category" || cats.has(d.categoryId!));
  if (!valid.length) return 0;
  const at = new Date().toISOString();
  await upsertDocs(DECISION_KIND, valid.map((d) => ({
    ref: decisionRef(d.path), title: d.path, text: decisionText(d.path, d.names),
    meta: { decision: d.decision, categoryId: d.categoryId ?? null, label: d.categoryId ? cats.get(d.categoryId) ?? null : null, path: d.path, file: file?.slice(0, 200) ?? null, at } satisfies DecisionMeta,
  })));
  return valid.length;
}

/**
 * Για κάθε διαδρομή χωρίς απόφαση από τη μνήμη: η πιο παρόμοια προηγούμενη απόφαση (οποιουδήποτε προμηθευτή), ή τίποτα.
 * Μία κλήση embedding για όλες τις διαδρομές· αναζήτηση ανά διαδρομή. Χωρίς αποφάσεις στη μνήμη → καμία κλήση AI.
 */
export async function similarDecisions(paths: { key: string; path: string; names: string[] }[]): Promise<Map<string, DecisionHint>> {
  const out = new Map<string, DecisionHint>();
  if (!paths.length) return out;
  if (!(await db.vectorDoc.count({ where: { kind: DECISION_KIND } }))) return out;
  const { vectors } = await embedTexts(paths.map((p) => decisionText(p.path, p.names)));
  await Promise.all(paths.map(async (p, i) => {
    const hits = await searchVector(decisionText(p.path, p.names), { kind: DECISION_KIND, activeOnly: false }, 4, vectors[i]);
    const h = pickHint(hits, decisionRef(p.path));
    if (h) out.set(p.key, h);
  }));
  return out;
}

// ---------- ετικέτες κελιού χαρακτηριστικών ----------

/** Μία απόφαση ανά (ομάδα, ετικέτα): η νεότερη αντικαθιστά την παλιά. */
export const labelRef = (groupId: number, label: string) => createHash("sha1").update(`${groupId}|${labelNorm(label)}`).digest("hex");

/** Οι ρητές αποφάσεις ετικετών (στόχος ή «Αγνόηση») → VectorDoc "import-label". Αποτυχία embedding = καμία εγγραφή. */
export async function rememberLabelDecisions(list: LabelDecision[], file: string | null): Promise<number> {
  const at = new Date().toISOString();
  await upsertDocs(LABEL_KIND, list.map((d) => ({
    ref: labelRef(d.groupId, d.label), title: `${d.label} → ${d.targetName}`, text: labelText(d.label, d.samples),
    meta: { label: d.label, target: d.target, targetName: d.targetName, groupId: d.groupId, group: d.group, file: file?.slice(0, 200) ?? null, at } satisfies LabelMeta,
  })));
  return list.length;
}

/**
 * Για ετικέτες χωρίς πρόταση: η πιο κοντινή προηγούμενη απόφαση (κάθε ομάδας, κάθε προμηθευτή) — μόνο αν ο στόχος της υπάρχει στην
 * ομάδα της ετικέτας (ίδιο κλειδί ή ίδιο όνομα) ή είναι «Αγνόηση». Μία κλήση embedding· χωρίς αποφάσεις στη μνήμη → καμία κλήση AI.
 */
export async function similarLabels(items: { id: string; groupId: number; label: string; samples: string[]; targets: { key: string; name: string }[] }[]): Promise<Map<string, LabelHint & { key: string }>> {
  const out = new Map<string, LabelHint & { key: string }>();
  if (!items.length || !(await db.vectorDoc.count({ where: { kind: LABEL_KIND } }))) return out;
  const { vectors } = await embedTexts(items.map((x) => labelText(x.label, x.samples)));
  await Promise.all(items.map(async (x, i) => {
    const hits = await searchVector(labelText(x.label, x.samples), { kind: LABEL_KIND, activeOnly: false }, 6, vectors[i]);
    const local = (m: LabelMeta) => (m.target === "ignore" ? "ignore" : x.targets.find((t) => t.key === m.target || labelNorm(t.name) === labelNorm(m.targetName))?.key ?? null);
    const h = pickLabelHint(hits, labelRef(x.groupId, x.label), local);
    if (h) out.set(x.id, h);
  }));
  return out;
}
