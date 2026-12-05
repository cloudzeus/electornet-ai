"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

export interface Grid3D { xs: number[]; ys: number[]; cells: { x: number; y: number; avg: number; max: number; n: number }[] }
type Hover = { x: number; y: number; avg: number; max: number; n: number; px: number; py: number } | null;

const BLUE = 0x1d428a, AMBER = 0xb5761a, STEP = 1.25, MAXH = 4;
const cut = (s: string, n = 22) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * 3Δ χάρτης ενός κανόνα: 1η συνθήκη (π.χ. τιμολογιακή κατηγορία) στον άξονα Χ, 2η (π.χ. προμηθευτής) στον Ζ, ύψος =
 * μέση τιμή του πρώτου πεδίου (έκπτωση % ή τιμή). Περιστροφή με σύρσιμο (ο τροχός κυλά τη σελίδα), λεπτομέρειες στο πέρασμα.
 */
export default function Discount3D({ grid, xLabel, yLabel, xName, yName, fmt }: {
  grid: Grid3D; xLabel: string; yLabel: string; xName: (id: number) => string; yName: (id: number) => string; fmt: (v: number) => string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = () => el.clientWidth, h = () => el.clientHeight;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, w() / h(), 0.1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w(), h());
    el.appendChild(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.setSize(w(), h());
    Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" });
    el.appendChild(labels.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(6, 12, 8);
    scene.add(sun);

    // ο άξονας με τις περισσότερες τιμές πάει οριζόντια (ο καμβάς είναι φαρδύς), ο άλλος σε βάθος
    const flip = grid.ys.length > grid.xs.length;
    const cols = flip ? grid.ys : grid.xs, rows = flip ? grid.xs : grid.ys;
    const colName = flip ? yName : xName, rowName = flip ? xName : yName;
    const colOf = (c: { x: number; y: number }) => cols.indexOf(flip ? c.y : c.x);
    const rowOf = (c: { x: number; y: number }) => rows.indexOf(flip ? c.x : c.y);

    const nx = cols.length, nz = rows.length;
    const ox = ((nx - 1) * STEP) / 2, oz = ((nz - 1) * STEP) / 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(nx * STEP + 0.6, nz * STEP + 0.6), new THREE.MeshStandardMaterial({ color: 0xf2f3f5 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const lines = new THREE.GridHelper(Math.max(nx, nz) * STEP, Math.max(nx, nz), 0xd5d8dd, 0xe4e6ea);
    lines.position.y = 0.002;
    lines.scale.set(nx / Math.max(nx, nz), 1, nz / Math.max(nx, nz));
    scene.add(lines);

    // το CSS2DObject γράφει το transform του div του, άρα η κλίση μπαίνει σε εσωτερικό span
    const label = (text: string, cls: string, pos: THREE.Vector3, tilt = false) => {
      const div = document.createElement("div");
      const span = document.createElement("span");
      span.className = cls + (tilt ? " inline-block origin-top-right -translate-x-1/2 -rotate-[32deg]" : "");
      span.textContent = text;
      div.appendChild(span);
      const o = new CSS2DObject(div);
      o.position.copy(pos);
      scene.add(o);
    };
    const lab = "text-[length:var(--fs-11)] leading-tight text-eu-ink-3 bg-white/85 rounded px-1 whitespace-nowrap";
    const tiltCols = nx > 5;
    cols.forEach((v, i) => label(cut(colName(v), 18), lab, new THREE.Vector3(i * STEP - ox, 0, oz + 0.9), tiltCols));
    rows.forEach((v, i) => label(cut(rowName(v)), lab, new THREE.Vector3(-ox - 1.6, 0, i * STEP - oz)));

    const top = Math.max(...grid.cells.map((c) => c.avg), 1);
    const bars: THREE.Mesh[] = [];
    for (const c of grid.cells) {
      const hgt = Math.max(0.06, (c.avg / top) * MAXH);
      const geo = new THREE.BoxGeometry(0.72, hgt, 0.72);
      geo.translate(0, hgt / 2, 0);
      const bar = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: BLUE, roughness: 0.55, metalness: 0.05 }));
      bar.position.set(colOf(c) * STEP - ox, 0, rowOf(c) * STEP - oz);
      bar.scale.y = reduce ? 1 : 0.001;
      bar.userData = c;
      scene.add(bar);
      bars.push(bar);
    }

    // κάμερα που χωρά ακριβώς το πλέγμα + ετικέτες: μετακίνηση κατά μήκος της κατεύθυνσης μέχρι οι γωνίες να γεμίσουν ~90 % του καμβά
    const box = new THREE.Box3(new THREE.Vector3(-ox - 3.2, 0, -oz - 0.6), new THREE.Vector3(ox + 0.6, MAXH, oz + (tiltCols ? 2.6 : 1.4)));
    const center = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(0.22, 0.62, 1).normalize();
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    let dist = box.getSize(new THREE.Vector3()).length();
    for (let k = 0; k < 6; k++) {
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      const reach = Math.max(...corners.map((p) => { const q = p.clone().project(camera); return Math.max(Math.abs(q.x), Math.abs(q.y)); }));
      dist *= reach / 0.94;
    }
    camera.position.copy(center).addScaledVector(dir, dist);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enableZoom = false; // ο τροχός κυλά τη σελίδα, όχι την κάμερα
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.copy(center);

    const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
    let hot: THREE.Mesh | null = null;
    const onMove = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(bars)[0]?.object as THREE.Mesh | undefined;
      if (hot && hot !== hit) (hot.material as THREE.MeshStandardMaterial).color.setHex(BLUE);
      hot = hit ?? null;
      if (hot) (hot.material as THREE.MeshStandardMaterial).color.setHex(AMBER);
      setHover(hot ? { ...(hot.userData as Grid3D["cells"][number]), px: e.clientX - r.left, py: e.clientY - r.top } : null);
    };
    const onLeave = () => { if (hot) (hot.material as THREE.MeshStandardMaterial).color.setHex(BLUE); hot = null; setHover(null); };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    const start = performance.now();
    let raf = 0;
    const loop = () => {
      const t = Math.min(1, (performance.now() - start) / 700);
      if (!reduce && t < 1) bars.forEach((b, i) => { b.scale.y = Math.max(0.001, 1 - Math.pow(1 - Math.min(1, t * 1.3 - i * 0.004), 3)); });
      else if (!reduce) bars.forEach((b) => { b.scale.y = 1; });
      controls.update();
      renderer.render(scene, camera);
      labels.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();

    const ro = new ResizeObserver(() => { camera.aspect = w() / h(); camera.updateProjectionMatrix(); renderer.setSize(w(), h()); labels.setSize(w(), h()); });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      renderer.dispose();
      el.replaceChildren();
    };
  }, [grid, xName, yName]);

  return (
    <div className="relative">
      <div ref={host} className="relative h-[420px] rounded-2xl bg-white border border-eu-line overflow-hidden cursor-grab active:cursor-grabbing" role="img"
        aria-label={`3Δ χάρτης: ${xLabel} × ${yLabel}, ύψος η μέση τιμή`} />
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-lg bg-eu-navy text-white px-3 py-2 text-[length:var(--fs-12)] shadow-md grid gap-0.5 max-w-[280px]"
          style={{ left: Math.min(hover.px + 14, 9999), top: hover.py + 14 }}>
          <span className="font-bold">{xName(hover.x)}</span>
          <span className="text-eu-on-dark-2">{yName(hover.y)}</span>
          <span className="tabular-nums">Μέση {fmt(hover.avg)}{hover.n > 1 ? ` · μέγιστη ${fmt(hover.max)} · ${hover.n} εγγραφές` : ""}</span>
        </div>
      )}
    </div>
  );
}
