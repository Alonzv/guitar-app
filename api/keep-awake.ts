// ── Keep the accounts server awake ───────────────────────────────────────────
// Supabase pauses a free project after about a week with too little activity,
// and then nobody can sign in. Vercel calls this once a day (see "crons" in
// vercel.json) and it reads a few tables. With the public key alone every table
// answers with an empty list, so nothing private passes through here.

interface Response {
  status: (code: number) => Response;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const TABLES = ['profiles', 'saved_tabs', 'saved_progressions', 'saved_harmonizations', 'audio_tabs'];

export const config = { maxDuration: 30 };

export default async function handler(_req: unknown, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) { res.status(500).json({ awake: false, reason: 'not configured' }); return; }

  const codes = await Promise.all(TABLES.map(t =>
    fetch(`${url}/rest/v1/${t}?select=*&limit=1`, { headers: { apikey: key }, signal: AbortSignal.timeout(20_000) })
      .then(r => r.status, () => 0)));
  const answered = codes.filter(c => c === 200).length;
  if (answered < TABLES.length) console.error('keep-awake', codes);
  res.status(answered ? 200 : 502).json({ awake: answered > 0, answered, of: TABLES.length });
}
