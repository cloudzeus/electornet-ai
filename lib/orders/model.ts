/**
 * Μοντέλο παραγγελιών για τη διαχείριση — καθαρές συναρτήσεις (server + browser): ετικέτες, τόνοι, επιτρεπτές αλλαγές
 * κατάστασης ανά τρόπο παράδοσης και η «επόμενη ενέργεια» που προτείνεται στο προσωπικό.
 */
export type OrderStatus = "pending" | "paid" | "processing" | "shipped" | "ready-for-pickup" | "delivered" | "cancelled" | "returned";
export type Fulfilment = "courier" | "freight" | "click-collect" | "appointment";
export type Tone = "neutral" | "info" | "good" | "warn" | "bad";

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone; help: string }> = {
  pending: { label: "Νέα", tone: "warn", help: "Καταχωρήθηκε — αναμένεται πληρωμή ή επιβεβαίωση (αντικαταβολή, τραπεζική μεταφορά)." },
  paid: { label: "Πληρώθηκε", tone: "info", help: "Η πληρωμή ολοκληρώθηκε — έτοιμη για επεξεργασία." },
  processing: { label: "Σε επεξεργασία", tone: "info", help: "Συλλογή / συσκευασία, έκδοση voucher ή προετοιμασία στο κατάστημα." },
  shipped: { label: "Στάλθηκε", tone: "info", help: "Στον courier — η κατάσταση ενημερώνεται αυτόματα από την παρακολούθηση." },
  "ready-for-pickup": { label: "Έτοιμη για παραλαβή", tone: "good", help: "Περιμένει τον πελάτη στο κατάστημα." },
  delivered: { label: "Παραδόθηκε", tone: "good", help: "Ολοκληρώθηκε." },
  cancelled: { label: "Ακυρώθηκε", tone: "neutral", help: "Ακυρώθηκε — οι χρήσεις κουπονιού και προσφορών επιστράφηκαν." },
  returned: { label: "Επιστράφηκε", tone: "bad", help: "Επιστράφηκε στο κατάστημα." },
};
export const isOrderStatus = (v: unknown): v is OrderStatus => typeof v === "string" && v in ORDER_STATUS;
export const statusLabel = (s: string) => (isOrderStatus(s) ? ORDER_STATUS[s].label : s);

export const FULFILMENT: Record<Fulfilment, string> = { courier: "Courier", freight: "Μεταφορική", "click-collect": "Παραλαβή από κατάστημα", appointment: "Παράδοση euronics" };
export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Εκκρεμεί", tone: "warn" }, processing: { label: "Σε εξέλιξη", tone: "info" }, review: { label: "Σε έλεγχο", tone: "warn" },
  paid: { label: "Πληρώθηκε", tone: "good" }, failed: { label: "Απέτυχε", tone: "bad" }, cancelled: { label: "Ακυρώθηκε", tone: "neutral" },
  refunded: { label: "Επιστράφηκαν", tone: "neutral" }, "partially-refunded": { label: "Μερική επιστροφή", tone: "warn" },
};
export const ERP_STATUS: Record<string, { label: string; tone: Tone; help: string }> = {
  preview: { label: "Προσχέδιο", tone: "neutral", help: "Το παραστατικό έχει ετοιμαστεί από τα στοιχεία της παραγγελίας, αλλά δεν έχει σταλεί ακόμη στο SoftOne — δεν υπάρχει τίποτα γραμμένο στο ERP." },
  "awaiting-payment": { label: "Αναμονή πληρωμής", tone: "warn", help: "Δεν στέλνεται ακόμη: θα ετοιμαστεί και θα σταλεί μόλις ολοκληρωθεί η πληρωμή της παραγγελίας." },
  queued: { label: "Σε ουρά", tone: "info", help: "Περιμένει τη σειρά του — θα σταλεί στο SoftOne σε λίγο, χωρίς να χρειάζεται νέο κλικ." },
  sent: { label: "Στάλθηκε", tone: "good", help: "Το παραστατικό γράφτηκε στο SoftOne, στη σειρά παραγγελιών e-shop — βρίσκεται με τον αριθμό παρακάτω." },
  failed: { label: "Απέτυχε", tone: "bad", help: "Η αποστολή στο SoftOne απέτυχε και δεν γράφτηκε τίποτα στο ERP — δες το σφάλμα και το ιστορικό πιο κάτω." },
};
export const RETURN_STATUS: Record<string, { label: string; tone: Tone }> = {
  requested: { label: "Αίτημα", tone: "warn" }, approved: { label: "Εγκρίθηκε", tone: "info" }, received: { label: "Παραλήφθηκε", tone: "info" },
  refunded: { label: "Επιστράφηκαν χρήματα", tone: "good" }, rejected: { label: "Απορρίφθηκε", tone: "neutral" },
};
/** το κουμπί που οδηγεί σε κάθε κατάσταση επιστροφής (ενέργεια, όχι κατάσταση) */
export const RETURN_ACTION: Record<string, string> = { approved: "Έγκριση", rejected: "Απόρριψη", received: "Παραλαβή προϊόντων", refunded: "Επιστροφή χρημάτων" };
/** επιτρεπτές αλλαγές κατάστασης ενός αιτήματος επιστροφής */
export const RETURN_NEXT: Record<string, string[]> = { requested: ["approved", "rejected"], approved: ["received", "rejected"], received: ["refunded"], refunded: [], rejected: [] };

