"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { finishSupplierLogin, startSupplierLogin } from "@/lib/suppliers/auth";
import { addPortalFile, messagePortal, removePortalFile, submitPortal, suggestColleague } from "@/lib/suppliers/portal";
import { answerTrial, checkPhotos, openSheet, sendPlain, setColumn, setHeader, submitTrial, undoAnswers, type Which } from "@/lib/suppliers/trials";
import type { Act } from "@/lib/suppliers/check";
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

// δοκιμή αρχείου: κάθε συνάρτηση του lib/suppliers/trials ελέγχει ότι η δοκιμή είναι του προμηθευτή
const ACTS: Act[] = ["take", "own", "keep", "clear", "skip"];
export async function testAnswer(id: string, which: Which, act: Act, text?: string) { const u = await requireSupplierUser(); return ACTS.includes(act) ? refresh(await answerTrial(u, String(id), which ?? {}, act, text == null ? undefined : String(text))) : { ok: false as const, error: "Μη έγκυρη επιλογή." }; }
export async function testUndo(id: string, ids: string[]) { return refresh(await undoAnswers(await requireSupplierUser(), String(id), [ids].flat().map(String))); }
export async function testColumn(id: string, c: number, key: string) { return refresh(await setColumn(await requireSupplierUser(), String(id), Number(c), String(key))); }
export async function testHeader(id: string, row: number) { return refresh(await setHeader(await requireSupplierUser(), String(id), Number(row))); }
export async function testSheet(id: string, sheet: string) { return openSheet(await requireSupplierUser(), String(id), String(sheet)); }
export async function testPhotos(id: string) { return checkPhotos(await requireSupplierUser(), String(id)); }
export async function testSubmit(id: string, note: string) { return refresh(await submitTrial(await requireSupplierUser(), String(id), String(note))); }
export async function testPlain(id: string) { return refresh(await sendPlain(await requireSupplierUser(), String(id))); }
