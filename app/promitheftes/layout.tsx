import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "Πύλη προμηθευτών", template: "%s · Πύλη προμηθευτών Euronics" },
  description: "Τιμοκατάλογοι, φωτογραφίες και στοιχεία προϊόντων για το euronics.gr.",
  robots: { index: false, follow: false },
};

/** Πύλη προμηθευτών (promitheftes.* ή /promitheftes): δική της εμφάνιση, χωρίς header/footer του eshop. */
export default function SupplierPortalRoot({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-eu-surface text-eu-ink text-[length:var(--fs-16)]">{children}</div>;
}
