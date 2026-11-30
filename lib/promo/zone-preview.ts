import "server-only";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac/guard";

/** Cookie μόνο για προσωπικό: δείχνει κενές/γεμάτες διαφημιστικές θέσεις στις πραγματικές σελίδες, με σύνδεσμο στον editor. Ποτέ για πελάτες. */
export const ZONE_PREVIEW_COOKIE = "eu_zone_preview";

export async function zonePreviewActive(): Promise<boolean> {
  const jar = await cookies();
  if (jar.get(ZONE_PREVIEW_COOKIE)?.value !== "1") return false;
  const session = await auth();
  return hasPermission(session?.user, "catalog.promos.write");
}
