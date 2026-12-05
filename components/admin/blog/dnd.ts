import { pointerWithin, rectIntersection, type CollisionDetection, type DragEndEvent, type DragMoveEvent } from "@dnd-kit/core";

/**
 * Στόχος = η γραμμή κάτω από τον δείκτη. Το κουτί που σέρνεται ξεκινά από τη λαβή (36px), άρα η προεπιλογή του dnd-kit
 * (ποια γραμμή τέμνει περισσότερο το κουτί) διάλεγε λάθος γραμμή. Με πληκτρολόγιο δεν υπάρχει δείκτης: τότε η τομή.
 */
export const underPointer: CollisionDetection = (a) => { const hit = pointerWithin(a); return hit.length ? hit : rectIntersection(a); };

/** Κάθετη θέση του δείκτη, στο ίδιο σύστημα με το `over.rect`. Με πληκτρολόγιο, το κέντρο του κουτιού. */
export function dragY(e: DragMoveEvent | DragEndEvent): number | null {
  const { initial, translated } = e.active.rect.current;
  if (!translated) return null;
  const y = (e.activatorEvent as Partial<PointerEvent>).clientY;
  return typeof y === "number" && initial ? translated.top + (y - initial.top) : translated.top + translated.height / 2;
}
