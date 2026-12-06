import "dotenv/config";
import { s1 } from "../lib/softone";

// Μόνο αναγνώσεις: ενεργές εγγραφές ανά κανόνα + ποιοι πελάτες έχουν εγγραφές στους ανά-πελάτη κανόνες (4030/4010).
(async () => {
  const today = new Date().toISOString().slice(0, 10);
  const r = await s1("GetTable", { TABLE: "PRCRDATA", FIELDS: "PRCRULE,SODTYPE,DIM1,FROMDATE,FINALDATE",
    FILTER: `SODTYPE=13 AND (FINALDATE IS NULL OR FINALDATE>='${today}')` }, { timeoutMs: 120000 });
  if (!r.success) { console.log("PRCRDATA:", r.error ?? r.errorcode); return; }
  const names: string[] = (r.model?.[0] ?? []).map((m: any) => m.name);
  const ix = (n: string) => names.indexOf(n);
  const rows: string[][] = r.data ?? [];
  const byRule = new Map<string, number>();
  const cust4030 = new Map<string, number>();
  for (const row of rows) {
    const rule = row[ix("PRCRULE")];
    byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
    if (rule === "4030" || rule === "4010") cust4030.set(`${rule}:${row[ix("DIM1")]}`, (cust4030.get(`${rule}:${row[ix("DIM1")]}`) ?? 0) + 1);
  }
  console.log("Ενεργές εγγραφές ανά κανόνα:");
  [...byRule.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, n]) => console.log(" ", k, n));
  if (cust4030.size) {
    console.log("\nΠελάτες στους ανά-πελάτη κανόνες:");
    const trdrs = [...new Set([...cust4030.keys()].map((k) => k.split(":")[1]))].slice(0, 30);
    const c = await s1("GetTable", { TABLE: "TRDR", FIELDS: "TRDR,CODE,NAME,PRCCATEGORY,TRDBUSINESS", FILTER: `SODTYPE=13 AND TRDR IN (${trdrs.join(",")})` });
    const cn: string[] = (c.model?.[0] ?? []).map((m: any) => m.name);
    const ci = (n: string) => cn.indexOf(n);
    const info = new Map((c.data ?? []).map((row: string[]) => [row[ci("TRDR")], `${row[ci("CODE")]} ${row[ci("NAME")]} (prcCat=${row[ci("PRCCATEGORY")] || "-"}, bus=${row[ci("TRDBUSINESS")] || "-"})`]));
    [...cust4030.entries()].forEach(([k, n]) => { const [rule, t] = k.split(":"); console.log(` ${rule} → ${info.get(t) ?? t}: ${n} εγγραφές`); });
  } else console.log("\nΚανένας πελάτης σε ανά-πελάτη κανόνα (4030/4010).");
})();
