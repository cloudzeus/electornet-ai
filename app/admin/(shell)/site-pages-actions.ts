"use server";
import { requireStaff } from "@/lib/rbac/guard";
import { productPages, sitePages } from "@/lib/site-pages";

/** Οι εσωτερικές σελίδες του site για τους επιλογείς συνδέσμων (δημόσιες διευθύνσεις· αρκεί να είναι κάποιος προσωπικό). */
export async function sitePagesAction() {
  await requireStaff();
  return sitePages();
}

export async function productPagesAction(q: string) {
  await requireStaff();
  return productPages(String(q ?? "").slice(0, 80));
}
