"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/rbac/guard";
import { askSupplier, draftQuoteLines, recordSupplierReply, saveQuoteLine, sendQuote, setRfpOwner, setRfpStatus, type AskInput, type LinePatch } from "@/lib/rfp/store";

/** Όλες οι κινήσεις του χειριστή πάνω σε ένα αίτημα προσφοράς. Κάθε μία ελέγχει δικαίωμα rfp.write. */
const touch = (id: string) => { revalidatePath("/admin/rfp"); revalidatePath(`/admin/rfp/${id}`); };

export async function draftLines(id: string) {
  await requirePermission("rfp.write");
  const r = await draftQuoteLines(id);
  touch(id);
  return r;
}

export async function saveLine(id: string, lineId: string | null, patch: LinePatch | null) {
  await requirePermission("rfp.write");
  const r = await saveQuoteLine(id, lineId, patch);
  touch(id);
  return r;
}

export async function takeOver(id: string, mine: boolean) {
  const user = await requirePermission("rfp.write");
  const r = await setRfpOwner(id, mine ? user.id : null, user.name ?? "staff");
  touch(id);
  return r;
}

export async function moveStatus(id: string, status: string, note?: string) {
  const user = await requirePermission("rfp.write");
  const r = await setRfpStatus(id, status, user.name ?? "staff", note);
  touch(id);
  return r;
}

export async function ask(id: string, input: AskInput) {
  const user = await requirePermission("rfp.write");
  const r = await askSupplier(id, input, user.name ?? "staff");
  touch(id);
  return r;
}

export async function reply(id: string, askId: string, text: string, status: "replied" | "declined" | "expired") {
  await requirePermission("rfp.write");
  const r = await recordSupplierReply(id, askId, text, status);
  touch(id);
  return r;
}

export async function send(id: string, validDays: number, terms: string) {
  const user = await requirePermission("rfp.write");
  const r = await sendQuote(id, { validDays, terms }, user.name ?? "staff");
  touch(id);
  return r;
}
