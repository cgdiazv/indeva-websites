export const INDEVA_EMAIL_FONT =
  "'Helvetica Neue', Roboto, Helvetica, Arial, sans-serif";

export const INDEVA_EMAIL_COLORS = {
  accent: '#ff8f26',
  accentDark: '#e57b18',
  accentOnMidnight: '#FFAD5C',
  midnight: '#1E2235',
  midnightDivider: '#2F354D',
  midnightText: '#D8DEE9',
  midnightMuted: '#94A3B8',
  white: '#FFFFFF',
  offWhite: '#F9F9F9',
  ink: '#111111',
  inkDeep: '#050F1E',
  body: '#334155',
  mutedBody: '#5D6E83',
  muted: '#676C74',
  hairline: '#EAECEF',
  footerRule: '#BCC0C3',
  success: '#0a9d73',
} as const;

export function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function wrapIndevaBandedEmail(options: {
  title: string;
  innerRows: string;
  lang?: string;
}): string {
  const { title, innerRows, lang = 'en' } = options;
  return `<!DOCTYPE html>
<html lang="${escapeEmailHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${escapeEmailHtml(title)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .band-pad { padding-left: 24px !important; padding-right: 24px !important; }
      .stack-col { display: block !important; width: 100% !important; padding-right: 0 !important; padding-bottom: 22px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:${INDEVA_EMAIL_FONT};color:#111111;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#ffffff;width:100%;border-collapse:collapse;">
    <tr>
      <td align="center" valign="top" style="padding:0;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:680px;width:100%;border-collapse:collapse;background-color:#ffffff;">
          ${innerRows}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildIndevaHeader(options?: {
  tagline?: string;
  rightLabel?: string;
  rightSubLabel?: string;
  rightLinkHtml?: string;
  withDivider?: boolean;
}): string {
  const tagline = options?.tagline ?? 'Websites & Cloud Hosting';
  const hasRight = Boolean(options?.rightLabel || options?.rightLinkHtml);
  const withDivider = options?.withDivider ?? Boolean(options?.rightLabel);

  if (withDivider || hasRight) {
    return `
      <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse;${withDivider ? 'border-bottom:1px solid #EAECEF;margin-bottom:32px;' : 'margin-bottom:34px;'}">
        <tr>
          <td align="left" valign="middle" style="padding-bottom:${withDivider ? '20px' : '0'};">
            <span style="display:inline-block;width:10px;height:10px;background-color:${INDEVA_EMAIL_COLORS.accent};border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
            <span style="font-family:${INDEVA_EMAIL_FONT};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Indeva</span>
            <span style="font-family:${INDEVA_EMAIL_FONT};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">${escapeEmailHtml(tagline)}</span>
          </td>
          ${
            hasRight
              ? `<td align="right" valign="middle" style="padding-bottom:${withDivider ? '20px' : '0'};">
                  ${
                    options?.rightLinkHtml
                      ? options.rightLinkHtml
                      : `<div style="font-family:${INDEVA_EMAIL_FONT};font-size:11px;font-weight:700;color:${INDEVA_EMAIL_COLORS.accent};text-transform:uppercase;letter-spacing:1.2px;">${escapeEmailHtml(options?.rightLabel || '')}</div>
                         ${
                           options?.rightSubLabel
                             ? `<div style="font-family:${INDEVA_EMAIL_FONT};font-size:13px;font-weight:600;color:#5C626B;margin-top:3px;">${escapeEmailHtml(options.rightSubLabel)}</div>`
                             : ''
                         }`
                  }
                </td>`
              : ''
          }
        </tr>
      </table>`;
  }

  return `
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="left" valign="middle" style="padding-bottom:36px;">
          <span style="display:inline-block;width:10px;height:10px;background-color:${INDEVA_EMAIL_COLORS.accent};border-radius:2px;margin-right:10px;vertical-align:middle;"></span>
          <span style="font-family:${INDEVA_EMAIL_FONT};font-size:19px;font-weight:700;letter-spacing:-0.5px;color:#111111;vertical-align:middle;">Indeva</span>
          <span style="font-family:${INDEVA_EMAIL_FONT};font-size:10px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#676C74;margin-left:10px;vertical-align:middle;">${escapeEmailHtml(tagline)}</span>
        </td>
      </tr>
    </table>`;
}

export function buildIndevaAccentRule(marginTop = 14, marginBottom = 18): string {
  return `<div style="width:24px;height:2px;background-color:${INDEVA_EMAIL_COLORS.accent};margin-top:${marginTop}px;margin-bottom:${marginBottom}px;"></div>`;
}

export function buildIndevaButton(labelHtml: string, href: string): string {
  return `<a href="${escapeEmailHtml(href)}" target="_blank" style="display:inline-block;background-color:${INDEVA_EMAIL_COLORS.accent};color:#FFFFFF;font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;padding:13px 32px;border-radius:3px;text-decoration:none;letter-spacing:-0.2px;">${labelHtml}</a>`;
}

export function buildIndevaNumberedRows(
  items: Array<{ num?: string; titleHtml: string; bodyHtml: string }>,
  options?: { dark?: boolean }
): string {
  const dark = options?.dark !== false;
  const numColor = dark ? INDEVA_EMAIL_COLORS.accentOnMidnight : INDEVA_EMAIL_COLORS.accent;
  const titleColor = dark ? '#FFFFFF' : INDEVA_EMAIL_COLORS.inkDeep;
  const bodyColor = dark ? INDEVA_EMAIL_COLORS.midnightText : INDEVA_EMAIL_COLORS.mutedBody;
  const dividerColor = dark ? INDEVA_EMAIL_COLORS.midnightDivider : '#E2E8F0';

  const rowsHtml = items
    .map((item, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === items.length - 1;
      const numLabel = item.num || String(idx + 1).padStart(2, '0');
      const padTop = isFirst ? '0' : '26px';
      const padBottom = isLast ? '0' : '26px';
      const borderStyle = isLast ? '' : `border-bottom:1px solid ${dividerColor};`;

      return `
        <tr>
          <td valign="top" style="padding-top:${padTop};padding-bottom:${padBottom};${borderStyle}">
            <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
              <tr>
                <td valign="top" width="76" style="font-family:${INDEVA_EMAIL_FONT};font-size:38px;font-weight:400;line-height:42px;letter-spacing:-1px;color:${numColor};padding-right:16px;">
                  ${escapeEmailHtml(numLabel)}
                </td>
                <td valign="top">
                  <div style="font-family:${INDEVA_EMAIL_FONT};font-size:18px;font-weight:400;line-height:26px;letter-spacing:-0.3px;color:${titleColor};margin-bottom:6px;">
                    ${item.titleHtml}
                  </div>
                  <div style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;font-weight:400;line-height:22px;color:${bodyColor};">
                    ${item.bodyHtml}
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join('');

  return `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">${rowsHtml}</table>`;
}

