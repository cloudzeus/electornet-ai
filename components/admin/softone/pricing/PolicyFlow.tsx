"use client";
import { useEffect, useMemo, useRef } from "react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps, type ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Check, CircleCheck, CircleDashed, CircleSlash, CircleX, FileText, Minus, TriangleAlert } from "lucide-react";
import { dimShort, fmtField, lineTitle, policyLines, type LineCalc, type LineTrace, type Policy, type Rule, type Step } from "@/lib/softone/pricing-policy-core";

type Calc = LineCalc;

// διάταξη: μία στήλη ανά σειρά, οι κανόνες από πάνω προς τα κάτω, όλες οι στήλες καταλήγουν στη γραμμή του παραστατικού
const CW = 240, GX = 44, CARD = 104, CHIP = 46, GAP = 30, PW = 320, TW_TOTAL = 480;
const HEAD_Y = 130, RULES_Y = 236;
const GREEN = "#1e7b3c", MUTED = "#a3a8b0";
const eur = (v: number) => `${v.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const pct = (v: number) => `${v.toLocaleString("el-GR", { maximumFractionDigits: 2 })} %`;

type RuleData = { rule: Rule | null; id: number; rows: number; step?: Step; selected: boolean; chip: boolean };
type HeadData = { n: number; label: string; doc: boolean };
type ResData = { n: number; result: string | null; traced: boolean; doc: boolean };
type TotalData = { calc: Calc | null; erpNet: number | null; traced: boolean };

const STATUS: Record<Step["status"], { text: string; tone: string; Icon: typeof Check }> = {
  match: { text: "Βρήκε εγγραφή · κερδίζει", tone: "text-eu-green", Icon: Check },
  miss: { text: "Δεν βρήκε εγγραφή · συνεχίζει", tone: "text-eu-muted", Icon: CircleDashed },
  zero: { text: "Βρήκε μόνο μηδενικά · συνεχίζει", tone: "text-eu-muted", Icon: CircleDashed },
  "no-ctx": { text: "Λείπει στοιχείο", tone: "text-eu-amber", Icon: TriangleAlert },
  skipped: { text: "Δεν εξετάζεται", tone: "text-eu-muted", Icon: Minus },
  unknown: { text: "Δεν βρέθηκε ο κανόνας", tone: "text-eu-red", Icon: CircleSlash },
};
const fieldsText = (r: Rule) => r.fields.map((f) => f.label.replace(/\s*\(.*\)/, "").replace("Εκπτωση", "Έκπτωση")).join(" + ");

function RuleNode({ data }: NodeProps<Node<RuleData>>) {
  const { rule, id, rows, step, selected, chip } = data;
  const st = step ? STATUS[step.status] : null;
  const frame = selected ? "ring-2 ring-eu-blue shadow-md"
    : step?.status === "match" ? "ring-2 ring-eu-green bg-eu-green/5"
    : step?.status === "no-ctx" ? "border border-eu-amber/70 bg-eu-amber/5"
    : step?.status === "skipped" ? "border border-dashed border-eu-line opacity-60"
    : "border border-eu-line shadow-sm hover:shadow-md";
  const handles = (
    <>
      <Handle type="target" position={Position.Top} id="t" className="!size-2 !border-0 !bg-eu-muted" />
      <Handle type="source" position={Position.Bottom} id="b" className="!size-2 !border-0 !bg-eu-muted" />
      <Handle type="source" position={Position.Right} id="r" className="!size-2 !border-0 !bg-transparent" />
    </>
  );
  if (chip) return (
    <div style={{ width: CW, height: CHIP }} className={`relative rounded-lg bg-eu-surface px-3 flex items-center justify-between gap-2 cursor-pointer border border-dashed border-eu-line ${selected ? "ring-2 ring-eu-blue" : ""}`}>
      {handles}
      <span className="min-w-0 truncate text-[length:var(--fs-12)] text-eu-ink-3"><span className="font-mono">{id}</span> · {rule?.name ?? "δεν φορτώθηκε"}</span>
      <span className="shrink-0 text-[length:var(--fs-11)] text-eu-muted">0 εγγρ. · περνά</span>
    </div>
  );
  return (
    <div style={{ width: CW, height: CARD }} className={`relative rounded-xl bg-white text-left cursor-pointer transition-[box-shadow,opacity] duration-200 ${frame}`}>
      {handles}
      <div className="px-3 py-2 grid gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-eu-muted text-[length:var(--fs-12)]">κανόνας {id}</span>
          <span className="text-eu-muted text-[length:var(--fs-11)] tabular-nums">{rows.toLocaleString("el-GR")} εγγρ.</span>
        </div>
        <div className="font-bold text-eu-ink text-[length:var(--fs-14)] leading-tight truncate">{rule?.name ?? "Δεν φορτώθηκε"}</div>
        {rule && <div className="text-eu-ink-3 text-[length:var(--fs-12)] leading-snug truncate">Ελέγχει: {rule.dims.map((d) => dimShort(d, rule.sodtype)).join(" + ")}</div>}
        {st && step ? (
          <div className={`inline-flex items-center gap-1 text-[length:var(--fs-12)] font-bold ${st.tone}`}>
            <st.Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{step.status === "no-ctx" && step.missing ? `Λείπει: ${step.missing.map((d) => dimShort(d)).join(", ")}` : st.text}</span>
          </div>
        ) : rule ? <div className="text-eu-ink-3 text-[length:var(--fs-12)] truncate">Δίνει: <b className="text-eu-ink">{fieldsText(rule)}</b></div> : null}
      </div>
    </div>
  );
}

function HeadNode({ data }: NodeProps<Node<HeadData>>) {
  return (
    <div style={{ width: CW }} className="rounded-xl bg-eu-chip px-3 py-2.5 grid gap-0.5">
      <Handle type="target" position={Position.Top} className="!size-2 !border-0 !bg-eu-muted" />
      <span className="text-eu-muted text-[length:var(--fs-12)]">{data.doc ? "Όλο το παραστατικό" : `Σειρά ${data.n}`}</span>
      <span className="font-bold text-eu-navy text-[length:var(--fs-15)] leading-tight">{data.label}</span>
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-0 !bg-eu-muted" />
    </div>
  );
}

function ResultNode({ data }: NodeProps<Node<ResData>>) {
  return (
    <div style={{ width: CW }} className={`rounded-xl px-3 py-2.5 grid gap-0.5 ${data.result ? "bg-eu-green/10 ring-1 ring-eu-green/40" : "bg-white border border-eu-line"}`}>
      <Handle type="target" position={Position.Top} id="t" className="!size-2 !border-0 !bg-eu-muted" />
      <Handle type="target" position={Position.Right} id="r" className="!size-2 !border-0 !bg-transparent" />
      <span className="text-eu-muted text-[length:var(--fs-12)]">{data.doc ? "Αποτέλεσμα παραστατικού" : `Αποτέλεσμα σειράς ${data.n}`}</span>
      <span className={`font-bold text-[length:var(--fs-14)] leading-tight ${data.result ? "text-eu-green" : "text-eu-ink-3"}`}>
        {data.result ?? (data.traced ? "Τίποτα από αυτή τη σειρά" : "Ό,τι δώσει ο κανόνας που κερδίζει")}
      </span>
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-0 !bg-eu-muted" />
    </div>
  );
}

function TotalNode({ data }: NodeProps<Node<TotalData>>) {
  const { calc, erpNet, traced } = data;
  const ok = calc && erpNet != null ? Math.abs(calc.net - erpNet) < 0.011 : null;
  const rid = (k: string) => k.split(":")[1];
  return (
    <div style={{ width: TW_TOTAL }} className="rounded-2xl bg-white ring-2 ring-eu-navy/80 shadow-md px-4 py-3 grid gap-2">
      <Handle type="target" position={Position.Top} className="!size-2 !border-0 !bg-eu-navy" />
      <span className="font-bold text-eu-navy text-[length:var(--fs-16)]">Η γραμμή του παραστατικού</span>
      {calc ? (
        <div className="grid gap-1 text-[length:var(--fs-14)] tabular-nums">
          {!calc.price && <span className="text-eu-amber font-bold text-[length:var(--fs-13)]">Το είδος δεν έχει τιμή στην καρτέλα, γι’ αυτό όλα βγαίνουν 0.</span>}
          <div className="flex justify-between gap-3"><span>Τιμή μονάδας <span className="text-eu-muted text-[length:var(--fs-12)]">{calc.priceRule ? `κανόνας ${rid(calc.priceRule)}` : "από την καρτέλα του είδους"}</span></span><b>{eur(calc.price)}</b></div>
          {calc.parts.map((p) => (
            <div key={p.label} className="flex justify-between gap-3 text-eu-ink-2">
              <span>− {p.label}{p.pct != null ? ` ${pct(p.pct)}` : ""} <span className="text-eu-muted text-[length:var(--fs-12)]">κανόνας {rid(p.rule)}</span></span>
              <span>−{eur(p.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-eu-line pt-1 font-bold text-[length:var(--fs-16)]"><span>Καθαρή αξία</span><span>{eur(calc.net)}</span></div>
          {ok != null && (
            <span className={`inline-flex items-center gap-1.5 font-bold text-[length:var(--fs-13)] ${ok ? "text-eu-green" : "text-eu-red"}`}>
              {ok ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}
              {ok ? "Ίδιο ποσό με τον υπολογισμό του SoftOne" : `Το SoftOne βγάζει ${eur(erpNet!)}`}
            </span>
          )}
        </div>
      ) : (
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] leading-snug">
          {traced ? "Δεν ήρθε η τιμή από το SoftOne, άρα δεν βγαίνει ο λογαριασμός." : "Μπαίνουν μαζί ό,τι έδωσε κάθε σειρά: τιμή, εκπτώσεις %, έκπτωση σε €. Αν καμία σειρά δεν δώσει τιμή, μένει η τιμή της καρτέλας του είδους. Οι εκπτώσεις % εφαρμόζονται η μία μετά την άλλη."}
        </p>
      )}
    </div>
  );
}

function PolicyNode({ data }: NodeProps<Node<{ policy: Policy; customers: number }>>) {
  return (
    <div style={{ width: PW }} className="rounded-xl bg-eu-navy text-white px-4 py-3 grid gap-1">
      <span className="inline-flex items-center gap-1.5 text-eu-on-dark-2 text-[length:var(--fs-12)]"><FileText className="size-3.5" aria-hidden /> Συμφωνία {data.policy.id} · στην καρτέλα του πελάτη</span>
      <span className="font-bold text-[length:var(--fs-16)] leading-tight">{data.policy.name}</span>
      <span className="text-eu-on-dark-2 text-[length:var(--fs-12)] tabular-nums">{data.customers.toLocaleString("el-GR")} {data.policy.sodtype === 12 ? "προμηθευτές" : "πελάτες"} την έχουν</span>
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-0 !bg-white" />
    </div>
  );
}
const nodeTypes = { rule: RuleNode, head: HeadNode, result: ResultNode, total: TotalNode, policy: PolicyNode };

/**
 * Η συμφωνία ως ροή: μία στήλη ανά σειρά, κανόνες από πάνω προς τα κάτω («αν δεν βρει, ο επόμενος»), και όλες οι στήλες
 * μαζί στη γραμμή του παραστατικού. Με προσομοίωση, η διαδρομή ως τον κανόνα που κέρδισε γίνεται πράσινη. Το `focus`
 * (ids κόμβων) σβήνει τα υπόλοιπα και ζουμάρει εκεί, για τον οδηγό βήμα-βήμα.
 */
export default function PolicyFlow({ policy, rules, rows, customers, traces, calc, erpNet, selected, focus, zoom, onSelect }: {
  policy: Policy; rules: Record<string, Rule>; rows: Record<string, number>; customers: number;
  traces: LineTrace[] | null; calc: Calc | null; erpNet: number | null; selected: string | null; focus: string[] | null; zoom: string[] | null; onSelect: (key: string) => void;
}) {
  const rf = useRef<ReactFlowInstance | null>(null);
  const { nodes, edges } = useMemo(() => {
    const lines = policyLines(policy);
    const nodes: Node[] = [], edges: Edge[] = [];
    const width = lines.length * CW + (lines.length - 1) * GX;
    const colX = (n: number) => n * (CW + GX);
    const edge = (id: string, source: string, target: string, tone: "on" | "off" | "skip", h?: { s?: string; t?: string }): Edge => ({
      id, source, target, sourceHandle: h?.s, targetHandle: h?.t, type: "smoothstep",
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: tone === "on" ? GREEN : MUTED },
      style: tone === "on" ? { stroke: GREEN, strokeWidth: 2.5 } : tone === "skip" ? { stroke: MUTED, strokeWidth: 1.2, strokeDasharray: "4 4" } : { stroke: MUTED, strokeWidth: 1.5 },
      animated: tone === "on",
    });

    nodes.push({ id: "p", type: "policy", position: { x: width / 2 - PW / 2, y: 0 }, data: { policy, customers } });
    const cols = lines.map(({ ids, doc }, n) => {
      const t = traces?.[n];
      const keys = ids.map((id) => `${policy.sodtype}:${id}`);
      const label = lineTitle(keys, rules, rows, doc);
      nodes.push({ id: `h${n}`, type: "head", position: { x: colX(n), y: HEAD_Y }, data: { n: n + 1, label, doc } satisfies HeadData });
      edges.push(edge(`p-h${n}`, "p", `h${n}`, t?.winner ? "on" : "off"));
      let y = RULES_Y, prev = `h${n}`, passed = !!t; // passed: η διαδρομή φτάνει ως εδώ
      keys.forEach((key, k) => {
        const nid = `${n}-${key}`, step = t?.steps[k], chip = !(rows[key] ?? 0);
        nodes.push({ id: nid, type: "rule", position: { x: colX(n), y }, data: { rule: rules[key] ?? null, id: ids[k], rows: rows[key] ?? 0, step, selected: selected === key, chip } satisfies RuleData });
        edges.push(edge(`${prev}-${nid}`, prev, nid, t?.winner && passed ? "on" : step?.status === "skipped" ? "skip" : "off", { s: prev.startsWith("h") ? undefined : "b", t: "t" }));
        if (step?.status === "match") passed = false;
        y += (chip ? CHIP : CARD) + GAP;
        prev = nid;
      });
      return { n, doc, t, prev, bottom: y + 10 };
    });
    const resY = Math.max(...cols.map((c) => c.bottom));
    for (const { n, doc, t, prev } of cols) {
      const result = t?.result.length ? t.result.filter((r) => r.value).map((r) => `${r.field.label.replace(/\s*\(.*\)/, "").replace("Εκπτωση", "Έκπτωση")}: ${fmtField(r.field.id, r.value)}`).join(" · ") || "Βρήκε 0" : null;
      nodes.push({ id: `r${n}`, type: "result", position: { x: colX(n), y: resY }, data: { n: n + 1, result, traced: !!traces, doc } satisfies ResData });
      const win = t?.winner ? `${n}-${t.winner}` : null;
      if (win && win !== prev) {
        edges.push(edge(`${prev}-r${n}`, prev, `r${n}`, "skip", { s: "b", t: "t" }));
        edges.push(edge(`${win}-r${n}`, win, `r${n}`, "on", { s: "r", t: "r" }));
      } else edges.push(edge(`${prev}-r${n}`, prev, `r${n}`, win ? "on" : "off", { s: "b", t: "t" }));
      edges.push(edge(`r${n}-t`, `r${n}`, "t", result ? "on" : "off"));
    }
    nodes.push({ id: "t", type: "total", position: { x: width / 2 - TW_TOTAL / 2, y: resY + 150 }, data: { calc, erpNet, traced: !!traces } satisfies TotalData });

    // οδηγός: ό,τι δεν είναι στο βήμα σβήνει
    if (focus) {
      const on = new Set(focus);
      for (const nd of nodes) nd.style = { opacity: on.has(nd.id) ? 1 : 0.22, transition: "opacity 250ms" };
      for (const e of edges) e.style = { ...e.style, opacity: on.has(e.source) && on.has(e.target) ? 1 : 0.15 };
    }
    return { nodes, edges };
  }, [policy, rules, rows, customers, traces, calc, erpNet, selected, focus]);

  const focusKey = zoom?.join("|") ?? "";
  const last = useRef(focusKey);
  useEffect(() => {
    if (last.current === focusKey) return; // αρχικά το κάνει το fitView του ReactFlow, αφού μετρηθούν οι κόμβοι
    last.current = focusKey;
    const go = () => rf.current?.fitView(zoom ? { nodes: zoom.map((id) => ({ id })), duration: 450, padding: 0.16, maxZoom: 1.1 } : { duration: 450, padding: 0.06, maxZoom: 1 });
    const id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάζει το βήμα (ο κόμβος ξαναστήνεται ανά συμφωνία)
  }, [focusKey]);

  return (
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onInit={(i) => { rf.current = i; }}
      onNodeClick={(_, n) => n.type === "rule" && onSelect(n.id.slice(n.id.indexOf("-") + 1))}
      fitView fitViewOptions={{ padding: 0.06, maxZoom: 1 }} minZoom={0.2} maxZoom={1.6} nodesConnectable={false} nodesDraggable={false}
      zoomOnScroll={false} preventScrolling={false} panOnScroll={false}
      proOptions={{ hideAttribution: true }} aria-label={`Διάγραμμα της συμφωνίας ${policy.id}: σειρές κανόνων, αποτέλεσμα κάθε σειράς και η γραμμή του παραστατικού`}>
      <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} color="#c9ced6" />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}
