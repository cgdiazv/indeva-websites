import { redirect } from 'next/navigation';
import {
  requireClientSession,
  getClientHostingAccountsByEmail,
  getClientPayments,
} from '@/lib/clientSession';
import ClientPortalView from '@/components/portal/ClientPortalView';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Client Portal | Indeva Websites',
  description: 'Manage your Indeva Websites cloud hosting, business email, and annual renewals.',
};

export default async function ClientPortalPage() {
  let session;
  try {
    session = await requireClientSession();
  } catch {
    redirect('/portal/login');
  }

  const accounts = await getClientHostingAccountsByEmail(session.email);
  const payments = await getClientPayments(
    session.email,
    accounts.map((a) => a.domain)
  );

  const defaultMailServer =
    process.env.MXROUTE_SERVER || process.env.NEXT_PUBLIC_MXROUTE_SERVER || '';
  const defaultWebmailUrl =
    process.env.NEXT_PUBLIC_MXROUTE_WEBMAIL_URL || 'https://panel.indevasa.com';

  return (
    <ClientPortalView
      clientEmail={session.email}
      accounts={accounts}
      payments={payments}
      defaultMailServer={defaultMailServer}
      defaultWebmailUrl={defaultWebmailUrl}
    />
  );
}
