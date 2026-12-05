"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { audit } from "@/lib/rbac/audit";
import { newCatalogDoc, normalizeDoc, productIdsOf, uid, type CatalogDoc } from "@/lib/katalogos/model";
import { deleteIssue, getIssueDoc, publishIssue, saveIssueDraft, unpublishIssue } from "@/lib/katalogos/store";
import { catProducts } from "@/lib/katalogos/products";
import { generateIssuePdf } from "@/lib/katalogos/pdf";
import type { CatProduct } from "@/lib/katalogos/render";

/** Ίδια δικαιώματα με τις ζώνες σελίδων: γράφει όποιος έχει cms.pages.write, δημοσιεύει όποιος έχει και cms.publish. */
const PERM = "cms.pages.write";
const PUBLISH = "cms.publish";

const slugify = (s: string) =>
  s.toLocaleLowerCase("el-GR").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[αά]/g, "a").replace(/β/g, "v").replace(/γ/g, "g").replace(/δ/g, "d").replace(/ε|έ/g, "e").replace(/ζ/g, "z").replace(/[ηή]/g, "i").replace(/θ/g, "th")
    .replace(/[ιίϊΐ]/g, "i").replace(/κ/g, "k").replace(/λ/g, "l").replace(/μ/g, "m").replace(/ν/g, "n").replace(/ξ/g, "x").replace(/[οό]/g, "o").replace(/π/g, "p")
    .replace(/ρ/g, "r").replace(/[σς]/g, "s").replace(/τ/g, "t").replace(/[υύϋΰ]/g, "y").replace(/φ/g, "f").replace(/χ/g, "ch").replace(/ψ/g, "ps").replace(/[ωώ]/g, "o")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "katalogos";

export async function createIssueAction(titleRaw: string) {
  const user = await requirePermission(PERM);
  const title = titleRaw.trim().slice(0, 160) || "Νέος κατάλογος";
  let key = slugify(title);
  if (await getIssueDoc(key)) key = `${key}-${uid().slice(-4)}`;
  await saveIssueDraft(key, newCatalogDoc(key, title), user.id);
  await audit(user.id, "cms.katalogos.create", "CmsDocument", `catalog.issues/${key}`, null, { key, title });
  redirect(`/admin/katalogoi/${encodeURIComponent(key)}`);
}

export async function duplicateIssueAction(key: string) {
  const user = await requirePermission(PERM);
  const doc = await getIssueDoc(key);
  if (!doc?.draft) throw new Error("Δεν βρέθηκε το τεύχος.");
  const next = `${key.replace(/-antigrafo(-[a-z0-9]+)?$/, "")}-antigrafo-${uid().slice(-4)}`;
  const copy: CatalogDoc = { ...doc.draft, key: next, title: `${doc.draft.title} (αντίγραφο)`, pdf: null, pages: doc.draft.pages.map((p) => ({ ...p, id: uid(), els: p.els.map((e) => ({ ...e, id: uid(), ...(e.type === "zone" ? { items: e.items.map((it) => ({ ...it, id: uid() })) } : {}) })) })) as CatalogDoc["pages"] };
  await saveIssueDraft(next, copy, user.id);
  await audit(user.id, "cms.katalogos.duplicate", "CmsDocument", `catalog.issues/${next}`, null, { from: key });
  redirect(`/admin/katalogoi/${encodeURIComponent(next)}`);
}

export async function deleteIssueAction(key: string) {
  const user = await requirePermission(PERM);
  const doc = await getIssueDoc(key);
  if (doc?.published) {
    if (!can(user.permissions, PUBLISH)) redirect(`/admin/forbidden?need=${PUBLISH}`);
    revalidatePath("/katalogos");
  }
  await deleteIssue(key);
  await audit(user.id, "cms.katalogos.delete", "CmsDocument", `catalog.issues/${key}`, doc?.draft ?? null, null);
  revalidatePath("/admin/katalogoi");
}

export async function saveIssueAction(key: string, raw: unknown): Promise<{ ok: boolean; at?: string; message?: string }> {
  const user = await requirePermission(PERM);
  const doc = normalizeDoc(raw);
  if (!doc || doc.key !== key) return { ok: false, message: "Μη έγκυρα δεδομένα τεύχους." };
  const r = await saveIssueDraft(key, doc, user.id);
  return { ok: true, at: r.updatedAt.toISOString() };
}

/** Τα στοιχεία προϊόντων για τον editor (τιμές/φωτογραφίες όπως ισχύουν τώρα). */
export async function issueProductsAction(ids: string[]): Promise<Record<string, CatProduct>> {
  await requirePermission(PERM);
  return catProducts(ids.slice(0, 400));
}

export async function publishIssueAction(key: string): Promise<{ ok: boolean; message: string }> {
  const user = await requirePermission(PERM);
  if (!can(user.permissions, PUBLISH)) redirect(`/admin/forbidden?need=${PUBLISH}`);
  const doc = await getIssueDoc(key);
  if (!doc?.draft) return { ok: false, message: "Δεν υπάρχει πρόχειρο." };
  if (!doc.draft.pages.length) return { ok: false, message: "Ο κατάλογος δεν έχει σελίδες." };
  const ids = productIdsOf(doc.draft);
  const found = await catProducts(ids);
  const gone = ids.filter((i) => !found[i]);
  if (gone.length) return { ok: false, message: `${gone.length} προϊόντα του καταλόγου δεν υπάρχουν πια ή δεν έχουν τιμή — αντικατάστησέ τα πριν τη δημοσίευση.` };
  // PDF από το πρόχειρο, πριν τη δημοσίευση — αποτυχία PDF δεν μπλοκάρει το τεύχος, απλώς το λέμε.
  let pdfMsg = "";
  try {
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
    const { url } = await generateIssuePdf(origin, key, doc.draft.size);
    await saveIssueDraft(key, { ...doc.draft, pdf: { url, at: new Date().toISOString() } }, user.id);
  } catch (e) {
    pdfMsg = ` Το PDF δεν δημιουργήθηκε (${e instanceof Error ? e.message.split("\n")[0].slice(0, 120) : "σφάλμα"}) — η σελίδα flipbook δουλεύει κανονικά.`;
  }
  await publishIssue(key, user.id);
  await audit(user.id, "cms.katalogos.publish", "CmsDocument", `catalog.issues/${key}`, doc.published, doc.draft);
  revalidatePath("/katalogos");
  revalidatePath(`/katalogos/${key}`);
  return { ok: true, message: `Δημοσιεύτηκε — ο κατάλογος φαίνεται στο /katalogos/${key}.${pdfMsg}` };
}

export async function unpublishIssueAction(key: string): Promise<{ ok: boolean; message: string }> {
  const user = await requirePermission(PERM);
  if (!can(user.permissions, PUBLISH)) redirect(`/admin/forbidden?need=${PUBLISH}`);
  const doc = await getIssueDoc(key);
  await unpublishIssue(key, user.id);
  await audit(user.id, "cms.katalogos.unpublish", "CmsDocument", `catalog.issues/${key}`, doc?.published ?? null, null);
  revalidatePath("/katalogos");
  revalidatePath(`/katalogos/${key}`);
  return { ok: true, message: "Αποσύρθηκε — δεν φαίνεται πια δημόσια. Το πρόχειρο μένει." };
}
