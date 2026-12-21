"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { finishSupplierLogin, startSupplierLogin } from "@/lib/suppliers/auth";
import { addPortalFile, messagePortal, removePortalFile, setGone, submitPortal, suggestColleague } from "@/lib/suppliers/portal";
import { answerTrial, checkPhotos, openSheet, sendPlain, setColumn, setEvery, setHeader, submitTrial, undoAnswers, type Which } from "@/lib/suppliers/trials";
import { placePhotos, removePhotos, submitPhotos } from "@/lib/suppliers/photos";
import { startFromLink } from "@/lib/suppliers/feed";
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
export async function markGone(requestId: string, code: string, gone: boolean) { return refresh(await setGone(await requireSupplierUser(), String(requestId), String(code), gone !== false)); }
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
/** Σύνδεσμος για XML ή Excel: τον διαβάζουμε εμείς και ανοίγει η ίδια δοκιμή. Αν δεν είναι αρχείο με προϊόντα, η απάντηση έχει `plain`. */
export async function testLink(requestId: string, kind: string, url: string) { return refresh(await startFromLink(await requireSupplierUser(), { requestId: String(requestId), kind: String(kind), url: String(url) })); }
export async function testEvery(id: string, every: string) { return refresh(await setEvery(await requireSupplierUser(), String(id), String(every))); }

// φωτογραφίες: κάθε συνάρτηση του lib/suppliers/photos ελέγχει ότι το αίτημα είναι του προμηθευτή
const list = (ids: unknown) => [ids].flat().map(String);
export async function photoPlace(requestId: string, ids: string[], to: { item?: string; model?: string }) { return refresh(await placePhotos(await requireSupplierUser(), String(requestId), list(ids), to?.item ? { item: String(to.item) } : { model: String(to?.model ?? "") })); }
export async function photoRemove(requestId: string, ids: string[]) { return refresh(await removePhotos(await requireSupplierUser(), String(requestId), list(ids))); }
export async function photoSubmit(requestId: string, note: string) { return refresh(await submitPhotos(await requireSupplierUser(), String(requestId), String(note ?? ""))); }
