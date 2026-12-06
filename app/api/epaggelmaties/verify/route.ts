import { NextResponse } from "next/server";
import { publicOrigin } from "@/lib/account/oauth-flow";
import { confirmB2bApplication } from "@/lib/epaggelmaties/apply";

/** GET ?token= — ο σύνδεσμος του email «b2b-verify»: τώρα φτάνει η αίτηση στο προσωπικό. */
export async function GET(req: Request) {
  const r = await confirmB2bApplication(new URL(req.url).searchParams.get("token") ?? "");
  const v = !r.ok ? "expired" : r.already ? "already" : "ok";
  return NextResponse.redirect(new URL(`/epaggelmaties/eggrafi?v=${v}`, await publicOrigin(req)), 303);
}
