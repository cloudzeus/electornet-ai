import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Φρουρός επαναχρησιμοποίησης: τα γενικά components εισαγωγής εισάγουν μόνο React, components/ui, lucide-react, αρχεία του
 * ίδιου φακέλου και ΤΥΠΟΥΣ από lib/data-import. Τίποτα από SoftOne, κατάλογο, βάση, Prisma, next/navigation ή server actions.
 */
const DIR = import.meta.dirname;
const files = readdirSync(DIR).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".test.ts"));
const ALLOWED = [/^react$/, /^lucide-react$/, /^@\/components\/ui\/[\w-]+$/, /^\.\/[\w.-]+$/];
const TYPES_ONLY = /^@\/lib\/data-import(\/[\w-]+)?$/;

test("components/data-import: μόνο επιτρεπτά imports", () => {
  assert.ok(files.length >= 8, "λείπουν αρχεία");
  for (const f of files) {
    const src = readFileSync(join(DIR, f), "utf8");
    assert.ok(!/^\s*["']use server["']/m.test(src), `${f}: server action`);
    for (const m of src.matchAll(/^\s*(import|export)\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/gm)) {
      const [, , typeOnly, spec] = m;
      if (TYPES_ONLY.test(spec)) { assert.ok(typeOnly, `${f}: από το ${spec} μόνο τύποι (import type)`); continue; }
      assert.ok(ALLOWED.some((r) => r.test(spec)), `${f}: απαγορευμένο import «${spec}»`);
    }
    assert.ok(!/\bimport\(\s*["']/.test(src), `${f}: δυναμικό import`);
  }
});

test("ο φρουρός πιάνει απαγορευμένα imports", () => {
  const bad = ['import { db } from "@/lib/db";', 'import { useRouter } from "next/navigation";', 'import { detectKind } from "@/lib/data-import/detect";'];
  const caught = bad.filter((line) => {
    const m = /^\s*(import|export)\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/m.exec(line)!;
    return TYPES_ONLY.test(m[3]) ? !m[2] : !ALLOWED.some((r) => r.test(m[3]));
  });
  assert.equal(caught.length, bad.length);
});
