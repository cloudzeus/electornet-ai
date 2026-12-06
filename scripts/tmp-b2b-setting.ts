import "dotenv/config";
import { db } from "../lib/db";
(async () => {
  const rows = await db.setting.findMany({ select: { section: true, data: true } });
  const KEYS = ["customerTrdCategory", "customerPrefix", "customersAutoPush", "customerCountry", "customerCurrency", "customerVatSts", "customerPayment"];
  for (const r of rows) {
    const v = (r.data ?? {}) as Record<string, unknown>;
    for (const k of KEYS) if (k in v) console.log(`[${r.section}] ${k} =`, JSON.stringify(v[k]));
  }
  await db.$disconnect();
})();
