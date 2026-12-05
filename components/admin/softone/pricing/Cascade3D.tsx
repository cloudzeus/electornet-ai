"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { CheckCircle2, Play, RotateCcw, TriangleAlert } from "lucide-react";
import { dimShort, fmtField, lineTitle, policyLines, type LineCalc, type LineTrace, type Policy, type Rule, type Step } from "@/lib/softone/pricing-policy-core";

const eur = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const GAP = 1.8, PW = 3.2, SPACE = 5.4, TOP = 0;
const cut = (s: string, n = 27) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

type Outcome = { kind: "win" | "miss" | "pass"; chip: string; say: string };
function outcome(step: Step | undefined, rule: Rule | undefined, rowsN: number, t: LineTrace | undefined): Outcome | null {
  if (!step || step.status === "skipped") return null;
  const id = rule?.id ?? step.rule.split(":")[1], nm = rule?.name ?? "";
  if (step.status === "match") {
    const v = t?.result.filter((r) => r.value).map((r) => fmtField(r.field.id, r.value)).join(" + ") || "0";
    return { kind: "win", chip: `✓ ${v}`, say: `Ο ${id} (${nm}) βρίσκει εγγραφή: ${v}. Η σειρά σταματά εδώ.` };
  }
  if (step.status === "no-ctx") {
    const m = (step.missing ?? []).map((d) => dimShort(d, rule?.sodtype)).join(", ");
    return { kind: "miss", chip: `λείπει ${m}`, say: `Ο ${id} θέλει «${m}», που λείπει από τον πελάτη ή το είδος. Περνά στον επόμενο.` };
  }
  if (step.status === "zero") return { kind: "pass", chip: "βρήκε 0, περνά", say: `Ο ${id} βρίσκει εγγραφή με μηδενικές τιμές, οπότε δεν μετρά.` };
  if (step.status === "unknown") return { kind: "pass", chip: "δεν φορτώθηκε", say: `Ο κανόνας ${id} δεν φορτώθηκε από το SoftOne.` };
  return rowsN ? { kind: "miss", chip: "δεν ταιριάζει", say: `Ο ${id} (${nm}) ψάχνει εγγραφή για αυτόν τον συνδυασμό. Δεν βρίσκει.` }
    : { kind: "pass", chip: "κενός, περνά", say: `Ο ${id} δεν έχει εγγραφές σήμερα. Το είδος περνά από μέσα.` };
}

/**
 * «Καταρράκτης»: κάθε σειρά της συμφωνίας ένας πύργος, κάθε κανόνας μια πλάκα (πάχος ∝ log εγγραφών, διάφανη αν είναι άδεια).
 * Με «Παίξε» το είδος της προσομοίωσης πέφτει, περνά από όσους κανόνες δεν το αφορούν και σταματά σε αυτόν που κερδίζει·
 * δίπλα η γραμμή του παραστατικού μειώνεται βήμα-βήμα ως την καθαρή αξία. Το remount (key) μηδενίζει την κατάσταση.
 */
