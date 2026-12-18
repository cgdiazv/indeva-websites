import {
  buildIndevaAccentRule,
  buildIndevaButton,
  buildIndevaFooter,
  buildIndevaHeader,
  buildIndevaNumberedRows,
  escapeEmailHtml,
  INDEVA_EMAIL_COLORS,
  INDEVA_EMAIL_FONT,
  wrapIndevaBandedEmail,
} from '@/lib/emailLayout';
import {
  getFirstName,
  type WeeklyTipEpisode,
  type WeeklyTipPoint,
} from '@/lib/weeklyTips';

export const ACTIVE_HOSTING_LIST_ID = 'active-hosting-clients';
export const MONDAY_TIPS_CAMPAIGN_ID = 'monday-tips-series';

export type MailingLanguageMode = 'en' | 'es' | 'bilingual';
export type CampaignType = 'series' | 'broadcast';
export type CampaignCtaTarget = 'portal' | 'website' | 'request_update' | 'custom' | 'none';

export const WEEKDAY_OPTIONS: Array<{ value: number; label: string; short: string }> = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 0, label: 'Sunday', short: 'Sun' },
];

export function getWeekdayLabel(day: number): string {
  return WEEKDAY_OPTIONS.find((d) => d.value === day)?.label || 'Monday';
}

export function getWeekdayShort(day: number): string {
  return WEEKDAY_OPTIONS.find((d) => d.value === day)?.short || 'Mon';
}

export interface MailingListMember {
  email: string;
  name: string;
  domain: string;
  domains?: string[];
  notes?: string;
  source: 'hosting_sync' | 'manual';
  addedAt?: string;
  unsubscribed: boolean;
  unsubscribedAt?: string;
}

export interface MailingList {
  id: string;
  name: string;
  description: string;
  source: 'hosting_sync' | 'custom';
  createdAt: string;
  updatedAt: string;
  members: MailingListMember[];
}

export interface CampaignEmail {
  id: string;
  order: number;
  languageMode: MailingLanguageMode;
  categoryEn: string;
  categoryEs: string;
  subjectEn: string;
  subjectEs: string;
  headlineEn: string;
  headlineEs: string;
  introEn: string;
  introEs: string;
  pointsEn: WeeklyTipPoint[];
  pointsEs: WeeklyTipPoint[];
  actionStepEn: string;
  actionStepEs: string;
  ctaLabelEn: string;
  ctaLabelEs: string;
  ctaTarget: CampaignCtaTarget;
  ctaCustomUrl?: string;
  sentAt?: string;
}

export interface MailingCampaign {
  id: string;
  name: string;
  description: string;
  type: CampaignType;
  defaultLanguage: MailingLanguageMode;
  listIds: string[];
  scheduleEnabled: boolean;
  scheduleDayOfWeek: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  nextEmailIndex: number;
  lastSentAt?: string;
  lastSentEmailId?: string;
  isSystem?: boolean;
  emails: CampaignEmail[];
  createdAt: string;
  updatedAt: string;
}

export interface MailingDispatchLog {
  id: string;
  campaignId: string;
  campaignName: string;
  emailId: string;
  emailOrder: number;
  subject: string;
  listNames: string[];
  trigger: 'manual' | 'cron';
  sentAt: string;
  totalEligible: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  errors: Array<{ email: string; error: string }>;
}

export function weeklyTipToCampaignEmail(ep: WeeklyTipEpisode): CampaignEmail {
  return {
    id: ep.id,
    order: ep.weekNumber,
    languageMode: 'bilingual',
    categoryEn: ep.categoryEn,
    categoryEs: ep.categoryEs,
    subjectEn: ep.subjectEn,
    subjectEs: ep.subjectEs,
    headlineEn: ep.headlineEn,
    headlineEs: ep.headlineEs,
    introEn: ep.introEn,
    introEs: ep.introEs,
    pointsEn: ep.tipsEn || [],
    pointsEs: ep.tipsEs || [],
    actionStepEn: ep.actionStepEn || '',
    actionStepEs: ep.actionStepEs || '',
    ctaLabelEn: ep.ctaLabelEn || 'Open Your Client Portal',
    ctaLabelEs: ep.ctaLabelEs || 'Abrir Portal de Clientes',
    ctaTarget: ep.ctaTarget || 'portal',
  };
}

