"use client";

import { useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Heading3, Italic, Link2, Link2Off, List, ListOrdered, Quote, Redo2, Undo2, type LucideIcon } from "lucide-react";
import { safeHref, type RichNode } from "@/lib/blog/model";

const EXT = [StarterKit.configure({
  heading: { levels: [2, 3] }, code: false, codeBlock: false, horizontalRule: false, strike: false, underline: false, dropcursor: false, gapcursor: false,
  link: { openOnClick: false, autolink: true, protocols: ["https", "mailto", "tel"], HTMLAttributes: { rel: "noopener" } },
})];

const IDLE = { h2: false, h3: false, bold: false, italic: false, ul: false, ol: false, quote: false, link: false, undo: false, redo: false };

function Btn({ icon: I, label: l, active, disabled, run, text }: { icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; run: () => void; text?: string }) {
  return (
    <button type="button" aria-label={l} title={l} aria-pressed={active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={run}
      className={`inline-flex items-center gap-1 rounded-lg px-2 min-h-9 min-w-9 justify-center font-bold text-[length:var(--fs-13)] disabled:opacity-30 ${active ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-eu-surface"}`}>
      <I className="size-4" aria-hidden />{text}
    </button>
  );
}

/**
 * Κειμενογράφος μιας ενότητας κειμένου: τίτλοι, έντονα, πλάγια, λίστες, παράθεμα, σύνδεσμοι. Δίνει JSON (όχι HTML)·
 * ο server κρατά μόνο ό,τι ξέρει να αποδώσει το site (lib/blog/model.ts cleanDoc).
 */
export function RichText({ value, onChange, label }: { value: RichNode; onChange: (doc: RichNode) => void; label: string }) {
  const [link, setLink] = useState<string | null>(null);
  const editor = useEditor({
    extensions: EXT, content: value, immediatelyRender: false, injectCSS: false,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label } },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as RichNode),
  });
  const live = useEditorState({
    editor,
    selector: ({ editor: e }) => (!e ? null : { h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }), bold: e.isActive("bold"), italic: e.isActive("italic"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"), link: e.isActive("link"), undo: e.can().undo(), redo: e.can().redo() }),
  });
  if (!editor) return <div className="blog-rte rounded-xl border-2 border-eu-line bg-white min-h-[11rem]" aria-busy="true" />;
  // Το useEditorState δίνει τιμή μόνο μετά την πρώτη αλλαγή στον κειμενογράφο· αν περιμέναμε αυτήν, ο κειμενογράφος δεν θα εμφανιζόταν ποτέ.
  const on = live ?? IDLE;
  const c = () => editor.chain().focus();
  const href = link === null ? null : safeHref(link);
  const applyLink = () => { if (href) c().extendMarkRange("link").setLink({ href }).run(); setLink(null); };
  const sep = <span aria-hidden className="w-px h-5 bg-eu-line mx-1" />;
  return (
    <div className="blog-rte rounded-xl border-2 border-eu-line bg-white focus-within:border-eu-blue">
      <div role="toolbar" aria-label="Μορφοποίηση κειμένου" className="flex flex-wrap items-center gap-0.5 border-b border-eu-line px-1.5 py-1 bg-eu-surface/50 rounded-t-[10px]">
        <Btn icon={Heading2} label="Τίτλος ενότητας (μπαίνει στα «Περιεχόμενα»)" text="Τίτλος" active={on.h2} run={() => c().toggleHeading({ level: 2 }).run()} />
        <Btn icon={Heading3} label="Υπότιτλος" text="Υπότιτλος" active={on.h3} run={() => c().toggleHeading({ level: 3 }).run()} />
        {sep}
        <Btn icon={Bold} label="Έντονα" active={on.bold} run={() => c().toggleBold().run()} />
        <Btn icon={Italic} label="Πλάγια" active={on.italic} run={() => c().toggleItalic().run()} />
        <Btn icon={Link2} label="Σύνδεσμος" active={on.link} run={() => setLink(link === null ? (editor.getAttributes("link").href as string | undefined) ?? "" : null)} />
        {sep}
        <Btn icon={List} label="Λίστα με κουκκίδες" active={on.ul} run={() => c().toggleBulletList().run()} />
        <Btn icon={ListOrdered} label="Αριθμημένη λίστα" active={on.ol} run={() => c().toggleOrderedList().run()} />
        <Btn icon={Quote} label="Παράθεμα" active={on.quote} run={() => c().toggleBlockquote().run()} />
        <span className="ml-auto flex">
          <Btn icon={Undo2} label="Αναίρεση" disabled={!on.undo} run={() => c().undo().run()} />
          <Btn icon={Redo2} label="Ξανά" disabled={!on.redo} run={() => c().redo().run()} />
        </span>
      </div>
      {link !== null && (
        <div className="flex flex-wrap items-center gap-2 border-b border-eu-line px-3 py-2 bg-eu-chip/50">
          <label className="flex-1 min-w-[16rem] grid gap-0.5">
            <span className="font-bold text-eu-ink text-[length:var(--fs-13)]">Πού οδηγεί ο σύνδεσμος</span>
            <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } if (e.key === "Escape") setLink(null); }} placeholder="/k/klimatismos ή https://…" spellCheck={false} className="rounded-lg border-2 border-eu-line px-2.5 min-h-10 font-mono text-[length:var(--fs-14)] bg-white outline-none focus:border-eu-blue" />
            <span className={`text-[length:var(--fs-12)] ${link && !href ? "text-eu-red font-bold" : "text-eu-ink-3"}`}>{link && !href ? "Ξεκινά με / (σελίδα του site) ή https://" : "Διάλεξε πρώτα τις λέξεις που θα γίνουν σύνδεσμος."}</span>
          </label>
          <button type="button" disabled={!href} onClick={applyLink} className="rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-9 disabled:opacity-40">Εφαρμογή</button>
          {on.link && <button type="button" onClick={() => { c().extendMarkRange("link").unsetLink().run(); setLink(null); }} className="inline-flex items-center gap-1 rounded-full border border-eu-line bg-white font-bold text-eu-ink-2 text-[length:var(--fs-13)] px-3 min-h-9"><Link2Off className="size-4" aria-hidden />Αφαίρεση</button>}
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