/**
 * Επιτρεπτές επόμενες καταστάσεις. Η αποστολή με courier γίνεται «Στάλθηκε» από τα vouchers (κλείσιμο ημέρας /
 * πρώτη κίνηση) — εδώ επιτρέπεται και χειροκίνητα για αποστολές εκτός συστήματος. Η μεταφορική (εσωτερική διαδικασία)
 * ακολουθεί την ίδια σειρά, πάντα χειροκίνητα.
 */
export function nextStatuses(status: string, fulfilment: string): OrderStatus[] {
  const cc = fulfilment === "click-collect", appt = fulfilment === "appointment";
  switch (status) {
    case "pending": return ["paid", "processing", "cancelled"];
    case "paid": return [...(cc ? ["ready-for-pickup" as const] : []), "processing", "cancelled"];
    case "processing": return cc ? ["ready-for-pickup", "cancelled"] : appt ? ["delivered", "cancelled"] : ["shipped", "cancelled"];
    case "shipped": return ["delivered", "returned"];
    case "ready-for-pickup": return ["delivered", "cancelled"];
    case "delivered": return ["returned"];
    default: return [];
  }
}
export const canTransition = (from: string, to: string, fulfilment: string) => nextStatuses(from, fulfilment).includes(to as OrderStatus);

/** Ποιες αλλαγές στέλνουν email στον πελάτη (με επιλογή «Ειδοποίηση πελάτη»). */
export const NOTIFY_ON: Partial<Record<OrderStatus, string>> = { cancelled: "order-cancelled", "ready-for-pickup": "order-ready-for-pickup", delivered: "order-delivered" };

export type NextAction =
  | { kind: "status"; to: OrderStatus; label: string; hint: string }
  | { kind: "voucher"; label: string; hint: string }
  | { kind: "none"; label: string; hint: string };

/**
 * Γιατί δεν αλλάζει (πια) η διεύθυνση courier μιας παραγγελίας εδώ — null = επιτρέπεται. Μόνο courier (όχι click
 * & collect/μεταφορική/ραντεβού), μόνο πριν σταλεί στο SoftOne (αγνοεί σιωπηλά κάθε ενημέρωση μετά) και μόνο όσο ο
 * courier δεν έχει παραλάβει — η ASAP δεν έχει καθόλου ακύρωση voucher από εδώ.
 */
export function destinationBlock(o: { fulfilment: string; erpStatus: string | null; shipment: { carrier: string; status: string } | null }): string | null {
  if (o.fulfilment !== "courier") return "Η αλλαγή διεύθυνσης αφορά μόνο παραγγελίες με αποστολή courier.";
  if (o.erpStatus === "sent") return "Το παραστατικό έχει ήδη σταλεί στο SoftOne — δεν ενημερώνεται πια από εδώ, μόνο με χειροκίνητη διόρθωση μέσα στο SoftOne.";
  if (o.shipment?.carrier === "asap") return "Η ASAP δεν έχει ακύρωση voucher από εδώ — ακύρωσε πρώτα τηλεφωνικά ή στην πλατφόρμα LastMily.";
  if (o.shipment && o.shipment.status !== "created") return "Ο courier έχει ήδη παραλάβει το δέμα — η αλλαγή διεύθυνσης δεν γίνεται πια από εδώ.";
  return null;
}

