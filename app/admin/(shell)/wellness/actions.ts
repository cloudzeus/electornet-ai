"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { audit } from "@/lib/rbac/audit";
import { getProductsByIds } from "@/lib/data/repo";
import { normalizeWellness, type WellnessDoc } from "@/lib/wellness/model";
import { COLLECTION, getWellnessDoc, publishWellness, saveWellnessDraft, unpublishWellness } from "@/lib/wellness/store";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";

/** Ίδια δικαιώματα με τις υπόλοιπες σελίδες περιεχομένου. */
const PERM = "cms.pages.write";
const PUBLISH = "cms.publish";
const TARGET = `${COLLECTION}/wellness`;

const revalidate = () => { revalidatePath("/wellness"); revalidatePath("/wellness/ypologistes"); };

export async function saveWellnessAction(raw: unknown): Promise<{ ok: boolean; at?: string }> {
  const user = await requirePermission(PERM);
  const doc: WellnessDoc = normalizeWellness(raw);
  const r = await saveWellnessDraft(doc, user.id);
  return { ok: true, at: r.updatedAt.toISOString() };
}

export async function publishWellnessAction(raw: unknown): Promise<{ ok: boolean; message: string }> {
  const user = await requirePermission(PERM);
  if (!can(user.permissions, PUBLISH)) redirect(`/admin/forbidden?need=${PUBLISH}`);
  const doc = normalizeWellness(raw);
  await saveWellnessDraft(doc, user.id);
  const before = (await getWellnessDoc()).published;
  await publishWellness(user.id);
  await audit(user.id, "cms.wellness.publish", "CmsDocument", TARGET, before, doc);
  revalidate();
  return { ok: true, message: doc.visible ? "Δημοσιεύτηκε — η ενότητα φαίνεται στο /wellness." : "Δημοσιεύτηκε ως κρυφή — η σελίδα /wellness δεν απαντά." };
}

export async function unpublishWellnessAction(): Promise<{ ok: boolean; message: string }> {
  const user = await requirePermission(PERM);
  if (!can(user.permissions, PUBLISH)) redirect(`/admin/forbidden?need=${PUBLISH}`);
  const before = (await getWellnessDoc()).published;
  await unpublishWellness(user.id);
  await audit(user.id, "cms.wellness.unpublish", "CmsDocument", TARGET, before, null);
  revalidate();
  return { ok: true, message: "Αποσύρθηκε — το /wellness δεν φαίνεται πια. Το πρόχειρο μένει." };
}

/** Στοιχεία προϊόντων για τις λίστες του editor (τίτλος/φωτογραφία/τιμή όπως ισχύουν τώρα). */
export async function wellnessPickInfoAction(ids: string[]): Promise<PickProduct[]> {
  await requirePermission(PERM);
  const products = await getProductsByIds(ids.slice(0, 80));
  return products.map((p) => ({ id: p.id, title: p.title, sku: p.sku, price: p.noPrice ? null : p.price, image: p.image }));
}
