/**
 * Ονόματα για τις γραμμές του AiUsage, όπως τα βλέπουν οι διαχειριστές: υπηρεσία (πάροχος/είδος) και λειτουργία.
 * Καθαρές συναρτήσεις: τις χρησιμοποιούν το dashboard, η αναφορά κόστους και το help.
 */

/** Η υπηρεσία που χρεώθηκε: Claude, Gemini, φωνή, αναζήτηση web… */
export function aiService(feature: string, model: string): string {
  if (feature === "tts") return "Φωνή: εκφώνηση";
  if (feature === "stt") return "Φωνή: μικρόφωνο";
  if (feature === "embed") return "Ευρετήριο Ερμή (embeddings)";
  if (feature === "3d") return "3D από φωτογραφία";
  if (/^(anthropic\/)?claude/.test(model)) return "Claude (Anthropic)";
  if (model.startsWith("google/")) return "Gemini (Google)";
  if (model.startsWith("perplexity/")) return "Perplexity (αναζήτηση web)";
  if (model.startsWith("deepseek/")) return "DeepSeek";
  if (model.startsWith("openai/")) return "OpenAI";
  if (model.startsWith("channel3/")) return "Channel3 (στοιχεία προϊόντων)";
  const vendor = model.split("/")[0] || model;
  return VENDORS[vendor] ?? vendor;
}
const VENDORS: Record<string, string> = { openrouter: "OpenRouter (αυτόματη επιλογή)", "z-ai": "GLM (Z.ai)", "x-ai": "Grok (xAI)", mistralai: "Mistral", "meta-llama": "Llama (Meta)", qwen: "Qwen", moonshotai: "Kimi" };

const FEATURES: Record<string, string> = {
  advisor: "Ερμής: απαντήσεις", "advisor-clarify": "Ερμής: διευκρινίσεις", "advisor-expert": "Ερμής: μνήμη ειδικού", "advisor-facets": "Ερμής: φίλτρα",
  "advisor-guides": "Ερμής: οδηγοί", "advisor-research": "Ερμής: έρευνα", "advisor-specs": "Ερμής: χαρακτηριστικά", "advisor-understand": "Ερμής: κατανόηση ερώτησης", "advisor-test": "Ερμής: δοκιμές",
  "alt-text": "Περιγραφές εικόνων", copy: "Κείμενα", "copy-marketing": "Κείμενα marketing", "copy-short": "Σύντομα κείμενα", agent: "Agent", test: "Δοκιμές",
  snap: "Snap & Find", tts: "Φωνή: εκφώνηση", stt: "Φωνή: μικρόφωνο", "3d": "3D από φωτογραφία (Tripo3D)", embed: "Ευρετήριο Ερμή (embeddings)",
  "banner-design": "Banners: σχεδίαση", "banner-ocr": "Banners: απόδελτίωση", "category-suggest": "Πρόταση κατηγορίας", "competitors-match": "Σύγκριση τιμών",
  "enrich-channel3": "Στοιχεία προϊόντων (Channel3)", "enrich-shop": "Στοιχεία από καταστήματα", "enrich-web": "Στοιχεία από το internet", "enrich-web-page": "Στοιχεία από σελίδα",
  "enrich-web-page-specs": "Χαρακτηριστικά από σελίδα", newsletter: "Newsletter", "skets-qa": "Σκετς Ερμή: ερωτήσεις", "skets-turn": "Σκετς Ερμή: διάλογος", "xml-mapping": "Αντιστοίχιση XML",
};
/** Η λειτουργία του site που έκανε την κλήση, σε απλά ελληνικά. */
export const aiFeature = (feature: string) => FEATURES[feature] ?? feature;