/** Η μία προτεινόμενη επόμενη ενέργεια (κύριο κουμπί της καρτέλας). */
export function nextAction(o: { status: string; fulfilment: string; paymentMethod: string | null; hasShipment: boolean }): NextAction {
  const cc = o.fulfilment === "click-collect";
  switch (o.status) {
    case "pending":
      if (o.paymentMethod === "later") return { kind: "none", label: "Κάλεσε τον πελάτη", hint: "Κατόπιν συνεννόησης: δεν έχουν μπει μεταφορικά και δεν έχει πληρωθεί. Συμφώνησε μεταφορικά και τρόπο πληρωμής στο τηλέφωνο." };
      return o.paymentMethod === "cod"
        ? { kind: "status", to: "processing", label: "Επιβεβαίωση & επεξεργασία", hint: "Αντικαταβολή: ξεκίνα την προετοιμασία." }
        : o.paymentMethod === "bank" || o.paymentMethod === "bank-transfer"
          ? { kind: "status", to: "paid", label: "Η πληρωμή ελήφθη", hint: "Επιβεβαίωσε ότι πιστώθηκε η τραπεζική μεταφορά." }
          : { kind: "none", label: "Αναμονή πληρωμής", hint: "Η online πληρωμή δεν έχει ολοκληρωθεί· ακυρώνεται αυτόματα μετά από 24 ώρες." };
    case "paid":
      return cc ? { kind: "status", to: "ready-for-pickup", label: "Έτοιμη για παραλαβή", hint: "Όταν τα προϊόντα είναι στο κατάστημα." } : { kind: "status", to: "processing", label: "Σε επεξεργασία", hint: "Ξεκίνα τη συλλογή και τη συσκευασία." };
    case "processing":
      if (cc) return { kind: "status", to: "ready-for-pickup", label: "Έτοιμη για παραλαβή", hint: "Ο πελάτης παίρνει email με τον κωδικό παραλαβής." };
      if (o.fulfilment === "appointment") return { kind: "status", to: "delivered", label: "Παραδόθηκε", hint: "Μετά την παράδοση / εγκατάσταση." };
      if (o.fulfilment === "freight") return { kind: "status", to: "shipped", label: "Παραδόθηκε στη μεταφορική", hint: "Όταν η μεταφορική παραλάβει τη συσκευή· ο πελάτης ειδοποιείται τηλεφωνικά για την παράδοση." };
      return o.hasShipment ? { kind: "none", label: "Περιμένει τον courier", hint: "Voucher εκδόθηκε — η κατάσταση αλλάζει με το κλείσιμο ημέρας ή την πρώτη κίνηση." } : { kind: "voucher", label: "Έκδοση voucher", hint: "Βάρος και τεμάχια από τα προϊόντα." };
    case "shipped": return o.fulfilment === "freight" ? { kind: "status", to: "delivered", label: "Παραδόθηκε", hint: "Όταν η μεταφορική επιβεβαιώσει την παράδοση στον πελάτη." } : { kind: "none", label: "Σε μεταφορά", hint: "Η παράδοση καταγράφεται αυτόματα από την παρακολούθηση του courier." };
    case "ready-for-pickup": return { kind: "status", to: "delivered", label: "Παραλήφθηκε", hint: "Ο πελάτης πήρε την παραγγελία." };
    default: return { kind: "none", label: ORDER_STATUS[o.status as OrderStatus]?.label ?? o.status, hint: "" };
  }
}

/** Τα 4 στάδια της πορείας (Καταχώρηση → Πληρωμή → Αποστολή / Στο κατάστημα → Παράδοση / Παραλαβή). */
export function orderSteps(status: string, fulfilment: string): { label: string; state: "done" | "current" | "todo" | "bad" }[] {
  const cc = fulfilment === "click-collect";
  const labels = ["Καταχώρηση", "Πληρωμή", cc ? "Στο κατάστημα" : fulfilment === "appointment" ? "Ραντεβού" : "Αποστολή", cc ? "Παραλαβή" : "Παράδοση"];
  if (status === "cancelled" || status === "returned") return labels.map((label, i) => ({ label: i === 3 ? (status === "cancelled" ? "Ακυρώθηκε" : "Επιστράφηκε") : label, state: i === 3 ? "bad" : "done" }));
  const rank: Record<string, number> = { pending: 0, paid: 1, processing: 1, shipped: 2, "ready-for-pickup": 2, delivered: 3 };
  const r = rank[status] ?? 0;
  return labels.map((label, i) => ({ label, state: i < r || status === "delivered" ? "done" : i === r ? "current" : "todo" }));
}

