import { NextResponse } from 'next/server';
import {
  normalizeEmail,
  setEmailUnsubscribed,
  verifyUnsubscribeToken,
} from '@/lib/weeklyTipsServer';

export const dynamic = 'force-dynamic';

/**
 * Handles RFC 8058 One-Click Unsubscribe POST requests from email clients
 * as well as resubscribe/unsubscribe actions from /unsubscribe.
 */
export async function POST(request: Request) {
  const { searchParams } = new URL(request.url);
  let email = normalizeEmail(searchParams.get('email') || '');
  let token = (searchParams.get('token') || '').trim();
  let action = (searchParams.get('action') || 'unsubscribe').trim().toLowerCase();

  if (!email || !token) {
    try {
      const contentType = request.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await request.json();
        email = normalizeEmail(body.email || email);
        token = String(body.token || token).trim();
        if (body.action) action = String(body.action).trim().toLowerCase();
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const form = await request.formData();
        email = normalizeEmail(String(form.get('email') || email));
        token = String(form.get('token') || token).trim();
        if (form.get('action')) action = String(form.get('action')).trim().toLowerCase();
      }
    } catch {
      // Ignore body parse errors for RFC 8058 empty/simple POST payloads
    }
  }

  if (!email || !token || !verifyUnsubscribeToken(email, token)) {
    return NextResponse.json(
      { success: false, error: 'Invalid or expired unsubscribe link.' },
      { status: 400 }
    );
  }

  const shouldUnsubscribe = action !== 'resubscribe';
  await setEmailUnsubscribed(email, shouldUnsubscribe);

  return NextResponse.json({
    success: true,
    email,
    unsubscribed: shouldUnsubscribe,
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = url.searchParams.get('email') || '';
  const token = url.searchParams.get('token') || '';
  const redirectUrl = new URL('/unsubscribe', url.origin);
  if (email) redirectUrl.searchParams.set('email', email);
  if (token) redirectUrl.searchParams.set('token', token);
  return NextResponse.redirect(redirectUrl);
}
