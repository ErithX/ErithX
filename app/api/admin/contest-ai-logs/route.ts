import { NextRequest, NextResponse } from 'next/server';
import { requireSuperadmin } from '@/app/lib/superadmin';

export const dynamic = 'force-dynamic';

const JARVICE_BASE = (
  process.env.JARVICE_API_URL ||
  process.env.NEXT_PUBLIC_JARVICE_API_URL ||
  'https://agentic-assistant-xi0x.onrender.com'
).replace(/\/+$/, '');

export async function GET(req: NextRequest) {
  const admin = await requireSuperadmin();
  if (!admin) {
    return NextResponse.json(
      { error: 'Unauthorized: Superadmin access required.' },
      { status: 403 }
    );
  }

  const { searchParams } = req.nextUrl;
  const upstreamParams = new URLSearchParams();
  for (const key of ['limit', 'status', 'viewerType', 'userId'] as const) {
    const val = searchParams.get(key)?.trim();
    if (val) upstreamParams.set(key, val);
  }

  const qs = upstreamParams.toString();
  const headers: Record<string, string> = {};
  if (process.env.LOG_ADMIN_KEY) {
    headers['X-Admin-Key'] = process.env.LOG_ADMIN_KEY;
  }

  try {
    const res = await fetch(
      `${JARVICE_BASE}/log-contest-ai${qs ? `?${qs}` : ''}`,
      {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      }
    );

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: payload.detail || `Upstream returned HTTP ${res.status}` },
        { status: res.status }
      );
    }

    return NextResponse.json(payload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to reach Contest AI service';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
