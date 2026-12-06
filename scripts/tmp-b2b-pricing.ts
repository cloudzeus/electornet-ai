import "dotenv/config";
import { s1 } from "../lib/softone";

// Μόνο αναγνώσεις: ποιες συμφωνίες υπάρχουν και πώς μοιράζονται οι πελάτες
// (συμφωνία × τιμολογιακή × εμπορική κατηγορία), για να φανεί αν υπάρχει κάτι για απλούς B2B.
(async () => {
  const pol = await s1("GetTable", { TABLE: "PRCPOLICY", FIELDS: "SODTYPE,SOTYPE,PRCPOLICY,NAME,ISACTIVE", FILTER: "SOTYPE=1 AND SODTYPE=13" });
  console.log("Συμφωνίες πελατών:", JSON.stringify(pol.data ?? pol, null, 1).slice(0, 1500));

  for (const t of ["PRCCATEGORY", "TRDBUSINESS", "TRDCATEGORY"]) {
    const r = await s1("GetTable", { TABLE: t, FIELDS: `${t},NAME`, FILTER: "" });
    console.log(`\n${t}:`, JSON.stringify(r.data ?? r.error ?? r, null, 0).slice(0, 1200));
  }

  const c = await s1("GetTable", { TABLE: "TRDR", FIELDS: "TRDR,PRCPOLICY,PRCCATEGORY,TRDBUSINESS,ISACTIVE", FILTER: "SODTYPE=13 AND ISACTIVE=1" }, { timeoutMs: 120000 });
  if (!c.success) { console.log("TRDR:", c.error ?? c.errorcode); return; }
  const model: string[] = (c.model?.[0] ?? []).map((m: any) => m.name);
  const rows: string[][] = c.data ?? c.rows ?? [];
  console.log("\nmodel:", model, "πλήθος:", rows.length);
  const ix = (n: string) => model.indexOf(n);
  const agg = new Map<string, number>();
  for (const r of rows) {
    const k = `pol=${r[ix("PRCPOLICY")] || "-"} | prcCat=${r[ix("PRCCATEGORY")] || "-"} | bus=${r[ix("TRDBUSINESS")] || "-"}`;
    agg.set(k, (agg.get(k) ?? 0) + 1);
  }
  [...agg.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(String(n).padStart(6), k));
})();
