import type { ReactNode } from "react";
import { DenseScope } from "@/components/admin/DenseScope";

/** Σελίδα του μενού «Κατάλογος»: ίδια συμμαζεμένη κλίμακα με τις υπόλοιπες σελίδες προϊόντων. */
export default function EprelLayout({ children }: { children: ReactNode }) {
  return <DenseScope>{children}</DenseScope>;
}
