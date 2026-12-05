import { NextResponse } from "next/server";
import { emailThumbOf } from "@/lib/media/process";
import { loadImageSource } from "@/lib/media/email-image";

/**
 * Email-safe image on demand: `/api/img/email?src=/img/cutouts/x.webp` →
 * 360px JPEG on white. Used by the email templates for catalogue images that
 * are WebP/AVIF/SVG and for older media assets without `emailUrl`. Only
 * local public files and the configured CDN host are accepted. Cached 30 days.
 */
export async function GET(req: Request) {
  const src = new URL(req.url).searchParams.get("src") ?? "";
  if (!src) return new NextResponse("src required", { status: 400 });
  try {
    const bytes = await loadImageSource(src);
    if (!bytes) return new NextResponse("not found", { status: 404 });
    const jpg = await emailThumbOf(bytes);
    return new NextResponse(new Uint8Array(jpg), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=2592000, immutable" } });
  } catch {
    return new NextResponse("not found", { status: 404 });
  }
}
