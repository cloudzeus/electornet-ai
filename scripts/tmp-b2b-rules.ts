import "dotenv/config";
import { s1 } from "../lib/softone";

// Μόνο αναγνώσεις: συνθήκες των κανόνων των συμφωνιών 4000/2000, για να φανεί ποιοι πιάνουν πελάτη χωρίς κατηγορία.
(async () => {
  for (const id of [1001, 1002, 1003, 4020, 4040, 4000, 4030, 4010, 301]) {
    const r = await s1("getData", { OBJECT: "PRCRULE", KEY: String(id) });
    const v = r.data?.VPRCRULE?.[0] ?? r.data?.PRCRULE?.[0];
    if (!v) { console.log(id, "→", r.error ?? "κενό"); continue; }
    const dims = [v.DIM1, v.DIM2, v.DIM3, v.DIM4, v.DIM5].filter(Boolean);
    const flds = [v.PRCRULEFLD, v.PRCRULEFLD2, v.PRCRULEFLD3, v.PRCRULEFLD4, v.PRCRULEFLD5].filter(Boolean);
    console.log(`${id} ${v.NAME ?? ""} [SODTYPE ${v.SODTYPE}]\n  συνθήκες: ${dims.join(" + ")}\n  πεδία: ${flds.join(", ")}`);
  }
})();
