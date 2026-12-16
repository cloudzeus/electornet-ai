"use client";
import { stylesToClasses } from "@/lib/ui/inline-styles";
import { small } from "./ui";

/** Το email όπως θα το δει ο προμηθευτής. Ύψος όσο το email: μία μόνο κάθετη κύλιση στη σελίδα. */
export function MailFrame({ mail, nonce }: { mail: { subject: string; html: string }; nonce?: string }) {
  return <><p className={`m-0 ${small}`}>Θέμα: <b className="text-eu-ink">{mail.subject}</b></p><iframe title="Το email όπως θα το δει ο προμηθευτής" srcDoc={stylesToClasses(mail.html, nonce)} sandbox="allow-same-origin" scrolling="no" onLoad={(e) => { const d = e.currentTarget.contentDocument; if (d) e.currentTarget.style.height = `${d.documentElement.scrollHeight}px`; }} className="h-[60rem] w-full rounded-xl border border-eu-line bg-white" /></>;
}
