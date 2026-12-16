import { SearchX } from "lucide-react";
import { Shell } from "@/components/promitheftes/Shell";
import { ButtonLink, Card, Empty } from "@/components/synergaton/ui";
import { supplierBase } from "@/lib/suppliers/session";

export default async function SupplierNotFound() {
  const base = await supplierBase();
  return <Shell on="aitimata"><Card><Empty icon={SearchX} title="Δεν το βρήκαμε" action={<ButtonLink href={base || "/"}>Τα αιτήματά σας</ButtonLink>}>Το αίτημα μπορεί να έκλεισε ή να αφορά άλλον προμηθευτή. Αν ήρθατε από email μας, απαντήστε σε αυτό.</Empty></Card></Shell>;
}
