import { NextResponse } from "next/server";
import { askNext, linkCategories, NOT_B2B, openDraft, requireB2b, saveDraft, submitRfp, type DraftPatch } from "@/lib/rfp/store";
import { parseSpaces } from "@/lib/rfp/types";

/**
 * Το αίτημα προσφοράς του συνδεδεμένου επαγγελματία: GET το ανοιχτό πρόχειρο, PATCH αυτόματη αποθήκευση,
 * POST υποβολή. Κάθε απάντηση φέρνει μαζί την επόμενη ερώτηση και την πρόοδο — η οθόνη δεν ρωτά δεύτερη φορά.
 */

const deny = () => NextResponse.json({ ok: false, error: NOT_B2B }, { status: 403 });

const view = async (r: Awaited<ReturnType<typeof openDraft>>) => {
  if (!r) return { ok: true, rfp: null };
  const { question, answered, total } = await askNext(r);
  return {
    ok: true,
    rfp: { id: r.id, number: r.number, status: r.status, projectKind: r.projectKind, title: r.title, place: r.place, note: r.note, wantedBy: r.wantedBy, installation: r.installation, budget: r.budget ? String(r.budget) : null, spaces: parseSpaces(r.spaces), updatedAt: r.updatedAt },
    question, answered, total,
  };
};

export async function GET() {
  const me = await requireB2b();
  if (!me) return deny();
  return NextResponse.json(await view(await openDraft(me.id)));
}

export async function PATCH(req: Request) {
  const me = await requireB2b();
  if (!me) return deny();
  const b = (await req.json().catch(() => ({}))) as DraftPatch & { id?: string; updatedAt?: string };
  if (!b.id) return NextResponse.json({ ok: false, error: "Λείπει το αίτημα." }, { status: 400 });
  // τα νέα είδη δένονται με κατηγορία του καταλόγου, για να ξέρουμε τι να ρωτήσουμε
  if (b.spaces !== undefined) b.spaces = await linkCategories(parseSpaces(b.spaces));
  const res = await saveDraft(b.id, me.id, b, b.updatedAt ? new Date(b.updatedAt) : null);
  if (!res.ok) return NextResponse.json(res, { status: 409 });
  return NextResponse.json(await view(await openDraft(me.id)));
}

export async function POST(req: Request) {
  const me = await requireB2b();
  if (!me) return deny();
  const b = (await req.json().catch(() => ({}))) as { id?: string };
  if (!b.id) return NextResponse.json({ ok: false, error: "Λείπει το αίτημα." }, { status: 400 });
  const res = await submitRfp(b.id, me.id);
  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
