"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { slugify } from "@/lib/slug";
import { canMove, checkPost, cleanBody, cleanHeader, coverOf, readMinutes, safeMedia, RESERVED_SLUGS, type Issue, type PostInput } from "@/lib/blog/model";

const PERM = "cms.news.write";
type Res = { ok: boolean; message: string };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const touch = () => revalidatePath("/blog", "layout");

/** Διεύθυνση που δεν τη χρησιμοποιεί άλλη εγγραφή του ίδιου είδους: «plyntiria», «plyntiria-2», … */
async function freeSlug(kind: "post" | "cat" | "author", wanted: string, selfId?: string) {
  const base = slugify(wanted).slice(0, 80) || (kind === "post" ? "arthro" : kind === "cat" ? "katigoria" : "syggrafeas");
  const not = selfId ? { id: { not: selfId } } : {};
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (kind === "post" && RESERVED_SLUGS.includes(slug)) continue;
    const hit = kind === "post" ? await db.blogPost.findFirst({ where: { slug, ...not }, select: { id: true } })
      : kind === "cat" ? await db.blogCategory.findFirst({ where: { slug, ...not }, select: { id: true } })
      : await db.blogAuthor.findFirst({ where: { slug, ...not }, select: { id: true } });
    if (!hit) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

// ---------- κατηγορίες ----------
export async function saveCategoryAction(input: { id?: string; name: string; slug: string; description: string; visible: boolean; parentId?: string | null }): Promise<Res & { id?: string }> {
  const user = await requirePermission(PERM);
  const name = str(input.name, 80);
  if (!name) return { ok: false, message: "Γράψε όνομα κατηγορίας." };
  const description = str(input.description, 600) || null;
  if (!input.id) {
    const parentId = input.parentId || null;
    const rows = await db.blogCategory.findMany({ select: { id: true, parentId: true, sortNo: true, name: true } });
    const probe = { id: "__new", parentId: null, sortNo: 0, name };
    const can = canMove([...rows, probe], probe.id, parentId);
    if (!can.ok) return { ok: false, message: can.why };
    const last = Math.max(-1, ...rows.filter((r) => r.parentId === parentId).map((r) => r.sortNo));
    const c = await db.blogCategory.create({ data: { name, slug: await freeSlug("cat", input.slug || name), description, visible: input.visible !== false, parentId, sortNo: last + 1 } });
    await audit(user.id, "blog.category.create", "BlogCategory", c.id, null, { name, slug: c.slug, parentId });
    touch();
    return { ok: true, message: `Η κατηγορία «${name}» δημιουργήθηκε.`, id: c.id };
  }
  const old = await db.blogCategory.findUnique({ where: { id: input.id } });
  if (!old) return { ok: false, message: "Η κατηγορία δεν υπάρχει πια." };
  const slug = await freeSlug("cat", input.slug || name, old.id);
  const oldSlugs = slug === old.slug ? old.oldSlugs : [...new Set([...old.oldSlugs, old.slug])].filter((s) => s !== slug);
  await db.blogCategory.update({ where: { id: old.id }, data: { name, slug, oldSlugs, description, visible: !!input.visible } });
  await audit(user.id, "blog.category.update", "BlogCategory", old.id, { name: old.name, slug: old.slug, visible: old.visible }, { name, slug, visible: !!input.visible });
  touch();
  return { ok: true, message: slug === old.slug ? "Αποθηκεύτηκε." : `Αποθηκεύτηκε. Η παλιά διεύθυνση /blog/k/${old.slug} οδηγεί πλέον στη νέα.`, id: old.id };
}

/** Μετακίνηση στο δέντρο: νέα γονική (null = πρώτο επίπεδο) και θέση ανάμεσα στα αδέλφια της. */
export async function moveCategoryAction(id: string, parentId: string | null, index: number): Promise<Res> {
  const user = await requirePermission(PERM);
  const rows = await db.blogCategory.findMany({ select: { id: true, parentId: true, sortNo: true, name: true } });
  const self = rows.find((r) => r.id === id);
  if (!self) return { ok: false, message: "Η κατηγορία δεν υπάρχει πια." };
  const can = canMove(rows, id, parentId);
  if (!can.ok) return { ok: false, message: can.why };
  const sibs = rows.filter((r) => r.parentId === parentId && r.id !== id).sort((a, b) => a.sortNo - b.sortNo || a.name.localeCompare(b.name, "el"));
  sibs.splice(Math.max(0, Math.min(sibs.length, Math.trunc(index) || 0)), 0, self);
  await db.$transaction(sibs.map((s, i) => db.blogCategory.update({ where: { id: s.id }, data: s.id === id ? { sortNo: i, parentId } : { sortNo: i } })));
  await audit(user.id, "blog.category.move", "BlogCategory", id, { parentId: self.parentId, sortNo: self.sortNo }, { parentId, index });
  touch();
  return { ok: true, message: `Η «${self.name}» μετακινήθηκε.` };
}

export async function deleteCategoryAction(id: string): Promise<Res> {
  const user = await requirePermission(PERM);
  const c = await db.blogCategory.findUnique({ where: { id }, select: { name: true, slug: true, _count: { select: { posts: true, children: true } } } });
  if (!c) return { ok: false, message: "Η κατηγορία δεν υπάρχει πια." };
  if (c._count.children) return { ok: false, message: "Έχει υποκατηγορίες. Μετακίνησε ή σβήσε πρώτα εκείνες." };
  if (c._count.posts) return { ok: false, message: `Έχει ${c._count.posts} άρθρα. Άλλαξε πρώτα την κατηγορία τους ή κρύψε την από το site.` };
  await db.blogCategory.delete({ where: { id } });
  await audit(user.id, "blog.category.delete", "BlogCategory", id, { name: c.name, slug: c.slug }, null);
  touch();
  return { ok: true, message: `Η κατηγορία «${c.name}» διαγράφηκε.` };
}

// ---------- συγγραφείς ----------
export async function saveAuthorAction(input: { id?: string; name: string; role: string; bio: string; photo: string; active: boolean }): Promise<Res> {
  const user = await requirePermission(PERM);
  const name = str(input.name, 80);
  if (!name) return { ok: false, message: "Γράψε το όνομα του συγγραφέα." };
  const data = { name, role: str(input.role, 80) || null, bio: str(input.bio, 600) || null, photo: safeMedia(input.photo) || null, active: !!input.active };
  if (input.id) {
    // η διεύθυνση του συγγραφέα δεν αλλάζει με το όνομα, για να μη σπάνε σύνδεσμοι
    await db.blogAuthor.update({ where: { id: input.id }, data });
    await audit(user.id, "blog.author.update", "BlogAuthor", input.id, null, data);
  } else {
    const a = await db.blogAuthor.create({ data: { ...data, slug: await freeSlug("author", name) } });
    await audit(user.id, "blog.author.create", "BlogAuthor", a.id, null, data);
  }
  touch();
  return { ok: true, message: "Αποθηκεύτηκε." };
}

export async function deleteAuthorAction(id: string): Promise<Res> {
  const user = await requirePermission(PERM);
  const a = await db.blogAuthor.findUnique({ where: { id }, select: { name: true, _count: { select: { posts: true } } } });
  if (!a) return { ok: false, message: "Ο συγγραφέας δεν υπάρχει πια." };
  if (a._count.posts) return { ok: false, message: `Έχει ${a._count.posts} άρθρα. Κάν' τον ανενεργό: τα άρθρα του μένουν.` };
  await db.blogAuthor.delete({ where: { id } });
  await audit(user.id, "blog.author.delete", "BlogAuthor", id, { name: a.name }, null);
  return { ok: true, message: `Ο συγγραφέας «${a.name}» διαγράφηκε.` };
}

// ---------- άρθρα ----------
export async function createPostAction() {
  const user = await requirePermission(PERM);
  const first = await db.blogPost.aggregate({ _min: { sortNo: true } });
  const p = await db.blogPost.create({
    data: { title: "", slug: `arthro-${Math.random().toString(36).slice(2, 8)}`, header: { kind: "photo", images: [] }, body: [{ id: "b1", type: "text", doc: { type: "doc", content: [{ type: "paragraph" }] } }], sortNo: (first._min.sortNo ?? 1) - 1, createdById: user.id, updatedById: user.id },
  });
  await audit(user.id, "blog.post.create", "BlogPost", p.id, null, null);
  redirect(`/admin/blog/${p.id}`);
}

/** Όλα τα άρθρα παίρνουν σειρά 1…Ν όπως στη λίστα `ids` (μία εντολή στη βάση). */
const applyOrder = (ids: string[]) => db.$executeRaw`UPDATE "BlogPost" p SET "sortNo" = o.n::int FROM unnest(${ids}::text[]) WITH ORDINALITY AS o(id, n) WHERE p.id = o.id`;
const orderedIds = async () => (await db.blogPost.findMany({ select: { id: true }, orderBy: [{ sortNo: "asc" }, { publishAt: "desc" }, { createdAt: "desc" }] })).map((p) => p.id);

/**
 * Αποθήκευση άρθρου. `publish`: true = δημοσίευση (θέλει να περνά τον έλεγχο), false = πίσω σε πρόχειρο, undefined = ό,τι ήταν.
 * Ένα ήδη δημοσιευμένο άρθρο δεν αποθηκεύεται με σφάλματα: οι επισκέπτες θα έβλεπαν μισό άρθρο.
 */
export async function savePostAction(id: string, input: PostInput, publish?: boolean): Promise<Res & { at?: string; slug?: string; status?: string; publishAt?: string | null; issues?: Issue[] }> {
  const user = await requirePermission(PERM);
  const old = await db.blogPost.findUnique({ where: { id }, select: { slug: true, oldSlugs: true, status: true, publishAt: true, title: true } });
  if (!old) return { ok: false, message: "Το άρθρο δεν υπάρχει πια." };
  const title = str(input.title, 160), excerpt = str(input.excerpt, 400);
  const header = cleanHeader(input.header), body = cleanBody(input.body);
  const [cat, author] = await Promise.all([
    input.categoryId ? db.blogCategory.findUnique({ where: { id: input.categoryId }, select: { id: true } }) : null,
    input.authorId ? db.blogAuthor.findUnique({ where: { id: input.authorId }, select: { id: true } }) : null,
  ]);
  const seoTitle = str(input.seoTitle, 70) || null, seoDescription = str(input.seoDescription, 170) || null;
  const status = publish === undefined ? old.status : publish ? "published" : "draft";
  const issues = checkPost({ title, excerpt, header, body, categoryId: cat?.id ?? null, authorId: author?.id ?? null, seoDescription });
  if (status === "published" && issues.some((i) => i.level === "error")) return { ok: false, message: publish ? "Διόρθωσε τα παρακάτω πριν τη δημοσίευση." : "Το άρθρο είναι δημοσιευμένο: διόρθωσε τα παρακάτω για να αποθηκευτεί.", issues };
  const when = input.publishAt ? new Date(input.publishAt) : null;
  // Κενή ημερομηνία σε δημοσιευμένο: μένει η μέρα που βγήκε· αν ήταν προγραμματισμένο για το μέλλον, «κενό» σημαίνει «τώρα».
  const now = new Date();
  const publishAt = when && !Number.isNaN(+when) ? when : status === "published" ? (old.publishAt && old.publishAt <= now ? old.publishAt : now) : null;
  const slug = await freeSlug("post", input.slug || title, id);
  // παλιές διευθύνσεις κρατάμε μόνο για άρθρα που έχουν βγει στο site
  const oldSlugs = slug !== old.slug && old.status === "published" ? [...new Set([...old.oldSlugs, old.slug])].filter((s) => s !== slug) : old.oldSlugs.filter((s) => s !== slug);
  const p = await db.blogPost.update({
    where: { id },
    data: {
      title, slug, oldSlugs, excerpt, template: input.template === "sidebar" ? "sidebar" : "magazine",
      header: header as unknown as Prisma.InputJsonValue, body: body as unknown as Prisma.InputJsonValue, cover: coverOf(header), minutes: readMinutes(body),
      categoryId: cat?.id ?? null, authorId: author?.id ?? null, status, publishAt, seoTitle, seoDescription, updatedById: user.id,
    },
    select: { updatedAt: true },
  });
  if (typeof input.position === "number" && Number.isFinite(input.position)) {
    const ids = (await orderedIds()).filter((x) => x !== id);
    ids.splice(Math.max(0, Math.min(ids.length, Math.trunc(input.position) - 1)), 0, id);
    await applyOrder(ids);
  }
  if (status !== old.status || slug !== old.slug) await audit(user.id, status !== old.status ? (status === "published" ? "blog.post.publish" : "blog.post.unpublish") : "blog.post.slug", "BlogPost", id, { status: old.status, slug: old.slug }, { status, slug, title });
  touch();
  const future = status === "published" && publishAt && publishAt > new Date();
  return {
    ok: true, at: p.updatedAt.toISOString(), slug, status, publishAt: publishAt?.toISOString() ?? null, issues,
    message: publish ? (future ? `Προγραμματίστηκε: θα φανεί στο site στις ${publishAt.toLocaleString("el-GR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Athens" })}.` : "Δημοσιεύτηκε: οι επισκέπτες το βλέπουν τώρα.") : publish === false ? "Έγινε πρόχειρο: δεν φαίνεται πια στο site." : "Αποθηκεύτηκε.",
  };
}

export async function setTemplateAction(id: string, template: string): Promise<Res> {
  const user = await requirePermission(PERM);
  const t = template === "sidebar" ? "sidebar" : "magazine";
  await db.blogPost.update({ where: { id }, data: { template: t, updatedById: user.id } });
  await audit(user.id, "blog.post.template", "BlogPost", id, null, { template: t });
  touch();
  return { ok: true, message: `Το άρθρο δείχνει πλέον με το πρότυπο «${t === "sidebar" ? "Με στήλη" : "Περιοδικό"}».` };
}

export async function reorderPostsAction(ids: string[]): Promise<Res> {
  const user = await requirePermission(PERM);
  if (!Array.isArray(ids) || ids.length > 5000 || ids.some((x) => typeof x !== "string")) return { ok: false, message: "Η σειρά δεν αποθηκεύτηκε." };
  await applyOrder(ids);
  await audit(user.id, "blog.post.reorder", "BlogPost", null, null, { count: ids.length });
  touch();
  return { ok: true, message: "Η νέα σειρά αποθηκεύτηκε." };
}

export async function deletePostAction(id: string): Promise<Res> {
  const user = await requirePermission(PERM);
  const p = await db.blogPost.findUnique({ where: { id }, select: { title: true, slug: true, status: true } });
  if (!p) return { ok: false, message: "Το άρθρο δεν υπάρχει πια." };
  await db.blogPost.delete({ where: { id } });
  await audit(user.id, "blog.post.delete", "BlogPost", id, p, null);
  touch();
  return { ok: true, message: `Το άρθρο «${p.title || "Χωρίς τίτλο"}» διαγράφηκε.` };
}
