import { cache } from "react";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";

/** Προσωπικό που μπορεί να δει άρθρα πριν βγουν (?preview=1). Μία φορά ανά αίτημα. */
export const canPreviewBlog = cache(async () => { const u = (await auth())?.user; return !!u && can(u.permissions, "cms.news.write"); });

export const fmtDate = (d: Date) => d.toLocaleDateString("el-GR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Athens" });

export function BlogPreviewBar({ text }: { text: string }) {
  return <div role="status" className="sticky top-0 z-40 bg-eu-yellow text-eu-navy text-center font-extrabold text-[length:var(--fs-14)] px-4 py-2">{text}</div>;
}