export function buildIndevaThreeColHighlights(
  items: Array<{ titleHtml: string; bodyHtml: string }>
): string {
  const cols = items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      return `
        <td class="stack-col" valign="top" width="${(100 / items.length).toFixed(2)}%" style="${isLast ? '' : 'padding-right:20px;'}vertical-align:top;">
          <div style="width:24px;height:3px;background-color:${INDEVA_EMAIL_COLORS.accent};margin-bottom:14px;"></div>
          <div style="font-family:${INDEVA_EMAIL_FONT};font-size:15px;font-weight:600;line-height:22px;color:${INDEVA_EMAIL_COLORS.inkDeep};margin-bottom:8px;">${item.titleHtml}</div>
          <div style="font-family:${INDEVA_EMAIL_FONT};font-size:13.5px;font-weight:400;line-height:21px;color:${INDEVA_EMAIL_COLORS.mutedBody};">${item.bodyHtml}</div>
        </td>`;
    })
    .join('');

  return `
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
      <tr>${cols}</tr>
    </table>`;
}

export function buildIndevaKeyValueTable(
  rows: Array<{ label: string; valueHtml: string; highlight?: boolean }>
): string {
  const html = rows
    .map((row, idx) => {
      const isLast = idx === rows.length - 1;
      const border = isLast ? '' : 'border-bottom:1px solid #EAECEF;';
      return `
        <tr>
          <td style="padding:10px 14px 10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;color:#676C74;width:36%;vertical-align:top;${border}">
            ${escapeEmailHtml(row.label)}
          </td>
          <td style="padding:10px 0;font-family:${INDEVA_EMAIL_FONT};font-size:14px;color:${row.highlight ? INDEVA_EMAIL_COLORS.accent : '#111111'};font-weight:${row.highlight ? '700' : '600'};vertical-align:top;${border}">
            ${row.valueHtml}
          </td>
        </tr>`;
    })
    .join('');

  return `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">${html}</table>`;
}

