"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Συμμαζεμένη κλίμακα (.eu-dense στο globals.css) για μια ολόκληρη περιοχή της διαχείρισης: μικρότερα γράμματα και κενά σε
 * κάθε σελίδα της, χωρίς να ξαναγραφτεί καμία. `skip`: σελίδες που τελειώνουν έτσι κρατούν τη δική τους κλίμακα (το
 * στούντιο των banners έχει το .eu-studio).
 */
export function DenseScope({ children, skip }: { children: ReactNode; skip?: string }) {
  const path = usePathname(), off = !!skip && path.endsWith(skip);
  return <div className={off ? "grid min-w-0 content-start gap-6" : "eu-dense grid min-w-0 content-start gap-4"}>{children}</div>;
}
