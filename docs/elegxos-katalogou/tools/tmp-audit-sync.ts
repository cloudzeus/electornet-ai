import "dotenv/config";
import { syncOffers } from "../../../lib/softone/catalog";
import { syncSets } from "../../../lib/softone/sets";
import { projectOffers } from "../../../lib/softone/project";
(async () => {
  const t = Date.now();


  console.log("project", JSON.stringify(await projectOffers()));
  console.log("sec", Math.round((Date.now() - t) / 1000));
  process.exit(0);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
