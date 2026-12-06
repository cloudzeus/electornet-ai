import type { Metadata } from "next";
import Link from "next/link";
import { MyWellness } from "@/components/wellness/MyWellness";

export const metadata: Metadata = { title: "My Wellness" };

/**
 * Ο προσωπικός πίνακας μετρήσεων. Οι μετρήσεις ΔΕΝ περνούν ποτέ από τον server —
 * όλα γίνονται στο client component με localStorage, γι' αυτό η σελίδα δεν χρειάζεται συνεδρία.
 */
export default function MyWellnessPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">My Wellness</h1>
        <p className="m-0 mt-1 text-eu-muted text-[length:var(--fs-15)]">
          Βάρος και μετρήσεις σώματος, με γράφημα πορείας και στόχο. Δες και τους{" "}
          <Link href="/wellness/ypologistes" className="font-bold text-eu-blue underline">υπολογιστές Wellness</Link>.
        </p>
      </div>
      <MyWellness />
    </div>
  );
}
