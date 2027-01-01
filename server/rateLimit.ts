import { sql } from './db';

export async function consumeRateLimit(bucket: string, max: number, windowMs: number): Promise<boolean> {
  await sql(`delete from rate_limit_events where hit_at < now() - ($1::bigint * interval '1 millisecond')`, [windowMs]);
  const rows = await sql<{ n: string | number }>(
    `select count(*) as n
     from rate_limit_events
     where bucket = $1
       and hit_at >= now() - ($2::bigint * interval '1 millisecond')`,
    [bucket, windowMs],
  );
  const used = Number(rows[0]?.n ?? 0);
  if (used >= max) return false;
  await sql(`insert into rate_limit_events (bucket) values ($1)`, [bucket]);
  return true;
}
