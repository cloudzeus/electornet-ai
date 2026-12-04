/** Ο πίνακας δεν υπάρχει ακόμη (το SQL περιμένει έγκριση): Prisma P2021 / P2010 με Postgres 42P01. */
export function isTableMissing(e: unknown): boolean {
  const x = e as { code?: string; message?: string; meta?: { code?: string; message?: string } } | null;
  if (!x || typeof x !== "object") return false;
  if (x.code === "P2021") return true;
  return x.code === "P2010" && (x.meta?.code === "42P01" || /42P01|does not exist/i.test(`${x.meta?.message ?? ""} ${x.message ?? ""}`));
}
