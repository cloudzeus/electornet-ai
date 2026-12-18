"use client";
import { stylesToClasses } from "@/lib/ui/inline-styles";
import { small } from "./ui";

/** Το email όπως θα το δει ο προμηθευτής. Ύψος όσο το email: μία μόνο κάθετη κύλιση στη σελίδα. */
export function MailFrame({ mail, nonce, bare }: { mail: { subject: string; html: string }; nonce?: string; bare?: boolean }) {
  return <>{!bare && <p className={`m-0 ${small}`}>Θέμα: <b className="text-eu-ink">{mail.subject}</b></p>}<iframe title="Το email όπως θα το δει ο προμηθευτής" srcDoc={stylesToClasses(mail.html, nonce)} sandbox="allow-same-origin" scrolling="no" onLoad={(e) => { const h = e.currentTarget.contentDocument?.documentElement.scrollHeight; if (h) e.currentTarget.style.height = `${h}px`; }} className={`block h-[60rem] w-full bg-white ${bare ? "border-0" : "rounded-xl border border-eu-line"}`} /></>;
}
