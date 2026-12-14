import { NextResponse } from 'next/server';
import { dispatchWeeklyTipSeries } from '@/app/actions/weeklyTips';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Automated Monday Cron Endpoint for Indeva Weekly Website Growth Tips.
 * Triggered every Monday via Vercel Cron (vercel.json -> "0 15 * * 1").
 * URL: /api/cron/send-weekly-tips
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await dispatchWeeklyTipSeries({
    trigger: 'cron',
    cronSecret,
  });

  return NextResponse.json(result, { status: result.success ? 200 : 500 });
}

export async function POST(request: Request) {
  return GET(request);
}
