import {
  buildIndevaAccentRule,
  buildIndevaButton,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaNumberedRows,
  buildIndevaThreeColHighlights,
  escapeEmailHtml,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';

export interface PortalUpdateEmailParams {
  customerName?: string;
  domain?: string;
  portalUrl?: string;
  unsubscribeUrl?: string;
}

export const PORTAL_UPDATE_SUBJECT =
  'New in your Indeva Client Portal: Upload photos & files directly | Nuevo en tu Portal de Clientes: Sube fotos y archivos';

export function buildPortalUpdateEmailHtml({
  customerName = 'Valued Client',
  domain = 'yourwebsite.com',
  portalUrl = 'https://indevasa.com/portal',
  unsubscribeUrl,
}: PortalUpdateEmailParams = {}): string {
  const firstName = (customerName || '').trim().split(/\s+/)[0] || 'there';
  const cleanDomain = (domain || 'yourwebsite.com')
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  const baseUrl = portalUrl.replace(/\/portal\/?$/i, '') || 'https://indevasa.com';

  const safeFirstName = escapeEmailHtml(firstName);
  const safeDomain = escapeEmailHtml(cleanDomain);

  const enSteps = buildIndevaNumberedRows(
    [
      {
        num: '01',
        titleHtml: 'Upload photos &amp; files directly inside Request Changes',
        bodyHtml:
          'Need to swap homepage photos, add new project images, or send updated flyers and logos? Drag and drop up to <strong style="color:#ffffff;">10 photos (JPG, PNG, WEBP) or files (PDF, DOC, DOCX, TXT, CSV, SVG)</strong> &mdash; up to 1 MB each &mdash; right inside your change request, with instant thumbnail previews.',
      },
      {
        num: '02',
        titleHtml: 'Cleaner, unified Client Portal experience',
        bodyHtml:
          'We refreshed your <strong style="color:#ffffff;">Website &amp; Hosting</strong> and <strong style="color:#ffffff;">Billing &amp; Renewals</strong> tabs so every section shares the same clear header, fast action buttons, and organized infrastructure overview.',
      },
      {
        num: '03',
        titleHtml: 'Everything for your website in one place',
        bodyHtml:
          'Open Webmail, set up business email on your phone in 1 click, browse your live website files, download a full ZIP backup anytime, or submit update requests &mdash; all with passwordless 6-digit login.',
      },
    ],
    { dark: true }
  );

  const esSteps = buildIndevaNumberedRows(
    [
      {
        num: '01',
        titleHtml: 'Sube fotos y archivos directamente en Request Changes',
        bodyHtml:
          '¿Quieres cambiar fotos en tu página, agregar trabajos recientes o enviarnos logotipos y documentos? Ahora puedes arrastrar y subir hasta <strong style="color:#050F1E;">10 fotos (JPG, PNG, WEBP) o archivos (PDF, DOC, DOCX, TXT, CSV, SVG)</strong> de hasta 1 MB cada uno directamente al enviar tu solicitud, con vista previa al instante.',
      },
      {
        num: '02',
        titleHtml: 'Portal de Clientes renovado y más limpio',
        bodyHtml:
          'Actualizamos las pestañas de <strong style="color:#050F1E;">Website &amp; Hosting</strong> y <strong style="color:#050F1E;">Billing &amp; Renewals</strong> para que todas las secciones tengan un diseño uniforme, claro y fácil de navegar desde computadora o celular.',
      },
      {
        num: '03',
        titleHtml: 'Todo lo de tu sitio web en un solo lugar',
        bodyHtml:
          'Abre Webmail, configura tu correo empresarial en tu teléfono en 1 clic, explora tus archivos, descarga un respaldo completo en ZIP cuando quieras o solicita cambios &mdash; sin contraseñas que recordar, solo con tu código de acceso de 6 dígitos.',
      },
    ],
    { dark: false }
  );

  const innerRows = `
    <!-- BAND 1: Editorial White Hero (English) -->
    <tr>
      <td class="band-pad" style="padding:36px 44px 44px 44px;background-color:#ffffff;">
        ${buildIndevaHeader({
          tagline: 'Client Portal Update',
          rightLinkHtml: `<a href="#espanol" style="font-family:${INDEVA_EMAIL_FONT};font-size:12px;font-weight:600;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">Leer en Español &darr;</a>`,
          withDivider: false,
        })}
        <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
          Client Portal Updates
        </p>
        <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:31px;font-weight:400;line-height:38px;letter-spacing:-0.8px;color:#111111;">
          Upload photos &amp; files right inside your Client Portal.
        </h1>
        ${buildIndevaAccentRule(14, 18)}
        <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
          Hi ${safeFirstName},
        </p>
        <p style="margin:0 0 24px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:540px;">
          We just rolled out a new set of improvements to your Indeva Client Portal for <strong style="color:#111111;">${safeDomain}</strong> &mdash; making it faster than ever to send us new photos, documents, and website updates in one step.
        </p>
        <a href="${escapeEmailHtml(portalUrl)}" target="_blank" style="display:inline-block;font-family:${INDEVA_EMAIL_FONT};font-size:16px;font-weight:500;line-height:24px;letter-spacing:-0.2px;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">
          Open your Client Portal &nbsp;&rarr;
        </a>
      </td>
    </tr>

    <!-- BAND 2: Quick Highlights (#F9F9F9) -->
    <tr>
      <td class="band-pad" style="padding:40px 44px 42px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
        <h2 style="margin:0 0 26px 0;font-family:${INDEVA_EMAIL_FONT};font-size:23px;font-weight:400;line-height:30px;letter-spacing:-0.5px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
          Highlights at a glance
        </h2>
        ${buildIndevaThreeColHighlights([
          {
            titleHtml: 'Up to 10 Photos &amp; Files',
            bodyHtml: 'Attach JPG, PNG, WEBP photos or PDF, DOC, DOCX, TXT, CSV, and SVG files (up to 1 MB each).',
          },
          {
            titleHtml: 'Instant Confirmation',
            bodyHtml: 'Your files go straight to our engineering team and your confirmation email lists every attachment.',
          },
          {
            titleHtml: 'Unified Portal Design',
            bodyHtml: 'A cleaner, more consistent layout across Website &amp; Hosting, Email, Files, and Billing.',
          },
        ])}
      </td>
    </tr>

    <!-- BAND 3: Midnight Detailed Breakdown (English) -->
    <tr>
      <td class="band-pad" style="padding:48px 44px 50px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};">
        <h2 style="margin:0 0 34px 0;font-family:${INDEVA_EMAIL_FONT};font-size:26px;font-weight:400;line-height:34px;letter-spacing:-0.6px;text-align:center;color:#ffffff;">
          What&rsquo;s new in your portal
        </h2>
        ${enSteps}
        <div style="text-align:center;padding-top:38px;">
          ${buildIndevaButton('Try It in Your Client Portal', portalUrl)}
          <p style="margin:14px 0 0 0;font-family:${INDEVA_EMAIL_FONT};font-size:12px;color:${INDEVA_EMAIL_COLORS.midnightMuted};">
            No password needed &bull; Sign in with your email and a 6-digit code
          </p>
        </div>
      </td>
    </tr>

    <!-- BAND 4: Editorial White Hero (Spanish) -->
    <tr>
      <td id="espanol" class="band-pad" style="padding:46px 44px 36px 44px;background-color:#ffffff;">
        <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
          Novedades del Portal de Clientes
        </p>
        <h2 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:28px;font-weight:400;line-height:35px;letter-spacing:-0.7px;color:#111111;">
          Ahora puedes subir fotos y archivos desde tu Portal de Clientes.
        </h2>
        ${buildIndevaAccentRule(14, 18)}
        <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:#111111;">
          Hola ${safeFirstName},
        </p>
        <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;font-weight:400;line-height:22px;color:#334155;max-width:540px;">
          Acabamos de lanzar mejoras en tu Portal de Clientes de Indeva para <strong style="color:#111111;">${safeDomain}</strong>, pensadas para que enviarnos fotos nuevas, documentos y solicitudes de cambio sea mucho más rápido y sencillo.
        </p>
      </td>
    </tr>

    <!-- BAND 5: Soft Neutral Detailed Breakdown (Spanish) -->
    <tr>
      <td class="band-pad" style="padding:40px 44px 46px 44px;background-color:${INDEVA_EMAIL_COLORS.offWhite};">
        ${esSteps}
        <div style="text-align:center;padding-top:34px;">
          ${buildIndevaButton('Abrir Tu Portal de Clientes', portalUrl)}
        </div>
      </td>
    </tr>

    <!-- BAND 6: Direct Help (White) -->
    <tr>
      <td class="band-pad" style="padding:36px 44px;background-color:#ffffff;text-align:center;">
        <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.mutedBody};">
          Have photos or changes ready for <strong style="color:#111111;">${safeDomain}</strong>? Log in anytime or reply directly to this email (<a href="mailto:web@indevasa.com" style="color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;font-weight:500;">web@indevasa.com</a>).
        </p>
      </td>
    </tr>

    ${buildIndevaFooter({
      baseUrl,
      extraBottomHtml: unsubscribeUrl
        ? `You are receiving this product update as an active Indeva Websites client. &nbsp;&bull;&nbsp; <a href="${escapeEmailHtml(unsubscribeUrl)}" style="color:#676C74;text-decoration:underline;">Unsubscribe / Cancelar suscripción</a>`
        : undefined,
    })}
  `;

  return wrapIndevaBandedEmail({
    title: PORTAL_UPDATE_SUBJECT,
    innerRows,
  });
}
