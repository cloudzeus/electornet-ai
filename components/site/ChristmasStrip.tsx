import { Sacramento } from "next/font/google";
import styles from "./ChristmasStrip.module.css";

const sacramento = Sacramento({ weight: "400", subsets: ["latin"], display: "swap" });

/** Γιορτινή περίοδος: η πάνω μπάρα φορά τη γιρλάντα έως τα Φώτα και μετά γυρίζει μόνη της στην κανονική. */
export const isXmas = () => Date.now() < Date.parse("2027-01-07T00:00:00+02:00");
export const xmasStrip = styles.strip;

// 34 καμπύλες × 6rem: φτάνουν και για πολύ φαρδιά οθόνη· κεντράρονται και κόβονται από τη μπάρα
const SEGMENTS = Array.from({ length: 34 }, (_, i) => i + 1);

/** Γιρλάντα με λαμπάκια που αναβοσβήνουν και φιόγκο κάθε τέσσερις καμπύλες. Διακοσμητική. */
export function XmasGarland() {
  return (
    <div className={styles.garland} aria-hidden="true">
      {SEGMENTS.map((n) => (
        <div key={n} className={styles.seg}>
          {n % 4 === 0 && (
            <svg className={styles.bow} viewBox="0 0 20 14">
              <path d="M10 6 2 1Q0 6 2 11ZM10 6l8-5q2 5 0 10Z" fill="#f1c400" />
              <path d="M9.5 7 6 13M10.5 7 14 13" stroke="#f1c400" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              <circle cx="10" cy="6" r="2.2" fill="#ffdc4d" />
            </svg>
          )}
          <span className={`${styles.bulb} ${styles.b1}`} />
          <span className={`${styles.bulb} ${styles.b2}`} />
          <span className={`${styles.bulb} ${styles.b3}`} />
        </div>
      ))}
    </div>
  );
}

/** Αστέρι + φωτεινό «Christmas». */
export function XmasLockup() {
  return (
    <span className={styles.lockup} aria-hidden="true">
      <svg className={styles.star} viewBox="0 0 24 24">
        <path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" fill="none" stroke="#f1c400" strokeWidth="2.6" strokeLinejoin="round" />
      </svg>
      <span className={`${styles.neon} ${sacramento.className}`}>Christmas</span>
    </span>
  );
}
