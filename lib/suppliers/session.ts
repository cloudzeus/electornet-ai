import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { sign, verify } from "./token";

/**
 * Συνεδρία της πύλης προμηθευτών: υπογεγραμμένο cookie 7 ημερών, χωριστό από πελάτες, συνεργάτες και προσωπικό.
 * Κρατά το επιβεβαιωμένο email. Τι βλέπει βγαίνει κάθε φορά από τις ΕΝΕΡΓΕΣ επαφές με αυτό το email: όταν κλείσει μια
 * επαφή, κόβεται αμέσως και η συνεδρία της.
 */
const COOKIE = "sup_session";
const DAYS = 7;
export async function createSupplierSession(email: string) {
  (await cookies()).set(COOKIE, await sign({ sub: email }, "session", `${DAYS}d`), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400 });
}
export async function destroySupplierSession() {
  (await cookies()).set(COOKIE, "", { path: "/", maxAge: 0 });
}

export type SupplierUser = NonNullable<Awaited<ReturnType<typeof getSupplierUser>>>;
export const getSupplierUser = cache(async () => {
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c) return null;
  const email = (await verify(c, "session"))?.sub;
  if (!email) return null;
  const contacts = await db.supplierContact.findMany({ where: { email, active: true }, select: { id: true, name: true, supplier: { select: { id: true, name: true, s1Trdr: true } } } });
  if (!contacts.length) return null;
  return { email, name: contacts.find((x) => x.name)?.name ?? email, supplierIds: contacts.map((x) => x.supplier.id), suppliers: contacts.map((x) => x.supplier) };
});

/** "" στο promitheftes.* (καθαρά URL μέσω rewrite), "/promitheftes" αλλού. */
export const supplierBase = cache(async () => (/^promitheftes\./i.test((await headers()).get("host") ?? "") ? "" : "/promitheftes"));

export async function requireSupplierUser() {
  const u = await getSupplierUser();
  if (!u) redirect(`${await supplierBase()}/eisodos`);
  return u;
}
