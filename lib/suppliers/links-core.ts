/**
 * **Ανοίγουν οι φωτογραφίες που μας έστειλε;** Ένα κελί γεμάτο δεν σημαίνει φωτογραφία: οι κατάλογοι των προμηθευτών
 * κουβαλούν διευθύνσεις από παλιά CDN που έχουν κλείσει. Εδώ ο καθαρός πυρήνας — τι δοκιμάζεται και πώς το λέμε.
 */
export interface LinkBad { url: string; why: string }
export interface LinkCheck { tried: number; bad: LinkBad[] }

/**
 * Δοκιμάζουμε μόνο δημόσιες διευθύνσεις http(s). Ό,τι δείχνει στο ίδιο μας το δίκτυο δεν είναι φωτογραφία προμηθευτή
 * και δεν το ζητάμε από τον server μας: ένα αρχείο προμηθευτή δεν γίνεται πόρτα προς τα μέσα.
 */
const PRIVATE = /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|.*\.local$|.*\.internal$)/i;
export function publicUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  return PRIVATE.test(u.hostname) ? null : u;
}

/** Η αράδα που μπαίνει στο μήνυμα προς τον προμηθευτή, με δύο παραδείγματα για να βρει τι φταίει. */
export function linksLine(c: LinkCheck, role = "φωτογραφίες"): string | null {
  if (!c.bad.length) return null;
  const ex = c.bad.slice(0, 2).map((b) => `${b.url} (${b.why})`).join(", ");
  return `· Οι ${role}: δοκιμάσαμε ${c.tried} διευθύνσεις και ${c.bad.length} δεν ανοίγουν, π.χ. ${ex}.`;
}
