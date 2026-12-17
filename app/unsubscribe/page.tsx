import Link from 'next/link';
import {
  normalizeEmail,
  setEmailUnsubscribed,
  verifyUnsubscribeToken,
} from '@/lib/weeklyTipsServer';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Email Preferences | Indeva Websites',
  description: 'Manage your Indeva Websites mailing list and email campaign preferences.',
};

type PageProps = {
  searchParams: Promise<{
    email?: string;
    token?: string;
    resubscribed?: string;
  }>;
};

export default async function UnsubscribePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const email = normalizeEmail(params.email || '');
  const token = (params.token || '').trim();
  const resubscribed = params.resubscribed === '1';
  const isValid = Boolean(email && token && verifyUnsubscribeToken(email, token));

  if (isValid) {
    await setEmailUnsubscribed(email, !resubscribed);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#ff8f26] to-[#f97316] px-8 py-6 text-center">
          <p className="text-[11px] font-mono uppercase tracking-widest text-orange-100">
            Indeva Websites · Email Preferences
          </p>
          <h1 className="text-xl font-extrabold text-white mt-1">
            {!isValid
              ? 'Invalid Link / Enlace Inválido'
              : resubscribed
                ? 'Resubscribed / Suscripción Reactivada'
                : 'Unsubscribed / Suscripción Cancelada'}
          </h1>
        </div>

        <div className="p-8 space-y-5">
          {!isValid ? (
            <>
              <p className="text-sm text-slate-600 leading-relaxed">
                This unsubscribe link appears invalid or incomplete. If you would like to stop
                receiving our weekly Monday website tips, please reply directly to any email or
                contact{' '}
                <a href="mailto:web@indevasa.com" className="text-[#ff8f26] font-semibold underline">
                  web@indevasa.com
                </a>
                .
              </p>
              <p className="text-sm text-slate-500 leading-relaxed border-t border-slate-100 pt-4">
                Este enlace parece inválido o incompleto. Si deseas dejar de recibir los consejos
                semanales de los lunes, responde a cualquier correo o escríbenos a{' '}
                <a href="mailto:web@indevasa.com" className="text-[#ff8f26] font-semibold underline">
                  web@indevasa.com
                </a>
                .
              </p>
            </>
          ) : resubscribed ? (
            <>
              <div className="space-y-2">
                <p className="text-sm text-slate-700 leading-relaxed">
                  <strong>{email}</strong> has been re-added to Indeva Websites email updates and
                  campaigns.
                </p>
                <p className="text-sm text-slate-500 leading-relaxed">
                  <strong>{email}</strong> ha sido reactivado en las listas de correo y campañas de
                  Indeva Websites.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  href="/portal"
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#ff8f26] hover:bg-[#e57b18] transition-colors"
                >
                  Open Client Portal
                </Link>
                <Link
                  href={`/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`}
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Unsubscribe again
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm text-slate-700 leading-relaxed">
                  <strong>{email}</strong> has been unsubscribed from{' '}
                  <strong>Indeva Websites mailing lists and campaigns</strong>. You will still
                  receive essential hosting renewal notices and Client Portal login codes.
                </p>
                <p className="text-sm text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
                  <strong>{email}</strong> ha sido dado de baja de las{' '}
                  <strong>listas de correo y campañas de Indeva Websites</strong>. Seguirás
                  recibiendo avisos importantes de renovación de hosting y códigos de acceso al
                  Portal de Clientes.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  href={`/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}&resubscribed=1`}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#0C1322] hover:bg-slate-800 transition-colors"
                >
                  Undo &amp; Resubscribe / Volver a Suscribirme
                </Link>
                <Link
                  href="/portal"
                  className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Client Portal
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
