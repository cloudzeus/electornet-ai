/**
 * Σύρσιμο μάρκας / ονόματος προϊόντος μέσα στην κάρτα. Τα δύο κείμενα ζουν σε κουτί που το ύψος του βγαίνει από τα ίδια,
 * άρα «% του κουτιού» δεν στέκει (με τα δύο μετακινημένα το κουτί έχει ύψος 0). Μένουν στη ροή τους (position:relative)
 * και αποθηκεύεται η μετατόπιση από τη φυσική τους θέση σε cqw (= % του πλάτους της κάρτας), με `t: 1`.
 * Επιστρέφει false όταν το στοιχείο δεν είναι μέσα σε κάρτα (τότε ισχύει το κανονικό σύρσιμο).
 */
export function dragText(e: React.PointerEvent, el: HTMLElement, s: number, done: (off: { x: number; y: number }) => void): boolean {
  const tile = el.closest<HTMLElement>(".eu-tile");
  if (!tile) return false;
  const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const cur = center(el.getBoundingClientRect());
  const set = (css: string, scale: number) => { el.style.cssText = css; el.style.setProperty("translate", "none", "important"); el.style.setProperty("scale", String(scale), "important"); };
  // φυσική θέση: χωρίς καμία μετατόπιση, μέσα στη ροή
  set("position:relative;left:0;top:0;right:auto;bottom:auto;width:auto", 1);
  const nat = center(el.getBoundingClientRect()), k = 100 / tile.getBoundingClientRect().width;
  const base = { x: cur.x - nat.x, y: cur.y - nat.y }, p0 = { x: e.clientX, y: e.clientY };
  let off = base, moved = false;
  const place = () => set(`position:relative;left:${off.x * k}cqw;top:${off.y * k}cqw;right:auto;bottom:auto;width:auto;z-index:30`, s);
  place();
  const move = (ev: PointerEvent) => { moved = true; off = { x: base.x + ev.clientX - p0.x, y: base.y + ev.clientY - p0.y }; place(); };
  const up = () => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
    el.removeAttribute("style");
    if (moved) done({ x: Math.round(off.x * k * 10) / 10, y: Math.round(off.y * k * 10) / 10 });
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  return true;
}
export const isCardText = (k: string) => k === "brand" || k === "title";
