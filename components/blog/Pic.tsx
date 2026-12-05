import Image from "@/components/ui/Image";

/** Διακομιστές που βελτιστοποιεί το next/image (next.config images.remotePatterns)· ό,τι άλλο https μπαίνει ως απλό <img>. */
const optimizable = (src: string) => src.startsWith("/") || /^https:\/\/([\w-]+\.b-cdn\.net|www\.euronics\.gr|cdn\.brandfetch\.io)\//.test(src);

/** Φωτογραφία που γεμίζει το πλαίσιό της (ο γονέας έχει position: relative και σταθερή αναλογία, για να μην πηδά η σελίδα). */
export function Pic({ src, alt, sizes, priority = false, className = "object-cover" }: { src: string; alt: string; sizes: string; priority?: boolean; className?: string }) {
  if (optimizable(src)) return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element -- εξωτερικός διακομιστής εκτός remotePatterns
  return <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" className={`absolute inset-0 size-full ${className}`} />;
}
