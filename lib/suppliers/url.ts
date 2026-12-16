/** Δημόσιο URL της πύλης προμηθευτών για links σε email (SUPPLIER_PORTAL_URL). Χωρίς αυτό: <site>/promitheftes. */
const site = () => (process.env.AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3111").replace(/\/$/, "");
export const supplierUrl = (path: string) => (process.env.SUPPLIER_PORTAL_URL || `${site()}/promitheftes`).replace(/\/$/, "") + path;
export const adminUrl = (path: string) => `${site()}/admin/promithies${path}`;