/** Ονοματεπώνυμο / email / τηλέφωνο από το στιγμιότυπο αποστολής της παραγγελίας. */
export type ShipTo = { firstName?: string; lastName?: string; email?: string; phone?: string; street?: string; number?: string; floor?: string; city?: string; zip?: string; region?: string; notes?: string; /** ώρες που βολεύουν τον πελάτη για να τον καλέσει το κατάστημα (από το ταμείο) */ slots?: string[]; carrier?: string; carrierName?: string; locker?: { id?: string; name?: string; address?: string; zip?: string } };
/**
 * Η οδός χωρίς τον αριθμό, όταν ο πελάτης τον έγραψε ΚΑΙ στο πεδίο της οδού («Πλαπούτα 115» + αριθμός «115»): αλλιώς ο
 * αριθμός τυπώνεται δύο φορές στην ετικέτα του courier και στο παραστατικό. Αφαιρείται μόνο αν είναι η τελευταία λέξη.
 */
export function streetOnly(street: string | null | undefined, number: string | null | undefined): string {
  const st = (street ?? "").trim(), n = (number ?? "").trim();
  if (!n) return st;
  const cut = st.replace(new RegExp(`[\\s,]+${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s,.]*$`, "i"), "").trim();
  return cut || st;
}
export const nameOf = (s: ShipTo) => `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim();
export const addressOf = (s: ShipTo) => s.locker ? `Θυρίδα BOX NOW: ${[s.locker.name, s.locker.address, s.locker.zip].filter(Boolean).join(", ")}` : [[s.street, s.number].filter(Boolean).join(" ") + (s.floor ? `, ${s.floor}ος` : ""), [s.zip, s.city].filter(Boolean).join(" ")].filter((x) => x.trim()).join(", ");

/** Αριθμός παραγγελίας / email / τηλέφωνο / όνομα για την αναζήτηση της λίστας. */
export function searchKind(q: string): "number" | "email" | "phone" | "text" {
  const t = q.trim();
  if (/^eur-?\d/i.test(t) || /^\d{8}-\d{3,4}$/.test(t)) return "number";
  if (t.includes("@")) return "email";
  if (/^[+\d\s()-]{6,}$/.test(t) && t.replace(/\D/g, "").length >= 6) return "phone";
  return "text";
}

/** Κατάσταση παλιάς παραγγελίας (Purchase.status από τη σειρά του SoftOne). */
export const LEGACY_STATUS: Record<string, { label: string; tone: Tone }> = {
  paid: { label: "Πληρωμένη", tone: "good" }, unpaid: { label: "Απλήρωτη", tone: "warn" }, cancelled: { label: "Ακυρωμένη", tone: "bad" },
  pending: { label: "Καταχωρημένη", tone: "neutral" }, phone: { label: "Τηλεφωνική", tone: "info" }, issued: { label: "Εκδόθηκε", tone: "neutral" },
};

/** Online παραγγελία (Viva / Klarna) που περιμένει ακόμη πληρωμή: ούτε πληρωμένη, ούτε υπό επιβεβαίωση από την τράπεζα, ούτε ακυρωμένη. */
export const payable = (o: { status: string; payment?: { psp: string | null; status: string } | null }) =>
  o.status === "pending" && !!o.payment && ["viva", "klarna"].includes(o.payment.psp ?? "") && !["paid", "processing", "review"].includes(o.payment.status);
/** Μέχρι πότε περιμένει μια απλήρωτη παραγγελία πριν ακυρωθεί (24 ώρες από την καταχώρηση), σε ώρα Ελλάδας. */
export const payUntil = (createdAt: Date) => new Date(createdAt.getTime() + 24 * 3600_000).toLocaleString("el-GR", { weekday: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Athens" });

/** Ο όροφος όπως τον έγραψε ο πελάτης (ελεύθερο κείμενο) σε φράση: «3» → «3ος όροφος», «1ος» → «1ος όροφος», «Ισόγειο» όπως είναι. */
export const floorLabel = (floor: string | null | undefined) => { const f = (floor ?? "").trim(); return /^\d+$/.test(f) ? `${f}ος όροφος` : /^\d+ος$/i.test(f) ? `${f} όροφος` : f; };
