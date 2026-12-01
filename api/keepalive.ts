/**
 * Vercel Cron keep-alive for the Supabase free project.
 *
 * A real PostgREST read (RLS returns an empty list for the anon role) counts
 * as database activity, so the project is not paused after a week without
 * visitors. Credentials come from the Vercel environment; nothing is logged.
 */
type KeepAliveResponse = {
  status(code: number): KeepAliveResponse;
  json(body: Record<string, unknown>): void;
};

export default async function handler(
  request: { method?: string },
  response: KeepAliveResponse,
): Promise<void> {
  if (request.method !== "GET") {
    response.status(405).json({ ok: false, error: "method_not_allowed" });
    return;
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    response.status(500).json({ ok: false, error: "missing_env" });
    return;
  }

  try {
    const result = await fetch(`${supabaseUrl}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    response.status(result.ok ? 200 : 502).json({
      ok: result.ok,
      supabase: result.status,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    response.status(502).json({ ok: false, error: "unreachable" });
  }
}
