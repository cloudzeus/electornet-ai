import { getTable } from "../lib/softone/lookups";
(async () => {
  const f = ["MTRL", "CODE", "CODE1", "CODE2", "NAME", "ISACTIVE", "MTRGROUP", "CCCWEBGRSPECS", "CCCWEBCATEGORY1", "CCCWEBCATEGORY2", "CCCWEIGHT", "WEIGHT", "CCCWREMARKS1", "MTRMANFCTR"];
  for (const flt of ["NAME LIKE '%IZ-6914%'", "CODE LIKE '%6914%'", "NAME LIKE '%CHEF.PRO%'", "CODE1 LIKE '%4928565%'"]) {
    const t = await getTable("MTRL", f, flt).catch((e: Error) => e.message);
    console.log(flt, "→", JSON.stringify(t).slice(0, 1200));
  }
  process.exit(0);
})();
