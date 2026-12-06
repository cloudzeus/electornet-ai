# Αντιπαραβολή καταλόγου SoftOne ↔ νέο eshop ↔ παλιό euronics.gr (21/11/2026)

Ξανατρέχει (από τη ρίζα του project, φάκελος εργασίας W με υποφάκελο `old/`):
1. `python3 -I crawl.py` (μέσα στο W, με `old/sitemap.xml` από https://www.euronics.gr/sitemap.xml) → `old/products.json` (~5′)
2. `npx tsx docs/elegxos-katalogou/tools/tmp-audit-dump.ts W/db.json` → στιγμιότυπο βάσης
3. `cd W && python3 recon.py db.json recon.json` (και ένα «πριν» για σύγκριση)
4. `node docs/elegxos-katalogou/tools/tmp-audit-xlsx.mjs W/recon.json W/recon-before.json docs/elegxos-katalogou/antiparavoli-katalogou-softone-eshop.xlsx`
5. PDF: Chrome headless `--print-to-pdf` από το `aitiologisi.html`.
`tmp-audit-sync.ts` = μόνο προβολή (projectOffers)· γράφει στη ΚΟΙΝΗ βάση.
