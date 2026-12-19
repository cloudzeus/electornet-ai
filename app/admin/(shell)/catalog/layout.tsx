import type { ReactNode } from "react";
import { DenseScope } from "@/components/admin/DenseScope";

/** Διαχείριση προϊόντων: όλες οι σελίδες του καταλόγου στη συμμαζεμένη κλίμακα, εκτός από το στούντιο των banners. */
export default function CatalogLayout({ children }: { children: ReactNode }) {
  return <DenseScope skip="/banners">{children}</DenseScope>;
}