export function campaignEmailToWeeklyTip(email: CampaignEmail): WeeklyTipEpisode {
  return {
    id: email.id,
    weekNumber: email.order,
    categoryEn: email.categoryEn,
    categoryEs: email.categoryEs,
    subjectEn: email.subjectEn,
    subjectEs: email.subjectEs,
    headlineEn: email.headlineEn,
    headlineEs: email.headlineEs,
    introEn: email.introEn,
    introEs: email.introEs,
    tipsEn: email.pointsEn || [],
    tipsEs: email.pointsEs || [],
    actionStepEn: email.actionStepEn || '',
    actionStepEs: email.actionStepEs || '',
    ctaLabelEn: email.ctaLabelEn || 'Open Your Client Portal',
    ctaLabelEs: email.ctaLabelEs || 'Abrir Portal de Clientes',
    ctaTarget:
      email.ctaTarget === 'website'
        ? 'website'
        : email.ctaTarget === 'request_update'
          ? 'request_update'
          : 'portal',
  };
}

function interpolateText(
  template: string,
  vars: { firstName: string; name: string; domain: string },
  lang: 'en' | 'es'
): string {
  const safeDomain = vars.domain?.trim() || (lang === 'es' ? 'tu sitio web' : 'your website');
  const safeName = vars.name?.trim() || (lang === 'es' ? 'Cliente' : 'Friend');
  const safeFirst = vars.firstName?.trim() || (lang === 'es' ? 'Hola' : 'there');

  return String(template || '')
    .replace(/\{\{\s*firstName\s*\}\}/gi, safeFirst)
    .replace(/\{\{\s*(?:customerName|name)\s*\}\}/gi, safeName)
    .replace(/\{\{\s*domain\s*\}\}/gi, safeDomain);
}

function formatParagraphsHtml(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return '';
  return paragraphs
    .map(
      (p, idx) =>
        `<p style="margin:${idx === 0 ? '0' : '14px 0 0 0'};font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:400;line-height:24px;color:${INDEVA_EMAIL_COLORS.body};">${escapeEmailHtml(p).replace(/\n/g, '<br />')}</p>`
    )
    .join('');
}

export function buildCampaignSubject(
  email: CampaignEmail,
  vars: { firstName: string; name: string; domain: string },
  campaignType: CampaignType = 'broadcast'
): string {
  const en = interpolateText(email.subjectEn || email.headlineEn || '', vars, 'en').trim();
  const es = interpolateText(email.subjectEs || email.headlineEs || '', vars, 'es').trim();

  if (email.languageMode === 'en') {
    return en || es || 'Update from Indeva Websites';
  }
  if (email.languageMode === 'es') {
    return es || en || 'Novedades de Indeva Websites';
  }

  // Bilingual
  if (campaignType === 'series' && email.order > 0 && en && es) {
    return `Week ${email.order}: ${en} · ${es}`;
  }
  if (en && es) return `${en} · ${es}`;
  return en || es || 'Update from Indeva Websites';
}

function resolveCtaHref(
  email: CampaignEmail,
  portalUrl: string,
  domain: string,
  baseUrl: string
): string | null {
  if (email.ctaTarget === 'none') return null;
  if (email.ctaTarget === 'custom') {
    const raw = (email.ctaCustomUrl || '').trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.startsWith('/')) return `${baseUrl.replace(/\/$/, '')}${raw}`;
    return `https://${raw}`;
  }
  if (email.ctaTarget === 'website') {
    const cleanDomain = (domain || '').replace(/^https?:\/\//i, '').trim();
    return cleanDomain ? `https://${cleanDomain}` : baseUrl;
  }
  return portalUrl;
}