export default function Cascade3D({ policy, rules, rows, traces, calc, erpNet, item }: {
  policy: Policy; rules: Record<string, Rule>; rows: Record<string, number>; traces: LineTrace[] | null; calc: LineCalc | null; erpNet: number | null; item: string | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const playRef = useRef<() => void>(() => {});
  const lines = useMemo(() => policyLines(policy), [policy]);
  const [cap, setCap] = useState(traces ? `Πάτα «Παίξε» για να δεις πώς το SoftOne βρίσκει την τιμή του ${item}.` : "Κάνε μια «Δοκιμή» πιο πάνω (πελάτης και είδος) για να δεις το είδος να πέφτει μέσα από τους κανόνες.");
  const [done, setDone] = useState<number | null>(null); // σειρές που ολοκληρώθηκαν· null = δεν ξεκίνησε

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = () => el.clientWidth, h = () => el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w(), h());
    el.prepend(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.setSize(w(), h());
    Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" });
    el.insertBefore(labels.domElement, renderer.domElement.nextSibling);

    const scene = new THREE.Scene();
    const maxN = Math.max(...lines.map((l) => l.ids.length));
    const xs = lines.map((_, i) => (i - (lines.length - 1) / 2) * SPACE);
    const bottom = TOP - (maxN - 1) * GAP - 1.6;
    const camera = new THREE.PerspectiveCamera(38, w() / h(), 0.1, 300);
    const fit = () => {
      const half = Math.tan((camera.fov * Math.PI) / 360);
      const needH = TOP + 2.4 - bottom + 3.2, needW = lines.length * SPACE + 1;
      const dist = Math.max(needH / (2 * half), needW / (2 * half * camera.aspect));
      camera.position.set(1.5, (TOP + bottom) / 2 + 2.6, dist);
      controls.target.set(0, (TOP + bottom) / 2 + 0.4, 0);
    };
    const controls = new OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enableZoom: false, enablePan: false, enableDamping: true, minPolarAngle: 0.9, maxPolarAngle: 1.75, minAzimuthAngle: -0.7, maxAzimuthAngle: 0.7 });
    fit();

    scene.add(new THREE.AmbientLight(0xbfd0ff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(6, 14, 10); scene.add(key);
    const floor = new THREE.GridHelper(60, 60, 0x2a4a8a, 0x1a3160); floor.position.y = bottom; (floor.material as THREE.Material).transparent = true; (floor.material as THREE.Material).opacity = 0.45; scene.add(floor);

    const label = (html: string, css: Partial<CSSStyleDeclaration>, pos: THREE.Vector3, cy = 0.5) => {
      const d = document.createElement("div"); d.innerHTML = html; Object.assign(d.style, css);
      const o = new CSS2DObject(d); o.position.copy(pos); o.center.set(0.5, cy); scene.add(o); return d;
    };
    const towers = lines.map((line, li) => {
      const x = xs[li], keys = line.ids.map((id) => `${policy.sodtype}:${id}`), colH = line.ids.length * GAP + 0.6;
      const shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW + 0.5, colH, PW + 0.5)), new THREE.LineBasicMaterial({ color: 0x5f86d6, transparent: true, opacity: 0.35 }));
      shell.position.set(x, TOP - colH / 2 + 0.6, 0); scene.add(shell);
      label(`Σειρά ${li + 1}<div style="font-weight:400;color:#9fb2d8;font-size:var(--fs-12)">${lineTitle(keys, rules, rows, line.doc)}</div>`,
        { color: "#fff", fontWeight: "700", fontSize: "var(--fs-13)", textAlign: "center", whiteSpace: "nowrap" }, new THREE.Vector3(x, TOP + 1.5, 0));
      const plates = keys.map((k, ri) => {
        const rule = rules[k], n = rows[k] ?? 0, empty = n === 0, y = TOP - ri * GAP;
        const geo = new THREE.BoxGeometry(PW, empty ? 0.08 : 0.14 + 0.13 * Math.log10(n + 1), PW);
        const mat = new THREE.MeshStandardMaterial({ color: 0x8fb0ff, transparent: true, opacity: empty ? 0.06 : 0.42, roughness: 0.25, metalness: 0.1 });
        const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, 0); scene.add(mesh);
        const edgeMat = new THREE.LineBasicMaterial({ color: empty ? 0x6f8fcf : 0xcfe0ff, transparent: true, opacity: empty ? 0.45 : 0.9 });
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat); edge.position.copy(mesh.position); scene.add(edge);
        const d = label(`<b style="color:#fff">${rule?.id ?? k.split(":")[1]}</b> ${cut(rule?.name ?? "")}<br><span style="color:#8ea3cc">${empty ? "χωρίς εγγραφές" : `${n.toLocaleString("el-GR")} εγγρ.`}</span><div data-st style="display:none;margin:3px auto 0;width:max-content;border-radius:5px;padding:1px 6px;font-weight:700"></div>`,
          { width: "11rem", color: "#dce5f7", fontSize: "var(--fs-12)", lineHeight: "1.3", textAlign: "center", textShadow: "0 1px 2px #0c1d40", opacity: empty ? "0.6" : "1" },
          new THREE.Vector3(x, y - 0.12, PW / 2), 0);
        return { key: k, rule, n, y, mat, edgeMat, chip: d.querySelector<HTMLElement>("[data-st]")! };
      });
      return { x, plates };
    });

    const orbMat = new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: 0xffb347, emissiveIntensity: 1.6 });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 16), orbMat);
    orb.add(new THREE.PointLight(0xffc266, 18, 7)); orb.visible = false; scene.add(orb);

    const ro = new ResizeObserver(() => { renderer.setSize(w(), h()); labels.setSize(w(), h()); camera.aspect = w() / h(); camera.updateProjectionMatrix(); fit(); });
    ro.observe(el);
    renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); labels.render(scene, camera); });

    // ---------- σενάριο ----------
    let run = 0;
    const tween = (ms: number, f: (k: number) => void, id: number) => new Promise<void>((res, rej) => {
      const dur = reduce ? Math.min(ms, 60) : ms, t0 = performance.now();
      const step = (now: number) => { if (id !== run) return rej(new Error("stop")); const t = Math.min(1, (now - t0) / dur); f(1 - Math.pow(1 - t, 3)); if (t < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    });
    const chipStyle = { win: ["#1e7b3c", "#fff"], miss: ["rgba(222,50,32,.22)", "#ffb4a8"], pass: ["rgba(255,255,255,.1)", "#a9b8d6"] } as const;
    const reset = () => {
      for (const t of towers) for (const p of t.plates) { p.chip.style.display = "none"; p.mat.color.setHex(0x8fb0ff); p.mat.emissive.setHex(0); p.edgeMat.color.setHex(p.n ? 0xcfe0ff : 0x6f8fcf); }
      orb.visible = false;
    };
    playRef.current = async () => {
      if (!traces) return;
      const id = ++run; reset(); setDone(0);
      try {
        setCap(`Η συμφωνία ${policy.id} έχει ${lines.length} σειρές. Σε κάθε σειρά μετρά μόνο ο πρώτος κανόνας που βρίσκει εγγραφή, και στο τέλος οι σειρές προστίθενται.`);
        await tween(2400, () => {}, id);
        for (const [li, t] of towers.entries()) {
          setCap(`Σειρά ${li + 1}: το είδος ξεκινά από τον πρώτο κανόνα.`);
          orb.visible = true; orb.position.set(t.x, TOP + 2.4, 0);
          let won = false;
          for (const [ri, p] of t.plates.entries()) {
            const o = outcome(traces[li]?.steps[ri], p.rule, p.n, traces[li]);
            if (!o) break;
            const from = orb.position.y;
            await tween(520, (k) => { orb.position.y = from + (p.y + 0.55 - from) * k; }, id);
            const [bg, fg] = chipStyle[o.kind];
            Object.assign(p.chip.style, { display: "block", background: bg, color: fg }); p.chip.textContent = o.chip;
            setCap(o.say);
            if (o.kind === "win") {
              await tween(380, (k) => { orb.position.y = p.y + 0.55 - 0.2 * k; }, id);
              p.mat.color.setHex(0x3fbf6b); p.mat.emissive.setHex(0x1e7b3c); p.mat.emissiveIntensity = 0.9; p.edgeMat.color.setHex(0x9ef0b8);
              won = true; break;
            }
            await tween(500, (k) => { p.mat.emissive.setHex(o.kind === "miss" ? 0xde3220 : 0x5f86d6); p.mat.emissiveIntensity = 1.2 * (1 - k); }, id);
          }
          if (!won) {
            const from = orb.position.y;
            await tween(600, (k) => { orb.position.y = from + (bottom + 0.4 - from) * k; }, id);
            setCap(`Σειρά ${li + 1}: κανένας κανόνας δεν ταίριαξε, άρα εδώ δεν μπαίνει τίποτα.`);
          }
          setDone(li + 1);
          await tween(1500, () => {}, id);
        }
        orb.visible = false;
        setCap(calc ? `Όλες οι σειρές μαζί: ${[eur(calc.price), ...calc.parts.map((x) => `− ${eur(x.amount)}`)].join(" ")} = ${eur(calc.net)}.` : "Τέλος: καμία τιμή για αυτό το είδος.");
      } catch (e) { if ((e as Error).message !== "stop") throw e; }
    };

    return () => {
      run++; ro.disconnect(); renderer.setAnimationLoop(null); controls.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mm = m.material; (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach((x) => x.dispose()); });
      renderer.dispose(); renderer.domElement.remove(); labels.domElement.remove();
    };
  }, [policy, rules, rows, traces, calc, lines]);

  // λογαριασμός: κάθε ποσό φαίνεται όταν ολοκληρωθεί η σειρά του κανόνα που το έδωσε
  const lineOf = (rule: string | null) => (rule ? traces?.findIndex((t) => t.winner === rule) ?? -1 : -1);
  const shown = (rule: string | null) => done != null && done > lineOf(rule);
  const priceOn = calc && (calc.priceRule ? shown(calc.priceRule) : done != null);
  const running = calc && priceOn ? calc.price - calc.parts.filter((x) => shown(x.rule)).reduce((t, x) => t + x.amount, 0) : null;
  const finished = done === lines.length;
  const docWin = traces?.find((t, i) => lines[i]?.doc && t.winner);
  const match = finished && calc && erpNet != null ? Math.abs(erpNet - calc.net) < 0.011 : null;

  return (
    <div className="grid grid-cols-1 @5xl:grid-cols-[minmax(0,1fr)_20rem] rounded-2xl overflow-hidden bg-[#0c1d40]" data-help="pricing.cascade">
      <div ref={host} className="relative h-[640px] bg-[radial-gradient(120%_90%_at_50%_0%,#17336b_0%,#0c1d40_70%)]">
        <span className="absolute top-4 left-5 text-[#8ea3cc] text-[length:var(--fs-12)] z-10">Σύρε για να περιστρέψεις</span>
        <div className="absolute left-5 right-5 bottom-5 z-10 flex gap-3 items-center">
          <p className="m-0 flex-1 text-white text-[length:var(--fs-15)] leading-snug bg-[#08142e]/75 border border-white/10 rounded-xl px-4 py-3 min-h-12" aria-live="polite">{cap}</p>
          <button type="button" onClick={() => playRef.current()} disabled={!traces}
            className="min-h-12 rounded-xl bg-white text-eu-navy font-extrabold px-5 inline-flex items-center gap-2 disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-[#8fb0ff]">
            {done == null ? <><Play className="size-4" aria-hidden /> Παίξε</> : <><RotateCcw className="size-4" aria-hidden /> Ξανά</>}
          </button>
        </div>
      </div>
      <aside className="bg-white p-5 grid gap-3 content-start">
        <b className="text-eu-ink text-[length:var(--fs-15)]">Η γραμμή του παραστατικού</b>
        {calc ? (
          <>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{item} · ποσότητα 1</p>
            <div className="h-3.5 rounded-full bg-eu-chip overflow-hidden"><span className="block h-full rounded-full bg-eu-blue transition-[width] duration-700 ease-out" style={{ width: `${running != null && calc.price ? (100 * running) / calc.price : 0}%` }} /></div>
            <ul className="m-0 p-0 list-none grid gap-2 text-[length:var(--fs-14)]">
              <Row on={!!priceOn} label="Τιμή μονάδος" sub={calc.priceRule ? `κανόνας ${calc.priceRule.split(":")[1]}` : "τιμή καρτέλας του είδους"} value={eur(calc.price)} />
              {calc.parts.map((x) => <Row key={x.label} on={shown(x.rule)} label={x.pct != null ? `${x.label} ${fmtField(9, x.pct)}` : x.label} sub={`κανόνας ${x.rule.split(":")[1]}`} value={`−${eur(x.amount)}`} />)}
              {docWin && <Row on={finished} label="Έκπτωση παραστατικού" sub={`κανόνας ${docWin.winner!.split(":")[1]} · στο σύνολο, όχι στη γραμμή`} value={docWin.result.filter((r) => r.value).map((r) => fmtField(r.field.id, r.value)).join(" + ")} />}
            </ul>
            <div className="border-t border-eu-line pt-3 flex justify-between items-baseline">
              <span className="text-eu-ink-3">Καθαρή αξία</span>
              <span className="font-bold text-eu-ink tabular-nums text-[length:var(--fs-26)]">{running != null ? eur(running) : "—"}</span>
            </div>
            {match === true && <p className="m-0 rounded-lg bg-eu-green/10 text-eu-green font-bold text-[length:var(--fs-13)] px-3 py-2 inline-flex items-center gap-2"><CheckCircle2 className="size-4 shrink-0" aria-hidden /> Ίδιο ποσό με τον υπολογισμό του SoftOne</p>}
            {match === false && <p className="m-0 rounded-lg bg-eu-amber/10 text-eu-amber font-bold text-[length:var(--fs-13)] px-3 py-2 inline-flex items-center gap-2"><TriangleAlert className="size-4 shrink-0" aria-hidden /> Το SoftOne βγάζει {eur(erpNet!)}. Δες τον πίνακα της δοκιμής.</p>}
          </>
        ) : (
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] leading-relaxed">{traces ? "Το είδος δεν έχει τιμή ούτε από κανόνα ούτε στην καρτέλα." : "Εδώ θα φανεί η τιμή και κάθε έκπτωση, τη στιγμή που τη δίνει ο κανόνας της."}</p>
        )}
      </aside>
    </div>
  );
}

function Row({ on, label, sub, value }: { on: boolean; label: string; sub: string; value: string }) {
  return (
    <li className={`flex justify-between gap-3 transition-opacity duration-500 ${on ? "opacity-100" : "opacity-25"}`}>
      <span className="text-eu-ink-3">{label}<span className="block text-eu-muted text-[length:var(--fs-12)]">{sub}</span></span>
      <span className="tabular-nums font-bold text-eu-ink whitespace-nowrap">{value}</span>
    </li>
  );
}
