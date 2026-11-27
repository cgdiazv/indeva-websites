'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth, getMultiFactorResolver, inMemoryPersistence, setPersistence,
  signInWithEmailAndPassword, signOut, TotpMultiFactorGenerator,
  PhoneMultiFactorGenerator,
  type Auth, type MultiFactorError, type MultiFactorResolver,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { createAdminSession } from '@/app/actions/auth';
import EnrollAuthenticator from '@/components/dashboard/EnrollAuthenticator';
import { LoadingSpinner } from '@/components/icons/ArrowIcons';

function isMultiFactorError(error: unknown): error is MultiFactorError {
  if (!(error instanceof FirebaseError) || error.code !== 'auth/multi-factor-auth-required') return false;
  return typeof error.customData?.appName === 'string' && error.customData?.operationType === 'signIn';
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null);
  const [enrollmentAuth, setEnrollmentAuth] = useState<Auth | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Automatically focus the first code box when MFA resolver is active
  useEffect(() => {
    if (resolver && !enrolling) {
      const timer = setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [resolver, enrolling]);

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

    if (newDigits.every(d => d !== '') && fullCode.length === 6) {
      submit(undefined, fullCode);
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
      submit(undefined, fullCode);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text');
    handlePasteString(pasteData);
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

  async function submit(event?: React.FormEvent, codeToVerify?: string) {
    if (event) event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');
    const effectiveCode = (codeToVerify ?? code).trim();

    try {
      const config = {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      };
      if (!config.apiKey || !config.authDomain || !config.projectId) throw new Error('Firebase is not configured.');
      const auth = getAuth(getApps()[0] || initializeApp(config));
      await setPersistence(auth, inMemoryPersistence);

      if (!resolver) {
        try {
          await signInWithEmailAndPassword(auth, email.trim(), password);
          await signOut(auth);
          setPassword('');
          setError('Esta cuenta debe tener autenticación de dos factores habilitada.');
        } catch (signInError) {
          if (isMultiFactorError(signInError)) {
            const challenge = getMultiFactorResolver(auth, signInError);
            if (!challenge.hints.some(hint => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID)) {
              if (!challenge.hints.some(hint => hint.factorId === PhoneMultiFactorGenerator.FACTOR_ID)) {
                throw new Error('No supported MFA factor is enrolled.');
              }
              setEnrollmentAuth(auth);
              setEnrolling(true);
            }
            setResolver(challenge);
            setPassword('');
            setDigits(['', '', '', '', '', '']);
            setCode('');
          } else {
            throw signInError;
          }
        }
      } else {
        if (!effectiveCode || effectiveCode.length < 6) {
          throw new Error('El código debe tener 6 dígitos.');
        }
        const hint = resolver.hints.find(item => item.factorId === TotpMultiFactorGenerator.FACTOR_ID);
        if (!hint) throw new Error('Authenticator factor not found.');
        const credential = await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, effectiveCode));
        try {
          const result = await createAdminSession(await credential.user.getIdToken());
          if (!result.success) throw new Error(result.error);
        } finally {
          await signOut(auth);
        }
        router.replace('/dashboard');
        router.refresh();
      }
    } catch (signInError) {
      if (signInError instanceof FirebaseError) {
        if (
          signInError.code === 'auth/invalid-credential' ||
          signInError.code === 'auth/wrong-password' ||
          signInError.code === 'auth/user-not-found'
        ) {
          setError('Correo electrónico o contraseña incorrectos.');
        } else if (signInError.code === 'auth/too-many-requests') {
          setError('Demasiados intentos fallidos. Por favor espera unos momentos antes de reintentar.');
        } else if (
          signInError.code === 'auth/invalid-verification-code' ||
          signInError.code === 'auth/code-expired'
        ) {
          setError('El código de autenticación es incorrecto o ha expirado.');
        } else {
          setError(`Error de autenticación (${signInError.code}). Verifica tus datos.`);
        }
      } else if (signInError instanceof Error) {
        setError(signInError.message);
      } else {
        setError('No se pudo iniciar sesión. Verifica tus credenciales y código.');
      }

      if (resolver) {
        setDigits(['', '', '', '', '', '']);
        setCode('');
        setTimeout(() => {
          inputRefs.current[0]?.focus();
        }, 50);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl shadow-lg border border-gray-100">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Acceso Privado</h2>
          <p className="mt-2 text-center text-sm text-gray-600">Solo para administradores de Indeva</p>
        </div>

        {resolver && enrolling && enrollmentAuth ? (
          <EnrollAuthenticator
            auth={enrollmentAuth}
            resolver={resolver}
            onCancel={() => {
              setResolver(null);
              setEnrollmentAuth(null);
              setEnrolling(false);
              setCode('');
              setDigits(['', '', '', '', '', '']);
              setError('');
            }}
          />
        ) : (
          <form className="space-y-6" onSubmit={submit}>
            {!resolver ? (
              <>
                <label className="block text-sm font-medium text-gray-700">
                  Correo electrónico
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    className="block w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] outline-none"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Contraseña
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    className="block w-full mt-1 px-3 py-2 border border-gray-300 rounded-md focus:border-[#ff8f26] focus:ring-1 focus:ring-[#ff8f26] outline-none"
                  />
                </label>
              </>
            ) : (
              <div className="space-y-3">
                <span className="block text-sm font-medium text-gray-700 text-center">
                  Código de la aplicación de autenticación
                </span>

                {busy ? (
                  /* Processing loader replacing the 6 input boxes */
                  <div className="h-16 flex flex-col items-center justify-center gap-2 bg-orange-50/60 rounded-xl border border-orange-200/80 transition-all">
                    <LoadingSpinner className="w-6 h-6 text-[#ff8f26]" />
                    <span className="text-xs font-medium text-orange-600 animate-pulse">
                      Verificando código...
                    </span>
                  </div>
                ) : (
                  /* 6 individual boxes for the 6-digit code */
                  <div className="flex justify-center items-center gap-2 sm:gap-3">
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        ref={el => { inputRefs.current[index] = el; }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={e => handleDigitChange(index, e.target.value)}
                        onKeyDown={e => handleKeyDown(index, e)}
                        onPaste={handlePaste}
                        onFocus={e => e.target.select()}
                        className="w-11 h-14 sm:w-12 sm:h-14 text-center text-2xl font-bold text-gray-900 bg-white border border-gray-300 rounded-lg focus:border-[#ff8f26] focus:ring-2 focus:ring-[#ff8f26]/20 outline-none transition-all shadow-xs"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {error && (
              <p role="alert" className="text-red-600 text-sm text-center bg-red-50 p-2.5 rounded-md border border-red-100">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || (Boolean(resolver) && code.length < 6)}
              className="w-full py-2.5 rounded-md text-white font-medium bg-[#ff8f26] hover:bg-[#e57b18] disabled:opacity-70 transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? (
                <>
                  <LoadingSpinner className="w-4 h-4 text-white" />
                  <span>{resolver ? 'Verificando código...' : 'Autenticando...'}</span>
                </>
              ) : (
                resolver ? 'Verificar código' : 'Continuar'
              )}
            </button>

            {resolver && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setResolver(null);
                  setCode('');
                  setDigits(['', '', '', '', '', '']);
                  setError('');
                }}
                className="w-full text-sm text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
              >
                Volver a iniciar sesión
              </button>
            )}

            <div className="text-center">
              <Link href="/" className="text-sm text-gray-500 hover:text-gray-700 transition-colors">
                Volver al inicio
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