export function buildCampaignEmailHtml(options: {
  campaignName: string;
  campaignType: CampaignType;
  email: CampaignEmail;
  recipientName: string;
  domain?: string;
  portalUrl: string;
  baseUrl?: string;
  unsubscribeUrl: string;
}): string {
  const {
    campaignName,
    campaignType,
    email,
    recipientName,
    domain = '',
    portalUrl,
    baseUrl = 'https://indevasa.com',
    unsubscribeUrl,
  } = options;

  const firstName = getFirstName(recipientName);
  const vars = {
    firstName,
    name: recipientName || 'Client',
    domain: domain || '',
  };

  const ctaHref = resolveCtaHref(email, portalUrl, domain, baseUrl);
  const subjectTitle = buildCampaignSubject(email, vars, campaignType);

  const renderSingleLanguage = (lang: 'en' | 'es') => {
    const isEs = lang === 'es';
    const category = escapeEmailHtml(
      (isEs ? email.categoryEs : email.categoryEn) || campaignName
    );
    const headline = escapeEmailHtml(
      interpolateText(isEs ? email.headlineEs : email.headlineEn, vars, lang)
    );
    const intro = interpolateText(isEs ? email.introEs : email.introEn, vars, lang);
    const points = (isEs ? email.pointsEs : email.pointsEn) || [];
    const actionStep = interpolateText(
      isEs ? email.actionStepEs : email.actionStepEn,
      vars,
      lang
    ).trim();
    const ctaLabel = escapeEmailHtml(
      (isEs ? email.ctaLabelEs : email.ctaLabelEn) ||
        (isEs ? 'Abrir Portal de Clientes' : 'Open Client Portal')
    );

    const greeting = isEs
      ? `Hola ${escapeEmailHtml(firstName)},`
      : `Hi ${escapeEmailHtml(firstName)},`;

    const hasPoints = points.some((p) => p.heading.trim() || p.body.trim());
    const numberedPointsHtml = hasPoints
      ? buildIndevaNumberedRows(
          points
            .filter((p) => p.heading.trim() || p.body.trim())
            .map((p) => ({
              titleHtml: escapeEmailHtml(interpolateText(p.heading, vars, lang)),
              bodyHtml: escapeEmailHtml(interpolateText(p.body, vars, lang)),
            })),
          { dark: true }
        )
      : '';

    const rightLabel =
      campaignType === 'series'
        ? isEs
          ? `Semana ${email.order}`
          : `Week ${email.order}`
        : campaignName;

    const unsubscribeFooterHtml = isEs
      ? `Recibes este correo porque estás suscrito a <strong style="color:#475569;">${escapeEmailHtml(campaignName)}</strong> de Indeva Websites. <a href="${escapeEmailHtml(unsubscribeUrl)}" style="color:#676C74;text-decoration:underline;">Cancelar suscripción</a>.`
      : `You are receiving this email because you are subscribed to <strong style="color:#475569;">${escapeEmailHtml(campaignName)}</strong> from Indeva Websites. <a href="${escapeEmailHtml(unsubscribeUrl)}" style="color:#676C74;text-decoration:underline;">Unsubscribe</a>.`;

    const innerRows = `
      <!-- Band 1: Hero & Intro -->
      <tr>
        <td class="band-pad" style="padding:36px 44px 36px 44px;background-color:#ffffff;">
          ${buildIndevaHeader({
            tagline: isEs ? 'Sitios Web y Hosting' : 'Websites & Cloud Hosting',
            rightLabel,
            rightSubLabel: domain || undefined,
            withDivider: true,
          })}
          <p style="margin:0 0 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
            ${category}
          </p>
          <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:700;line-height:36px;letter-spacing:-0.6px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
            ${headline}
          </h1>
          ${buildIndevaAccentRule(16, 20)}
          <p style="margin:0 0 12px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:700;line-height:22px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
            ${greeting}
          </p>
          ${formatParagraphsHtml(intro)}
        </td>
      </tr>

      ${
        hasPoints
          ? `
      <!-- Band 2: Dark Midnight Highlights -->
      <tr>
        <td class="band-pad" style="padding:40px 44px 40px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};">
          <p style="margin:0 0 24px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accentOnMidnight};">
            ${isEs ? 'Puntos Clave' : 'Key Takeaways'}
          </p>
          ${numberedPointsHtml}
        </td>
      </tr>`
          : ''
      }

      ${
        actionStep || ctaHref
          ? `
      <!-- Band 3: Callout & CTA -->
      <tr>
        <td class="band-pad" style="padding:34px 44px 38px 44px;background-color:#ffffff;${hasPoints ? '' : 'border-top:1px solid #EAECEF;'}">
          ${
            actionStep
              ? `
          <div style="background-color:#F8FAFC;border-left:3px solid ${INDEVA_EMAIL_COLORS.accent};padding:16px 20px;margin-bottom:${ctaHref ? '26px' : '0'};">
            <p style="margin:0 0 6px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
              ${isEs ? 'Siguiente Paso Recomendado' : 'Recommended Next Step'}
            </p>
            <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.body};">
              ${escapeEmailHtml(actionStep).replace(/\n/g, '<br />')}
            </p>
          </div>`
              : ''
          }
          ${
            ctaHref
              ? `<div style="text-align:left;">${buildIndevaButton(ctaLabel, ctaHref)}</div>`
              : ''
          }
        </td>
      </tr>`
          : ''
      }

      ${buildIndevaFooter({
        baseUrl,
        extraBottomHtml: unsubscribeFooterHtml,
      })}
    `;

    return wrapIndevaBandedEmail({
      title: subjectTitle,
      innerRows,
      lang,
    });
  };

  if (email.languageMode === 'en') {
    return renderSingleLanguage('en');
  }
  if (email.languageMode === 'es') {
    return renderSingleLanguage('es');
  }

  // Bilingual (EN + ES) — matches Indeva's editorial banded series layout
  const categoryEn = escapeEmailHtml(email.categoryEn || campaignName);
  const categoryEs = escapeEmailHtml(email.categoryEs || campaignName);
  const headlineEn = escapeEmailHtml(interpolateText(email.headlineEn, vars, 'en'));
  const headlineEs = escapeEmailHtml(interpolateText(email.headlineEs, vars, 'es'));
  const introEn = interpolateText(email.introEn, vars, 'en');
  const introEs = interpolateText(email.introEs, vars, 'es');
  const actionEn = interpolateText(email.actionStepEn, vars, 'en').trim();
  const actionEs = interpolateText(email.actionStepEs, vars, 'es').trim();
  const ctaEn = escapeEmailHtml(email.ctaLabelEn || 'Open Your Client Portal');
  const ctaEs = escapeEmailHtml(email.ctaLabelEs || 'Abrir Portal de Clientes');

  const pointsEn = (email.pointsEn || []).filter((p) => p.heading.trim() || p.body.trim());
  const pointsEs = (email.pointsEs || []).filter((p) => p.heading.trim() || p.body.trim());

  const numberedEnHtml =
    pointsEn.length > 0
      ? buildIndevaNumberedRows(
          pointsEn.map((p) => ({
            titleHtml: escapeEmailHtml(interpolateText(p.heading, vars, 'en')),
            bodyHtml: escapeEmailHtml(interpolateText(p.body, vars, 'en')),
          })),
          { dark: true }
        )
      : '';

  const numberedEsHtml =
    pointsEs.length > 0
      ? buildIndevaNumberedRows(
          pointsEs.map((p) => ({
            titleHtml: escapeEmailHtml(interpolateText(p.heading, vars, 'es')),
            bodyHtml: escapeEmailHtml(interpolateText(p.body, vars, 'es')),
          })),
          { dark: false }
        )
      : '';

  const rightLabel =
    campaignType === 'series' ? `Week ${email.order} · Semana ${email.order}` : campaignName;

  const unsubscribeFooterHtml = `You are receiving this email as a subscriber to <strong style="color:#475569;">${escapeEmailHtml(campaignName)}</strong>. <a href="${escapeEmailHtml(unsubscribeUrl)}" style="color:#676C74;text-decoration:underline;">Unsubscribe / Cancelar suscripción</a>.`;

  const innerRows = `
    <!-- Band 1: English Hero -->
    <tr>
      <td class="band-pad" style="padding:36px 44px 36px 44px;background-color:#ffffff;">
        ${buildIndevaHeader({
          tagline: 'Websites & Cloud Hosting',
          rightLabel,
          rightSubLabel: domain || undefined,
          withDivider: true,
        })}
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom:14px;">
          <tr>
            <td align="left">
              <span style="display:inline-block;padding:3px 9px;background-color:#FFF4E8;color:${INDEVA_EMAIL_COLORS.accent};font-family:${INDEVA_EMAIL_FONT};font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;border-radius:3px;">English</span>
              <span style="margin-left:10px;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#676C74;">${categoryEn}</span>
            </td>
            <td align="right">
              <a href="#version-es" style="font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:600;color:${INDEVA_EMAIL_COLORS.accent};text-decoration:none;">Leer en Español &darr;</a>
            </td>
          </tr>
        </table>
        <h1 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:30px;font-weight:700;line-height:36px;letter-spacing:-0.6px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
          ${headlineEn}
        </h1>
        ${buildIndevaAccentRule(16, 20)}
        <p style="margin:0 0 12px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:700;line-height:22px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
          Hi ${escapeEmailHtml(firstName)},
        </p>
        ${formatParagraphsHtml(introEn)}
      </td>
    </tr>

    ${
      numberedEnHtml
        ? `
    <!-- Band 2: English Points on Midnight -->
    <tr>
      <td class="band-pad" style="padding:40px 44px 40px 44px;background-color:${INDEVA_EMAIL_COLORS.midnight};">
        <p style="margin:0 0 24px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accentOnMidnight};">
          ${campaignType === 'series' ? "This Week's Actionable Tips" : 'Key Highlights'}
        </p>
        ${numberedEnHtml}
      </td>
    </tr>`
        : ''
    }

    ${
      actionEn || ctaHref
        ? `
    <!-- Band 3: English Action & CTA -->
    <tr>
      <td class="band-pad" style="padding:32px 44px 36px 44px;background-color:#ffffff;">
        ${
          actionEn
            ? `
        <div style="background-color:#F8FAFC;border-left:3px solid ${INDEVA_EMAIL_COLORS.accent};padding:16px 20px;margin-bottom:${ctaHref ? '24px' : '0'};">
          <p style="margin:0 0 6px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
            ${campaignType === 'series' ? '2-Minute Action Step' : 'Next Step'}
          </p>
          <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.body};">
            ${escapeEmailHtml(actionEn).replace(/\n/g, '<br />')}
          </p>
        </div>`
            : ''
        }
        ${ctaHref ? `<div>${buildIndevaButton(ctaEn, ctaHref)}</div>` : ''}
      </td>
    </tr>`
        : ''
    }

    <!-- Band 4: Spanish Version -->
    <tr>
      <td id="version-es" class="band-pad" style="padding:38px 44px 38px 44px;background-color:#F8FAFC;border-top:2px solid ${INDEVA_EMAIL_COLORS.accent};">
        <div style="margin-bottom:14px;">
          <span style="display:inline-block;padding:3px 9px;background-color:#1E2235;color:#FFFFFF;font-family:${INDEVA_EMAIL_FONT};font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;border-radius:3px;">Español</span>
          <span style="margin-left:10px;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#676C74;">${categoryEs}</span>
        </div>
        <h2 style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:26px;font-weight:700;line-height:32px;letter-spacing:-0.5px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
          ${headlineEs}
        </h2>
        ${buildIndevaAccentRule(14, 18)}
        <p style="margin:0 0 12px 0;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:700;line-height:22px;color:${INDEVA_EMAIL_COLORS.inkDeep};">
          Hola ${escapeEmailHtml(firstName)},
        </p>
        ${formatParagraphsHtml(introEs)}
        ${numberedEsHtml ? `<div style="margin-top:28px;">${numberedEsHtml}</div>` : ''}
        ${
          actionEs
            ? `
        <div style="background-color:#FFFFFF;border-left:3px solid ${INDEVA_EMAIL_COLORS.accent};padding:16px 20px;margin-top:28px;">
          <p style="margin:0 0 6px 0;font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${INDEVA_EMAIL_COLORS.accent};">
            ${campaignType === 'series' ? 'Paso Rápido de Esta Semana' : 'Siguiente Paso'}
          </p>
          <p style="margin:0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;line-height:22px;color:${INDEVA_EMAIL_COLORS.body};">
            ${escapeEmailHtml(actionEs).replace(/\n/g, '<br />')}
          </p>
        </div>`
            : ''
        }
        ${ctaHref ? `<div style="margin-top:24px;">${buildIndevaButton(ctaEs, ctaHref)}</div>` : ''}
      </td>
    </tr>

    ${buildIndevaFooter({
      baseUrl,
      extraBottomHtml: unsubscribeFooterHtml,
    })}
  `;

  return wrapIndevaBandedEmail({
    title: subjectTitle,
    innerRows,
    lang: 'en',
  });
}
