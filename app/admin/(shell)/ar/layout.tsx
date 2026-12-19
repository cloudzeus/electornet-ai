import type { ReactNode } from "react";
import { DenseScope } from "@/components/admin/DenseScope";

/** Σελίδα του μενού «Κατάλογος»: ίδια συμμαζεμένη κλίμακα με τις υπόλοιπες σελίδες προϊόντων. */
export default function ArLayout({ children }: { children: ReactNode }) {
  return <DenseScope>{children}</DenseScope>;
}
