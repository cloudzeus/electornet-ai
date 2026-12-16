import { Guide } from "@/components/promitheftes/Guide";
import { Shell } from "@/components/promitheftes/Shell";
import { PageHead } from "@/components/synergaton/ui";

export const metadata = { title: "Οδηγός αρχείων" };

/** Ανοιχτή και χωρίς είσοδο, ώστε ο προμηθευτής να τη στέλνει σε συνάδελφο. Δεν έχει τίποτα εμπιστευτικό. */
export default function SupplierGuidePage() {
  return <Shell on="odigos"><PageHead title="Οδηγός αρχείων" sub="Διαλέξτε αυτό που έχετε ήδη. Κάθε τρόπος έχει λίγα βήματα." /><Guide /></Shell>;
}
