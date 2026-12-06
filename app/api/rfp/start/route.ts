import { NextResponse } from "next/server";
import { createDraft, linkCategories, NOT_B2B, openDraft, requireB2b, suggestSpaces } from "@/lib/rfp/store";
import { SPACE_TEMPLATES, spaceFromTemplate } from "@/lib/rfp/questions";
import { parseSpaces } from "@/lib/rfp/types";

/** «Τι θέλετε να εξοπλίσετε;» — μία πρόταση ή ένα κουμπί τύπου έργου γίνεται αρχικό πρόχειρο με χώρους. */
export const maxDuration = 45;

export async function POST(req: Request) {
  const me = await requireB2b();
  if (!me) return NextResponse.json({ ok: false, error: NOT_B2B }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { sentence?: string; projectKind?: string };
  const guess = b.sentence ? await suggestSpaces(b.sentence).catch(() => null) : null;
  const kind = guess?.projectKind ?? b.projectKind ?? "other";
  // χωρίς AI: ξεκινάμε με τον πρώτο χώρο του προτύπου, ώστε κανείς να μη βλέπει λευκή σελίδα
  const first = (SPACE_TEMPLATES[kind] ?? SPACE_TEMPLATES.other)[0]?.name ?? "Γενικά";
  const spaces = guess?.spaces.length ? guess.spaces : await linkCategories(parseSpaces([spaceFromTemplate(kind, first)].filter(Boolean)));
  // υπάρχει ανοιχτό αίτημα; το συνεχίζουμε όπως είναι — τα πρότυπα ΔΕΝ σβήνουν ό,τι έχει γράψει ο πελάτης
  const existing = await openDraft(me.id);
  if (existing) return NextResponse.json({ ok: true, id: existing.id, resumed: true, fromAi: false });
  const draft = await createDraft(me.id, { projectKind: kind, title: guess?.title ?? undefined, place: guess?.place ?? undefined, spaces });
  return NextResponse.json({ ok: true, id: draft.id, fromAi: Boolean(guess) });
}
