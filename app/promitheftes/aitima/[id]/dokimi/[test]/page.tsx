import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Shell } from "@/components/promitheftes/Shell";
import { TestBoard } from "@/components/promitheftes/TestBoard";
import { Badge, focusRing, PageHead } from "@/components/synergaton/ui";
import { KIND_LABEL, type NeedKind } from "@/lib/suppliers/core";
import { requireSupplierUser, supplierBase } from "@/lib/suppliers/session";
import { loadTrial } from "@/lib/suppliers/trials";

export const metadata = { title: "Έλεγχος αρχείου" };
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export default async function SupplierTestPage({ params }: { params: Promise<{ id: string; test: string }> }) {
  const [u, base, { id, test }] = await Promise.all([requireSupplierUser(), supplierBase(), params]);
  const t = await loadTrial(u, id, test);
  if (!t) notFound();
  return (
    <Shell on="aitimata">
      <div className="grid gap-2">
        <Link href={`${base}/aitima/${id}`} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}><ChevronLeft className="size-4" aria-hidden />Στο αίτημα {t.number}</Link>
        <PageHead title="Έλεγχος αρχείου" sub={<span className="[overflow-wrap:anywhere]">{t.name}{t.sheets.length > 1 ? `, φύλλο «${t.sheet}»` : ""}. {KIND_LABEL[t.kind as NeedKind]}</span>} action={t.sent ? <Badge tone="info">Στείλατε {t.sent.toLocaleString("el-GR")}</Badge> : <Badge>Δεν έχει σταλεί ακόμη</Badge>} />
      </div>
      <TestBoard key={`${t.id}:${t.headerRow}`} t={t} base={base} />
    </Shell>
  );
}
