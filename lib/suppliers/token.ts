import "server-only";
import { SignJWT, jwtVerify } from "jose";

/** Υπογραφή για τη συνεδρία και τα links της πύλης προμηθευτών. Χωριστό από το session.ts για να το φορτώνουν και οι εργασίες. */
const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("Λείπει το AUTH_SECRET");
  return new TextEncoder().encode(`${s ?? "dev-secret"}:promitheftes`);
};
export const sign = (claims: Record<string, string>, aud: string, exp: string) => new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(secret());

export const verify = (token: string, aud: string) => jwtVerify(token, secret(), { audience: aud }).then((x) => x.payload, () => null);

/** Το link του email λέει μόνο ποια επαφή και ποιο αίτημα· για να μπει κανείς χρειάζεται και τον κωδικό. Ισχύει 90 ημέρες. */
export const linkToken = (contactId: string, requestId: string) => sign({ c: contactId, r: requestId }, "link", "90d");
export async function readLink(token: string): Promise<{ contactId: string; requestId: string } | null> {
  const p = await verify(token, "link");
  return typeof p?.c === "string" && typeof p.r === "string" ? { contactId: p.c, requestId: p.r } : null;
}
