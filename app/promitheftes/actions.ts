"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { finishSupplierLogin, startSupplierLogin } from "@/lib/suppliers/auth";
import { addPortalFile, messagePortal, removePortalFile, submitPortal, suggestColleague } from "@/lib/suppliers/portal";
import { destroySupplierSession, requireSupplierUser, supplierBase } from "@/lib/suppliers/session";

/** Οι κινήσεις του προμηθευτή. Ό,τι αγγίζει αίτημα περνά από το lib/suppliers/portal, που ελέγχει ότι είναι δικό του. */
export async function startLogin(input: { email?: string; link?: string }) { return startSupplierLogin({ email: input.email, link: input.link }); }
export async function finishLogin(challengeId: string, code: string) { return finishSupplierLogin(String(challengeId), String(code)); }
export async function logout() { await destroySupplierSession(); redirect(`${await supplierBase()}/eisodos`); }

const refresh = <T,>(r: T) => { revalidatePath("/promitheftes", "layout"); return r; };
export async function addLink(requestId: string, kind: string, url: string) { return refresh(await addPortalFile(await requireSupplierUser(), { requestId, kind, url })); }
export async function removeFile(fileId: string) { return refresh(await removePortalFile(await requireSupplierUser(), fileId)); }
export async function submit(requestId: string, note: string) { return refresh(await submitPortal(await requireSupplierUser(), requestId, note)); }
export async function message(requestId: string, text: string) { return refresh(await messagePortal(await requireSupplierUser(), requestId, text)); }
export async function colleague(requestId: string, c: { name: string; email: string; sends: string }) { return refresh(await suggestColleague(await requireSupplierUser(), requestId, c)); }
