import { timingSafeEqual } from 'node:crypto';

import { refreshPrices } from '@/lib/market';

export const runtime = 'nodejs';
export const maxDuration = 60;

const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: 'Unauthorized' }, { status: 401, headers });

  const provided = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401, headers });
  }

  try {
    return Response.json(await refreshPrices(), { headers });
  } catch {
    return Response.json({ error: 'Price refresh failed' }, { status: 500, headers });
  }
}
