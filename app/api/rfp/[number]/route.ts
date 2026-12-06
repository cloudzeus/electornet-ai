import { NextResponse } from "next/server";
import { askChanges, chooseOption, NOT_B2B, requireB2b } from "@/lib/rfp/store";

/** Οι δύο κινήσεις του πελάτη πάνω σε σταλμένη προσφορά: διαλέγει επιλογή ή ζητά αλλαγές. */
export async function POST(req: Request, { params }: { params: Promise<{ number: string }> }) {
  const me = await requireB2b();
  if (!me) return NextResponse.json({ ok: false, error: NOT_B2B }, { status: 403 });
  const number = decodeURIComponent((await params).number);
  const body = (await req.json().catch(() => ({}))) as { action?: string; lineId?: string; index?: number; text?: string };
  const r = body.action === "choose"
    ? await chooseOption(number, me.id, String(body.lineId ?? ""), Number(body.index))
    : body.action === "changes"
      ? await askChanges(number, me.id, String(body.text ?? ""))
      : { ok: false as const, error: "Άγνωστη ενέργεια." };
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