export function buildIndevaFooter(options?: {
  baseUrl?: string;
  compact?: boolean;
  extraBottomHtml?: string;
}): string {
  const baseUrl = (options?.baseUrl || 'https://indevasa.com').replace(/\/+$/, '');
  const footerYear = new Date().getFullYear();

  if (options?.compact) {
    return `
      <tr>
        <td class="band-pad" style="padding:24px 44px 30px 44px;background-color:#F9F9F9;border-top:1px solid #BCC0C3;font-family:${INDEVA_EMAIL_FONT};font-size:12px;line-height:18px;color:#676C74;">
          &copy; ${footerYear} Indeva Websites &bull; Managed Web Infrastructure<br />
          12828 Willow Centre Dr Ste D, Houston, TX 77066
          ${options?.extraBottomHtml ? `<div style="margin-top:8px;">${options.extraBottomHtml}</div>` : ''}
        </td>
      </tr>`;
  }

  return `
    <tr>
      <td class="band-pad" style="padding:36px 44px 34px 44px;background-color:#F9F9F9;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td align="left" valign="top" style="padding-bottom:22px;">
              <span style="display:inline-block;width:8px;height:8px;background-color:${INDEVA_EMAIL_COLORS.accent};border-radius:2px;margin-right:8px;vertical-align:middle;"></span>
              <span style="font-family:${INDEVA_EMAIL_FONT};font-size:17px;font-weight:700;letter-spacing:-0.4px;color:#111111;vertical-align:middle;">Indeva</span>
            </td>
            <td align="right" valign="top" style="padding-bottom:22px;">
              <a href="${baseUrl}" style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;color:#676C74;text-decoration:none;margin-right:18px;">Website</a>
              <a href="${baseUrl}/portal" style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;color:#676C74;text-decoration:none;margin-right:18px;">Client Portal</a>
              <a href="${baseUrl}/blog" style="font-family:${INDEVA_EMAIL_FONT};font-size:14px;color:#676C74;text-decoration:none;">Blog</a>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="border-top:1px solid #BCC0C3;padding-top:20px;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="top" style="font-family:${INDEVA_EMAIL_FONT};font-size:12px;line-height:18px;color:#676C74;">
                    &copy; ${footerYear} Indeva Websites &bull; Managed Web Infrastructure<br />
                    12828 Willow Centre Dr Ste D, Houston, TX 77066
                  </td>
                  <td align="right" valign="bottom" style="font-family:${INDEVA_EMAIL_FONT};font-size:12px;line-height:18px;color:#676C74;">
                    <a href="mailto:web@indevasa.com" style="color:#676C74;text-decoration:none;">web@indevasa.com</a><br />
                    (209) 286-6546
                  </td>
                </tr>
                ${
                  options?.extraBottomHtml
                    ? `<tr><td colspan="2" style="padding-top:14px;font-family:${INDEVA_EMAIL_FONT};font-size:11.5px;line-height:18px;color:#676C74;">${options.extraBottomHtml}</td></tr>`
                    : ''
                }
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>`;
}
