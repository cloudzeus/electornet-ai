import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { parseSpecAiAsk } from "@/lib/catalog/import-hub/spec-ai-core";
import { suggestSpecMap } from "@/lib/catalog/import-hub/spec-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Βήμα 2, «Χαρακτηριστικά ανά ομάδα» → «Πρόταση AI» για ΜΙΑ ομάδα (JSON: `group`, `targets` με τις δικές μας τιμές, `labels` με
 * δείγματα). Μόνο ανάγνωση (πέρα από την καταγραφή κόστους του AI)· επιστρέφει προτάσεις που ο χρήστης δέχεται μία μία.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !can(session.user.permissions, "catalog.products.write")) return NextResponse.json({ error: "Δεν έχεις δικαίωμα εισαγωγής προϊόντων." }, { status: 403 });
  const MAX = 512 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return NextResponse.json({ error: "Πολύ μεγάλο αίτημα." }, { status: 413 });
  // το content-length λείπει σε chunked αιτήματα: μέτρηση του σώματος πριν το JSON.parse
  const text = await req.text().catch(() => "");
  if (text.length > MAX) return NextResponse.json({ error: "Πολύ μεγάλο αίτημα." }, { status: 413 });
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { body = null; }
  try {
    const ask = parseSpecAiAsk(body);
    return NextResponse.json({ picks: await suggestSpecMap(ask) });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[foreign-import/spec-ai]", e);
    return NextResponse.json({ error: "Κάτι πήγε στραβά με την πρόταση AI — ξαναδοκίμασε." }, { status: 500 });
  }
}
