import { NextResponse } from 'next/server';
import { dispatchScheduledCampaigns } from '@/app/actions/mailing';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Automated Cron Endpoint for Scheduled Indeva Mailing Campaigns
 * (including Monday Website Tips Series and any weekly scheduled campaigns).
 * Triggered daily via Vercel Cron (vercel.json -> "0 15 * * *") and only
 * dispatches enabled campaigns scheduled for the current weekday in America/Chicago.
 * URL: /api/cron/send-weekly-tips
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await dispatchScheduledCampaigns({ cronSecret });
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Scheduled campaign dispatch failed.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}
