import { db } from "@/lib/db";
db.$queryRawUnsafe<{ s: number }[]>(`SELECT extract(epoch from now() - pg_postmaster_start_time())::int s`).then((r) => { console.log(r[0].s); return db.$disconnect(); }).catch(() => { console.log(-1); process.exit(0); });
