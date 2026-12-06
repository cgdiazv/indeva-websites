'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithCustomToken,
  signOut,
} from 'firebase/auth';
import {
  requestClientLoginCode,
  verifyClientLoginCode,
  createClientSession,
} from '@/app/actions/clientAuth';
import { LoadingSpinner } from '@/components/icons/ArrowIcons';

export default function ClientPortalLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (step === 'code') {
      const timer = setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [step]);

  const handleDigitChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');
    if (!cleaned) {
      const newDigits = [...digits];
      newDigits[index] = '';
      setDigits(newDigits);
      setCode(newDigits.join(''));
      return;
    }

    if (cleaned.length > 1) {
      handlePasteString(cleaned);
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = cleaned[cleaned.length - 1];
    setDigits(newDigits);
    const fullCode = newDigits.join('');
    setCode(fullCode);

    if (index < 5 && cleaned) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newDigits.every((d) => d !== '') && fullCode.length === 6) {
      handleVerifyCode(undefined, fullCode);
    }
  };

  const handlePasteString = (pasted: string) => {
    const raw = pasted.replace(/\D/g, '').slice(0, 6);
    if (!raw) return;

    const newDigits = [...digits];
    for (let i = 0; i < 6; i++) {
      newDigits[i] = raw[i] || '';
    }
    setDigits(newDigits);
    const fullCode = newDigits.join('');
    setCode(fullCode);

    const nextIndex = Math.min(raw.length, 5);
    inputRefs.current[nextIndex]?.focus();

    if (raw.length === 6) {
      handleVerifyCode(undefined, fullCode);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    handlePasteString(e.clipboardData.getData('text'));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const newDigits = [...digits];
        newDigits[index - 1] = '';
        setDigits(newDigits);
        setCode(newDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  async function handleRequestCode(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    setInfo('');

    try {
      const result = await requestClientLoginCode(email.trim());
      if (!result.success) {
        setError(result.error || 'Could not send verification code.');
        return;
      }

      setInfo(
        result.message ||
          'If an active Indeva hosting account matches this email, we sent a 6-digit login code.'
      );
      setDigits(['', '', '', '', '', '']);
      setCode('');
      setStep('code');
    } catch {
      setError('Unable to send verification code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyCode(e?: React.FormEvent, codeToVerify?: string) {
    if (e) e.preventDefault();
    if (busy) return;

    const effectiveCode = (codeToVerify ?? code).trim();
    if (effectiveCode.length < 6) {
      setError('Please enter all 6 digits of your login code.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const verifyResult = await verifyClientLoginCode(email.trim(), effectiveCode);
      if (!verifyResult.success || !verifyResult.customToken) {
        throw new Error(verifyResult.error || 'Invalid or expired verification code.');
      }

      const config = {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      };
      if (!config.apiKey || !config.authDomain || !config.projectId) {
        throw new Error('Authentication service is not configured.');
      }

      const auth = getAuth(getApps()[0] || initializeApp(config));
      await setPersistence(auth, inMemoryPersistence);

      const credential = await signInWithCustomToken(auth, verifyResult.customToken);
      try {
        const idToken = await credential.user.getIdToken();
        const sessionRes = await createClientSession(idToken);
        if (!sessionRes.success) {
          throw new Error(sessionRes.error || 'Unable to start client session.');
        }
      } finally {
        await signOut(auth);
      }

      router.replace('/portal');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify code. Please check the digits and try again.'
      );
      setDigits(['', '', '', '', '', '']);
      setCode('');
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 50);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 py-12 px-4 selection:bg-[#ff8f26] selection:text-white">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-9 rounded-3xl shadow-xl border border-slate-200/80">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-[#ff8f26] flex items-center justify-center shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-indeva.png"
                alt="Indeva Websites"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col text-left leading-none">
              <span className="text-xl font-bold tracking-tight text-slate-900">indeva</span>
              <span className="text-[10px] font-mono tracking-wider text-slate-400 uppercase">
                Client Portal
              </span>
            </div>
          </Link>

          <div className="pt-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              {step === 'email' ? 'Access Your Hosting' : 'Enter Verification Code'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              {step === 'email'
                ? 'View your hosting status, email settings, webmail, and billing in one place.'
                : `We sent a 6-digit login code to ${email.trim().toLowerCase()}`}
            </p>
          </div>
        </div>

        {step === 'email' ? (
          <form className="space-y-5" onSubmit={handleRequestCode}>
            <div>
              <label
                htmlFor="portal-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Account Email Address
              </label>
              <input
                id="portal-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourcompany.com"
                className="block w-full px-4 py-3 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] outline-none transition-all"
              />
              <span className="text-[11px] text-slate-400 mt-1.5 block">
                Use the email address on file for your Indeva hosting account. No password needed.
              </span>
            </div>

            {error && (
              <p
                role="alert"
                className="text-red-600 text-xs sm:text-sm text-center bg-red-50 p-3 rounded-xl border border-red-100"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 px-5 rounded-xl text-sm sm:text-base font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-70 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed active:scale-[0.99]"
            >
              {busy ? (
                <>
                  <LoadingSpinner className="w-4 h-4 text-white" />
                  <span>Sending login code...</span>
                </>
              ) : (
                <span>Send 6-Digit Login Code</span>
              )}
            </button>
          </form>
        ) : (
          <form className="space-y-6" onSubmit={handleVerifyCode}>
            {info && !error && (
              <p className="text-xs text-slate-600 text-center bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                {info}
              </p>
            )}

            <div className="space-y-3">
              <span className="block text-xs font-semibold text-slate-700 text-center">
                6-Digit Email Code
              </span>

              {busy ? (
                <div className="h-16 flex flex-col items-center justify-center gap-2 bg-orange-50/60 rounded-xl border border-orange-200/80 transition-all">
                  <LoadingSpinner className="w-6 h-6 text-[#ff8f26]" />
                  <span className="text-xs font-medium text-[#ff8f26] animate-pulse">
                    Verifying code...
                  </span>
                </div>
              ) : (
                <div className="flex justify-center items-center gap-2 sm:gap-2.5">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      pattern="[0-9]*"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(index, e)}
                      onPaste={handlePaste}
                      onFocus={(e) => e.target.select()}
                      aria-label={`Verification digit ${index + 1}`}
                      className="w-11 h-14 sm:w-12 sm:h-14 text-center text-2xl font-bold text-slate-900 bg-white border border-slate-300 rounded-xl focus:border-[#ff8f26] focus:ring-2 focus:ring-[#ff8f26]/20 outline-none transition-all shadow-xs"
                    />
                  ))}
                </div>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="text-red-600 text-xs sm:text-sm text-center bg-red-50 p-3 rounded-xl border border-red-100"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || code.length < 6}
              className="w-full py-3.5 px-5 rounded-xl text-sm sm:text-base font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-70 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed active:scale-[0.99]"
            >
              {busy ? (
                <>
                  <LoadingSpinner className="w-4 h-4 text-white" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Verify &amp; Open Portal</span>
              )}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setDigits(['', '', '', '', '', '']);
                  setError('');
                  setInfo('');
                }}
                className="text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                ← Use a different email
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRequestCode()}
                className="font-semibold text-[#ff8f26] hover:text-[#e57b18] transition-colors cursor-pointer"
              >
                Resend code
              </button>
            </div>
          </form>
        )}

        <div className="pt-4 border-t border-slate-100 text-center space-y-2">
          <p className="text-[11px] text-slate-400">
            Need help accessing your account? Email{' '}
            <a href="mailto:web@indevasa.com" className="text-slate-600 hover:text-[#ff8f26] underline">
              web@indevasa.com
            </a>
          </p>
          <div>
            <Link
              href="/"
              className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              Back to Indeva Websites
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
