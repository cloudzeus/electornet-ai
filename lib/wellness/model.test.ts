import { test } from "node:test";
import assert from "node:assert/strict";
import type { BrandBlock } from "@/lib/cms/brand-store";
import { DEFAULT_WELLNESS, normalizeWellness } from "./model";

const blk = (id: string, zone?: string) => ({ id, type: "text", zone, body: "x" }) as unknown as BrandBlock;
const ids = (d: { regions: { id: string }[] }) => d.regions.map((r) => r.id);

test("παλιό έγγραφο: οι ενότητες με τη σειρά τους και οι παλιές ζώνες ως περιοχές στη θέση τους", () => {
  const d = normalizeWellness({ sections: ["calc", "showcase", "themes"] }, [blk("a"), blk("b", "after"), blk("c", "aside")]);
  assert.deepEqual(ids(d), ["hero", "top", "calc", "showcase", "after", "themes"]); // «bottom» χωρίς components δεν φτιάχνεται
  assert.deepEqual(d.blocks.map((b) => [b.id, b.zone]), [["a", "top-0"], ["b", "after-0"], ["c", "top-0"]]);
  // μόλις αποθηκευτεί με περιοχές, οι παλιές ζώνες δεν μετράνε πια
  const again = normalizeWellness(JSON.parse(JSON.stringify(d)), [blk("z", "bottom")]);
  assert.deepEqual(ids(again), ids(d));
  assert.deepEqual(again.blocks.map((b) => b.id), ["a", "b", "c"]);
});

test("τα σταθερά κομμάτια δεν χάνονται, δεν διπλασιάζονται και δεν δέχονται components", () => {
  const d = normalizeWellness({
    regions: [{ id: "showcase", fixed: "showcase" }, { id: "rnew1", name: "Βίντεο", layout: "1-1" }, { id: "hero", fixed: "hero" }, { id: "hero", fixed: "hero" }, { id: "x", fixed: "kati-allo" }],
    blocks: [blk("v", "rnew1-1"), blk("bad", "hero-0"), blk("lost", "rgone-0"), { nope: true }],
  });
  assert.deepEqual(ids(d), ["showcase", "rnew1", "hero", "themes", "calc"]); // όσα έλειπαν μπαίνουν στο τέλος
  assert.deepEqual(d.blocks.map((b) => [b.id, b.zone]), [["v", "rnew1-1"]]);
});

test("το αρχικό περιεχόμενο είναι ήδη σε περιοχές", () => {
  assert.deepEqual(ids(DEFAULT_WELLNESS), ["hero", "themes", "showcase", "calc"]);
  assert.deepEqual(normalizeWellness(DEFAULT_WELLNESS).regions, DEFAULT_WELLNESS.regions);
});
