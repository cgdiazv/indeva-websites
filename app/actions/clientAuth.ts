'use server';

import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Resend } from 'resend';
import { db } from '@/lib/firebaseAdmin';
import {
  CLIENT_SESSION_COOKIE,
  CLIENT_SESSION_DURATION_MS,
  getClientHostingAccountsByEmail,
} from '@/lib/clientSession';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 45 * 1000; // 45 seconds between sends
const OTP_WINDOW_MS = 15 * 60 * 1000; // 15-minute send rate window
const OTP_MAX_SENDS_PER_WINDOW = 5;
const OTP_MAX_VERIFY_ATTEMPTS = 5;

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('Email delivery service is not configured.');
  }
  return new Resend(apiKey);
}

function hashEmail(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

function hashOtpCode(salt: string, code: string): string {
  return createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

/**
 * Step 1: Send a 6-digit login code to a verified Indeva hosting client via Resend.
 * Always returns a generic success message to prevent email enumeration.
 */
export async function requestClientLoginCode(rawEmail: string) {
  try {
    const email = (rawEmail || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const emailDocId = hashEmail(email);
    const otpRef = db.collection('_client_portal_otps').doc(emailDocId);
    const now = Date.now();

    // Check rate limits even before querying accounts
    const rateCheck = await db.runTransaction(async (tx) => {
      const snap = await tx.get(otpRef);
      const data = snap.data();
      const lastSentAt = typeof data?.lastSentAt === 'number' ? data.lastSentAt : 0;
      const windowStart = typeof data?.windowStart === 'number' ? data.windowStart : now;
      const sendCount = typeof data?.sendCount === 'number' ? data.sendCount : 0;

      if (now - lastSentAt < OTP_COOLDOWN_MS) {
        return { limited: true as const, reason: 'Please wait a few seconds before requesting another code.' };
      }

      const withinWindow = now - windowStart < OTP_WINDOW_MS;
      if (withinWindow && sendCount >= OTP_MAX_SENDS_PER_WINDOW) {
        return { limited: true as const, reason: 'Too many code requests. Please try again in 15 minutes.' };
      }

      return {
        limited: false as const,
        nextWindowStart: withinWindow ? windowStart : now,
        nextSendCount: withinWindow ? sendCount + 1 : 1,
      };
    });

    if (rateCheck.limited) {
      return { success: false, error: rateCheck.reason };
    }

    // Look up matching hosting accounts for this email
    const accounts = await getClientHostingAccountsByEmail(email);
    if (accounts.length === 0) {
      // Record rate-limit timestamp without sending an email to prevent enumeration
      await otpRef.set(
        {
          lastSentAt: now,
          windowStart: rateCheck.nextWindowStart,
          sendCount: rateCheck.nextSendCount,
        },
        { merge: true }
      );
      return {
        success: true,
        message: 'If an active Indeva hosting account matches this email, we sent a 6-digit login code.',
      };
    }

    // Generate cryptographically secure 6-digit OTP
    const code = String(randomInt(100000, 1000000));
    const salt = randomBytes(16).toString('hex');
    const codeHash = hashOtpCode(salt, code);
    const clientFirstName = accounts[0].customerName.split(' ')[0] || 'there';

    await otpRef.set({
      email,
      salt,
      codeHash,
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      lastSentAt: now,
      windowStart: rateCheck.nextWindowStart,
      sendCount: rateCheck.nextSendCount,
    });

    const resend = getResendClient();
    const htmlEmail = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 24px 16px; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; }
          .header { background-color: #0B1220; padding: 24px 28px; text-align: center; border-bottom: 3px solid #ff8f26; }
          .header h1 { margin: 0; font-size: 22px; color: #ffffff; letter-spacing: -0.5px; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; text-transform: uppercase; letter-spacing: 1px; }
          .content { padding: 30px 28px; }
          .code-box { background: #fff8f2; border: 1px solid #fed7aa; border-radius: 12px; padding: 20px; text-align: center; margin: 22px 0; }
          .code { font-family: 'Courier New', monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0f172a; }
          .footer { background: #f8fafc; padding: 16px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>indeva<span style="color: #ff8f26;">.</span></h1>
            <p>Client Hosting &amp; Email Portal</p>
          </div>
          <div class="content">
            <p style="margin-top: 0; font-size: 15px;">Hi ${clientFirstName},</p>
            <p style="font-size: 14px; color: #475569; line-height: 1.6;">
              Use the 6-digit verification code below to sign in to your Indeva Client Portal. This code expires in <strong>10 minutes</strong>.
            </p>
            <div class="code-box">
              <div class="code">${code}</div>
            </div>
            <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 0;">
              If you did not request this code, you can safely ignore this email.
            </p>
          </div>
          <div class="footer">
            &copy; ${new Date().getFullYear()} Indeva Websites · indevasa.com
          </div>
        </div>
      </body>
      </html>
    `;

    const sendRes = await resend.emails.send({
      from: 'Indeva Client Portal <web@indevasa.com>',
      to: [email],
      subject: `${code} is your Indeva Client Portal login code`,
      html: htmlEmail,
      text: `Hi ${clientFirstName},\n\nYour Indeva Client Portal login code is: ${code}\n\nThis code expires in 10 minutes. If you did not request it, you can safely ignore this email.\n\n— Indeva Websites`,
    });

    if (sendRes.error) {
      console.error('Failed to send client OTP email:', sendRes.error);
      return { success: false, error: 'Unable to send login code right now. Please try again.' };
    }

    return {
      success: true,
      message: 'If an active Indeva hosting account matches this email, we sent a 6-digit login code.',
    };
  } catch (error) {
    console.error('requestClientLoginCode error:', error);
    return { success: false, error: 'Unable to process login request right now. Please try again.' };
  }
}

/**
 * Step 2: Verify the 6-digit OTP and mint a Firebase custom token for the client portal.
 */
export async function verifyClientLoginCode(rawEmail: string, rawCode: string) {
  try {
    const email = (rawEmail || '').trim().toLowerCase();
    const code = (rawCode || '').replace(/\D/g, '').trim();

    if (!email || code.length !== 6) {
      return { success: false, error: 'Please enter the full 6-digit verification code.' };
    }

    const emailDocId = hashEmail(email);
    const otpRef = db.collection('_client_portal_otps').doc(emailDocId);
    const now = Date.now();

    const verification = await db.runTransaction(async (tx) => {
      const snap = await tx.get(otpRef);
      if (!snap.exists) {
        return { ok: false as const, error: 'Invalid or expired verification code.' };
      }

      const data = snap.data()!;
      const expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : 0;
      const attempts = typeof data.attempts === 'number' ? data.attempts : 0;
      const salt = typeof data.salt === 'string' ? data.salt : '';
      const storedHash = typeof data.codeHash === 'string' ? data.codeHash : '';

      if (!salt || !storedHash || now > expiresAt) {
        return { ok: false as const, error: 'This code has expired. Please request a new code.' };
      }

      if (attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
        return { ok: false as const, error: 'Too many incorrect attempts. Please request a new code.' };
      }

      const computedHash = hashOtpCode(salt, code);
      const a = Buffer.from(storedHash, 'hex');
      const b = Buffer.from(computedHash, 'hex');
      const isValid = a.length === b.length && timingSafeEqual(a, b);

      if (!isValid) {
        tx.update(otpRef, { attempts: attempts + 1 });
        return { ok: false as const, error: 'Incorrect verification code. Please try again.' };
      }

      // Single-use OTP: invalidate the active code while preserving send rate metadata
      tx.set(
        otpRef,
        {
          codeHash: '',
          salt: '',
          expiresAt: 0,
          attempts: 0,
          lastSentAt: data.lastSentAt || now,
          windowStart: data.windowStart || now,
          sendCount: data.sendCount || 1,
        },
        { merge: true }
      );

      return { ok: true as const };
    });

    if (!verification.ok) {
      return { success: false, error: verification.error };
    }

    // Re-confirm the client still has an active hosting account
    const accounts = await getClientHostingAccountsByEmail(email);
    if (accounts.length === 0) {
      return { success: false, error: 'No active hosting portal account was found for this email.' };
    }

    const auth = getAuth();
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(email);
      if (!userRecord.emailVerified) {
        userRecord = await auth.updateUser(userRecord.uid, { emailVerified: true });
      }
    } catch {
      userRecord = await auth.createUser({
        email,
        emailVerified: true,
        displayName: accounts[0].customerName,
      });
    }

    const adminUid = process.env.ADMIN_FIREBASE_UID;
    if (userRecord.uid !== adminUid) {
      const existingClaims = userRecord.customClaims || {};
      if (existingClaims.role !== 'client') {
        await auth.setCustomUserClaims(userRecord.uid, {
          ...existingClaims,
          role: 'client',
        });
      }
    }

    const customToken = await auth.createCustomToken(userRecord.uid, {
      portal: 'client',
    });

    return { success: true, customToken };
  } catch (error) {
    console.error('verifyClientLoginCode error:', error);
    return { success: false, error: 'Unable to verify code right now. Please try again.' };
  }
}

/**
 * Step 3: Exchange the client Firebase ID token for an isolated httpOnly __client_session cookie.
 * Completely separate from the admin __session cookie.
 */
export async function createClientSession(idToken: string) {
  try {
    if (typeof idToken !== 'string' || idToken.length > 10_000) {
      throw new Error('Invalid authentication token.');
    }

    const auth = getAuth();
    const decoded = await auth.verifyIdToken(idToken, true);
    const email = decoded.email?.trim().toLowerCase();

    if (!email || decoded.email_verified !== true) {
      throw new Error('Verified email address required.');
    }

    const age = Date.now() / 1000 - decoded.auth_time;
    if (!Number.isFinite(age) || age < 0 || age > 5 * 60) {
      throw new Error('Session expired during sign-in. Please try again.');
    }

    const accounts = await getClientHostingAccountsByEmail(email);
    if (accounts.length === 0) {
      throw new Error('No active hosting account found for this email.');
    }

    const sessionCookie = await auth.createSessionCookie(idToken, {
      expiresIn: CLIENT_SESSION_DURATION_MS,
    });

    (await cookies()).set(CLIENT_SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: CLIENT_SESSION_DURATION_MS / 1000,
      path: '/',
    });

    return { success: true };
  } catch (error) {
    console.error('Client session creation failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unable to establish client session.',
    };
  }
}

/**
 * Signs out the client portal session without impacting any admin dashboard session.
 */
export async function clientLogout() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(CLIENT_SESSION_COOKIE)?.value;

  if (cookie) {
    try {
      const decoded = await getAuth().verifySessionCookie(cookie, true);
      if (decoded.uid !== process.env.ADMIN_FIREBASE_UID) {
        await getAuth().revokeRefreshTokens(decoded.uid);
      }
    } catch {
      // Safe fallback: always clear the cookie
    }
  }

  cookieStore.delete(CLIENT_SESSION_COOKIE);
  redirect('/portal/login');
}
