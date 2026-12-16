import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { photoResponse, staffPhotoBytes } from "@/lib/suppliers/photos";

/** Φωτογραφία που έστειλε προμηθευτής, πριν μπει στο προϊόν. `?m=1` ολόκληρη. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = (await auth())?.user;
  if (!user || !can(user.permissions, "suppliers.read")) return new Response("Δεν έχεις δικαίωμα.", { status: 403 });
  return photoResponse(await staffPhotoBytes((await params).id, new URL(req.url).searchParams.has("m")));
}
