import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listPosts } from "@/lib/blog/store";
import { BlogListView } from "@/components/blog/BlogListView";

type Search = Promise<{ p?: string; preview?: string }>;
const LEAD = "Οδηγοί αγοράς, συμβουλές χρήσης και νέα για τις συσκευές του σπιτιού, από τους ανθρώπους των καταστημάτων Euronics.";

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const n = Number((await searchParams).p) || 1;
  return { title: n > 1 ? `Blog · σελίδα ${n}` : "Blog: οδηγοί αγοράς και συμβουλές", description: LEAD, alternates: { canonical: n > 1 ? `/blog?p=${n}` : "/blog" } };
}

export default async function BlogPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const data = await listPosts({ page: Number(sp.p) || 1 });
  if (data.page > data.pages) notFound();
  return <BlogListView crumbs={[{ label: "Blog" }]} kicker="Blog" title="Ιδέες και οδηγοί για το σπίτι" lead={LEAD} data={data} base="/blog" preview={sp.preview === "1"} empty="Τα πρώτα άρθρα έρχονται σύντομα." />;
}
