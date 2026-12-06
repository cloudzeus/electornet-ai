import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/account/oauth-flow";
import { applyForB2b } from "@/lib/epaggelmaties/apply";

/** POST { afm, firstName, lastName, email, phone, acceptTerms } → email με σύνδεσμο επιβεβαίωσης· τίποτα δεν γράφεται στη βάση εδώ. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { afm?: string; firstName?: string; lastName?: string; email?: string; phone?: string; acceptTerms?: boolean };
  const r = await applyForB2b({
    afm: b.afm ?? "", firstName: b.firstName ?? "", lastName: b.lastName ?? "", email: b.email ?? "",
    phone: b.phone ?? "", acceptTerms: !!b.acceptTerms, origin: await publicOrigin(req),
  });
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
