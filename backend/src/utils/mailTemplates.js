import { sendEmail } from '../config/mailer.js';

const DEFAULT_SUPPORT_EMAIL = 'subratagarai050@gmail.com';
const DEFAULT_SUPPORT_PHONE = '+918918808600';
const DEFAULT_SUPPORT_PHONE_DISPLAY = '+91 89188 08600';
const DEFAULT_OFFICE_ADDRESS = 'Chandrakona Road, Paschim Medinipur, West Bengal 721253, India';
const DEFAULT_SITE_URL = 'https://homexa.subratadev.workers.dev';
const DEFAULT_SITE_LINK_LABEL = 'Contact Homexa Support & Hospitality Desk';

const LEGACY_DEAD_HOST_RE = /(^|\.)homexa-bqs\.pages\.dev$/i;
const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1)$/i;

const isValidEmail = (value) =>
  typeof value === 'string' && /^\S+@\S+\.\S+$/.test(value.trim());

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeHeaderToken = (value = '') =>
  String(value).replace(/[\r\n]+/g, ' ').trim();

const normalizeLiveOrigin = (rawOrigin = '') => {
  const cleaned = String(rawOrigin || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleaned)) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(cleaned);
    if (LOCAL_HOST_RE.test(parsed.hostname) || LEGACY_DEAD_HOST_RE.test(parsed.hostname)) {
      return DEFAULT_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
};

const getSiteBaseUrl = () => normalizeLiveOrigin(process.env.FRONTEND_URL);

const getAssetBaseUrl = () => normalizeLiveOrigin(process.env.FRONTEND_URL);

const getSiteDisplayHost = (siteUrl = DEFAULT_SITE_URL) => {
  try {
    return new URL(siteUrl).host;
  } catch {
    return 'homexa.subratadev.workers.dev';
  }
};

const toSafeEmailUrl = (rawUrl, fallbackUrl = DEFAULT_SITE_URL) => {
  const value = String(rawUrl || '').trim();
  if (!value) return fallbackUrl;
  if (value.startsWith('/')) return `${getAssetBaseUrl()}${value}`;
  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      if (LEGACY_DEAD_HOST_RE.test(parsed.hostname) || LOCAL_HOST_RE.test(parsed.hostname)) {
        return `${DEFAULT_SITE_URL}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return parsed.toString();
    } catch {
      return fallbackUrl;
    }
  }
  return fallbackUrl;
};

const buildMailtoUrl = (email = '', subject = '') => {
  const cleanEmail = sanitizeHeaderToken(email);
  if (!isValidEmail(cleanEmail)) return '';
  const cleanSubject = sanitizeHeaderToken(subject);
  const query = cleanSubject ? `?subject=${encodeURIComponent(cleanSubject)}` : '';
  return `mailto:${cleanEmail}${query}`;
};

const buildTelUrl = (phone = '') => {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (digits.replace(/\D/g, '').length < 6) return '';
  return `tel:${digits}`;
};

const getHeroImageForProperty = (property) => {
  const fallback = `${getAssetBaseUrl()}/assets/og-cover.jpg`;
  const first = property?.images?.[0];
  const candidate = typeof first === 'string' ? first : first?.url || '';
  return toSafeEmailUrl(candidate, fallback);
};

const formatDateIN = (value, long = true) => {
  if (!value) return 'TBD';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-IN', long
    ? { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }
    : { year: 'numeric', month: 'short', day: 'numeric' });
};

const formatTimestampIST = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return `${date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })} IST`;
  } catch {
    return date.toUTCString();
  }
};

const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const getFirstName = (name = '', fallback = 'Visitor') => {
  const cleaned = String(name || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return fallback;
  return cleaned.split(' ')[0].slice(0, 24);
};

const renderRowValue = (row) => {
  const text = escapeHtml(row.value);
  if (row.href) {
    return `<a href="${escapeHtml(row.href)}" style="color: ${row.linkColor ? escapeHtml(row.linkColor) : '#d9264a'}; text-decoration: none; font-weight: 600;">${text}</a>`;
  }
  return text;
};

const buildDetailRows = (rows = []) =>
  rows
    .filter((row) => row && row.value !== undefined && row.value !== null && String(row.value).trim() !== '')
    .map(
      (row, idx, list) => `
      <tr>
        <td style="padding: 12px 16px; font-size: 12px; line-height: 1.4; letter-spacing: 0.02em; color: #756b5e; font-weight: 500; ${idx < list.length - 1 ? 'border-bottom: 1px solid #ece5d9;' : ''} width: 34%; vertical-align: top;">${escapeHtml(row.label)}</td>
        <td style="padding: 12px 16px; font-size: 13.5px; line-height: 1.45; color: #1f1b16; font-weight: ${row.strong ? '700' : '600'}; text-align: right; ${idx < list.length - 1 ? 'border-bottom: 1px solid #ece5d9;' : ''} vertical-align: top; word-break: break-word;">${renderRowValue(row)}</td>
      </tr>`
    )
    .join('');

const renderHomexaEmail = ({
  previewText = '',
  badge = 'HOMEXA',
  badgeBg = '#fff1f3',
  badgeColor = '#d9264a',
  eyebrow = '',
  title = '',
  greeting = '',
  intro = '',
  timestamp = '',
  heroImage = '',
  heroAlt = 'Homexa coastal infinity pool villa at sunset',
  heroCaption = 'Homexa Curated Stays',
  heroLinkLabel = '',
  heroLinkUrl = '',
  ticketId = '',
  ticketStatus = '',
  ticketStatusColor = '#d9264a',
  detailsTitle = '',
  rows = [],
  messageLabel = 'MESSAGE',
  messageBlock = '',
  ctaLabel = '',
  ctaUrl = '',
  ctaBg = '#FF385C',
  secondaryCtaLabel = '',
  secondaryCtaUrl = '',
  showWebsiteCard = false,
  outro = ''
}) => {
  const assetBase = getAssetBaseUrl();
  const logoUrl = `${assetBase}/assets/logo.png`;
  const siteUrl = getSiteBaseUrl();
  const siteHost = getSiteDisplayHost(siteUrl);
  const safeHero = heroImage ? toSafeEmailUrl(heroImage, `${assetBase}/assets/og-cover.jpg`) : '';
  const safeHeroLinkUrl = toSafeEmailUrl(heroLinkUrl || siteUrl, siteUrl);
  const safeCtaUrl = ctaUrl
    ? (/^mailto:/i.test(ctaUrl) || /^tel:/i.test(ctaUrl) ? ctaUrl : toSafeEmailUrl(ctaUrl, siteUrl))
    : '';
  const safeSecondaryUrl = secondaryCtaUrl
    ? (/^mailto:/i.test(secondaryCtaUrl) || /^tel:/i.test(secondaryCtaUrl) ? secondaryCtaUrl : toSafeEmailUrl(secondaryCtaUrl, siteUrl))
    : '';
  const rowsHtml = buildDetailRows(rows);
  const preheaderSpacer = '&zwnj;&nbsp;'.repeat(28);

  const ticketBannerHtml = ticketId
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 20px; background-color: #faf7f2; border: 1px solid #e6ddd0; border-radius: 12px;">
        <tr>
          <td style="padding: 13px 16px; vertical-align: middle;">
            <div style="font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7b7266; margin-bottom: 3px;">Reference ID</div>
            <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 13px; font-weight: 700; color: #1f1b16; word-break: break-all;">${escapeHtml(ticketId)}</div>
          </td>
          ${ticketStatus ? `
          <td align="right" style="padding: 13px 16px; vertical-align: middle; white-space: nowrap;">
            <span style="display: inline-block; padding: 5px 10px; border-radius: 999px; background-color: #ffffff; border: 1px solid #e6ddd0; font-size: 11px; font-weight: 700; color: ${escapeHtml(ticketStatusColor)};">&#9679;&nbsp;${escapeHtml(ticketStatus)}</span>
          </td>` : ''}
        </tr>
      </table>`
    : '';

  const safeMessageHtml = messageBlock
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 22px; background-color: #faf7f2; border: 1px solid #ece5d9; border-left: 4px solid ${escapeHtml(ctaBg)}; border-radius: 10px;">
        <tr>
          <td style="padding: 14px 18px 16px;">
            <div style="font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7b7266; margin-bottom: 8px;">${escapeHtml(messageLabel)}</div>
            <div style="font-size: 14.5px; line-height: 1.7; color: #1f1b16; word-break: break-word;">${escapeHtml(messageBlock).replace(/\r?\n/g, '<br />')}</div>
          </td>
        </tr>
      </table>`
    : '';

  const buttonsHtml = (ctaLabel && safeCtaUrl)
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin: 4px 0 20px;">
        <tr>
          <td class="btn-cell" style="border-radius: 10px; background-color: ${escapeHtml(ctaBg)};">
            <a href="${escapeHtml(safeCtaUrl)}" style="display: inline-block; padding: 13px 22px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 10px; line-height: 1.2;">${escapeHtml(ctaLabel)}</a>
          </td>
          ${secondaryCtaLabel && safeSecondaryUrl ? `
          <td width="10" style="font-size: 0; line-height: 0;">&nbsp;</td>
          <td class="btn-cell" style="border-radius: 10px; background-color: #ffffff; border: 1px solid #d9cfc0;">
            <a href="${escapeHtml(safeSecondaryUrl)}" style="display: inline-block; padding: 12px 18px; font-size: 13.5px; font-weight: 600; color: #1f1b16; text-decoration: none; border-radius: 10px; line-height: 1.2;">${escapeHtml(secondaryCtaLabel)}</a>
          </td>` : ''}
        </tr>
      </table>`
    : '';

  const websiteCardHtml = showWebsiteCard
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin: 6px 0 18px; background-color: #fff6f7; border: 1px solid #ffd5dc; border-radius: 12px;">
        <tr>
          <td style="padding: 14px 16px;">
            <div style="font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #c81e42; margin-bottom: 4px;">Official Website &amp; Support Portal</div>
            <a href="${escapeHtml(siteUrl)}" style="font-size: 14px; font-weight: 700; color: #1f1b16; text-decoration: underline;">${escapeHtml(DEFAULT_SITE_LINK_LABEL)} &rarr;</a>
            <div style="font-size: 12px; color: #6b6257; margin-top: 3px;">${escapeHtml(siteUrl)}</div>
          </td>
        </tr>
      </table>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${escapeHtml(title)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; border-radius: 12px !important; }
      .email-pad { padding: 22px 18px !important; }
      .header-pad { padding: 16px 18px !important; }
      .hero-caption-right { display: none !important; }
      .btn-cell { display: block !important; width: 100% !important; margin-bottom: 8px !important; text-align: center !important; }
      .btn-cell a { display: block !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f3ede2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f1b16; -webkit-font-smoothing: antialiased;">
  ${previewText ? `<div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all; font-size: 1px; line-height: 1px; color: #f3ede2;">${escapeHtml(previewText)}${preheaderSpacer}</div>` : ''}
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f3ede2; padding: 28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" class="email-container" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #e4dbcc; box-shadow: 0 10px 30px rgba(20, 19, 17, 0.06);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 4px; background-color: #FF385C; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>
          <!-- Brand Header -->
          <tr>
            <td class="header-pad" style="padding: 18px 28px; background-color: #141311;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <a href="${escapeHtml(siteUrl)}" style="text-decoration: none;">
                      <table role="presentation" cellpadding="0" cellspacing="0">
                        <tr>
                          <td style="vertical-align: middle; padding-right: 11px;">
                            <img src="${escapeHtml(logoUrl)}" alt="Homexa" width="34" height="34" style="width: 34px; height: 34px; border-radius: 9px; display: block; border: 0; background-color: #FF385C;" />
                          </td>
                          <td style="vertical-align: middle;">
                            <div style="color: #f7f3ec; font-size: 18px; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em;">Homexa</div>
                            <div style="color: #a9a194; font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; margin-top: 2px;">Curated Stays Across India</div>
                          </td>
                        </tr>
                      </table>
                    </a>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; padding: 6px 11px; border-radius: 999px; background-color: ${escapeHtml(badgeBg)}; color: ${escapeHtml(badgeColor)}; font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; white-space: nowrap;">${escapeHtml(badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${safeHero ? `
          <!-- Website / Property Hero Image -->
          <tr>
            <td style="padding: 0; line-height: 0; background-color: #1c1a18;">
              <a href="${escapeHtml(safeHeroLinkUrl)}" style="text-decoration: none; display: block;">
                <img src="${escapeHtml(safeHero)}" alt="${escapeHtml(heroAlt)}" width="600" style="width: 100%; max-width: 600px; height: auto; display: block; border: 0;" />
              </a>
            </td>
          </tr>
          <!-- Hero Caption Strip -->
          <tr>
            <td style="padding: 11px 28px; background-color: #1d1b18; border-bottom: 1px solid #2d2924;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="font-size: 12px; font-weight: 600; color: #f2ece2; vertical-align: middle;">${escapeHtml(heroCaption)}</td>
                  <td class="hero-caption-right" align="right" style="font-size: 12px; vertical-align: middle; white-space: nowrap;">
                    <a href="${escapeHtml(safeHeroLinkUrl)}" style="color: #ff6b85; text-decoration: none; font-weight: 600;">${escapeHtml(heroLinkLabel || siteHost)} &rarr;</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>` : ''}
          <!-- Content Body -->
          <tr>
            <td class="email-pad" style="padding: 30px 28px 26px;">
              ${eyebrow || timestamp ? `
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 8px;">
                <tr>
                  <td style="font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #d9264a;">${escapeHtml(eyebrow)}</td>
                  ${timestamp ? `<td align="right" style="font-size: 11.5px; color: #7b7266; white-space: nowrap;">${escapeHtml(timestamp)}</td>` : ''}
                </tr>
              </table>` : ''}
              <h1 style="margin: 0 0 10px; font-size: 24px; line-height: 1.25; font-weight: 700; letter-spacing: -0.02em; color: #1f1b16;">${escapeHtml(title)}</h1>
              ${greeting ? `<p style="margin: 0 0 8px; font-size: 14.5px; line-height: 1.55; color: #1f1b16; font-weight: 600;">${escapeHtml(greeting)}</p>` : ''}
              ${intro ? `<p style="margin: 0 0 22px; font-size: 14.5px; line-height: 1.65; color: #5a5247;">${escapeHtml(intro)}</p>` : ''}
              ${ticketBannerHtml}
              ${rowsHtml ? `
              ${detailsTitle ? `<div style="font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7b7266; margin: 0 0 8px 2px;">${escapeHtml(detailsTitle)}</div>` : ''}
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #faf7f2; border: 1px solid #e6ddd0; border-radius: 12px; margin-bottom: 20px; border-collapse: separate; border-spacing: 0;">
                ${rowsHtml}
              </table>` : ''}
              ${safeMessageHtml}
              ${buttonsHtml}
              ${websiteCardHtml}
              ${outro ? `<p style="margin: 8px 0 0; font-size: 13px; line-height: 1.65; color: #6b6257;">${escapeHtml(outro)}</p>` : ''}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 28px 22px; background-color: #faf7f2; border-top: 1px solid #e6ddd0;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="font-size: 12.5px; line-height: 1.7; color: #6e6559;">
                    <strong style="color: #1f1b16; font-size: 13px;">Homexa</strong> &middot; Curated Stays Across India<br />
                    <a href="${escapeHtml(siteUrl)}" style="color: #d9264a; font-weight: 600; text-decoration: none;">${escapeHtml(DEFAULT_SITE_LINK_LABEL)}</a><br />
                    <a href="mailto:${escapeHtml(DEFAULT_SUPPORT_EMAIL)}" style="color: #5e554a; text-decoration: none;">${escapeHtml(DEFAULT_SUPPORT_EMAIL)}</a>
                    &nbsp;&middot;&nbsp;
                    <a href="tel:${escapeHtml(DEFAULT_SUPPORT_PHONE)}" style="color: #5e554a; text-decoration: none;">${escapeHtml(DEFAULT_SUPPORT_PHONE_DISPLAY)}</a><br />
                    <span style="font-size: 11.5px; color: #8b8276;">${escapeHtml(DEFAULT_OFFICE_ADDRESS)}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top: 12px; margin-top: 12px; border-top: 1px solid #ebe4d8; font-size: 11.5px; color: #8b8276;">
                    <a href="${escapeHtml(siteUrl)}" style="color: #5e554a; text-decoration: none;">Home</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${escapeHtml(`${siteUrl}/properties`)}" style="color: #5e554a; text-decoration: none;">Explore Stays</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${escapeHtml(`${siteUrl}/about`)}" style="color: #5e554a; text-decoration: none;">About</a>
                    &nbsp;&middot;&nbsp;
                    <a href="${escapeHtml(`${siteUrl}/contact`)}" style="color: #5e554a; text-decoration: none;">Contact</a>
                    &nbsp;&middot;&nbsp;
                    &copy; 2026 Homexa
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export const getSupportRecipientEmail = () => {
  if (isValidEmail(process.env.CONTACT_EMAIL)) return process.env.CONTACT_EMAIL.trim();
  return DEFAULT_SUPPORT_EMAIL;
};

export const sendWelcomeEmail = async (user) => {
  const siteUrl = getSiteBaseUrl();
  const heroImage = `${getAssetBaseUrl()}/assets/og-cover.jpg`;
  const html = renderHomexaEmail({
    previewText: `Welcome to Homexa, ${user.name}! Explore verified villas, cabins, and heritage homes across India.`,
    badge: 'WELCOME',
    badgeBg: '#fff1f3',
    badgeColor: '#d9264a',
    eyebrow: 'Membership Active',
    title: 'Welcome to Homexa',
    greeting: `Hi ${user.name || 'Traveler'},`,
    intro: 'Your account is ready. Discover verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.',
    heroImage,
    heroAlt: 'Coastal infinity pool villa in Goa at sunset',
    heroCaption: 'Handpicked Homes Across India',
    heroLinkUrl: siteUrl,
    detailsTitle: 'Account Details',
    rows: [
      { label: 'Member', value: user.name || 'Homexa Guest' },
      { label: 'Email', value: user.email || '', href: buildMailtoUrl(user.email) }
    ],
    ctaLabel: 'Explore verified stays',
    ctaUrl: `${siteUrl}/properties`,
    secondaryCtaLabel: 'Visit Homexa',
    secondaryCtaUrl: siteUrl,
    outro: 'Questions about a booking or hosting your property? Just reply to this email or visit our hospitality desk.'
  });

  const text = [
    `Welcome to Homexa, ${user.name || 'Traveler'}!`,
    '',
    'Your account is ready. Browse verified stays across India with transparent INR pricing:',
    `${siteUrl}/properties`,
    '',
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`,
    'The Homexa Team'
  ].join('\n');

  return sendEmail({
    to: user.email,
    subject: `Welcome to Homexa, ${user.name || 'Traveler'}!`,
    html,
    text
  });
};

export const sendBookingConfirmation = async (booking, guest, property) => {
  const siteUrl = getSiteBaseUrl();
  const checkIn = formatDateIN(booking.checkIn, true);
  const checkOut = formatDateIN(booking.checkOut, true);
  const location = [property?.location?.city, property?.location?.state].filter(Boolean).join(', ') || 'India';
  const totalAmount = formatINR(booking?.pricing?.totalAmount);
  const heroImage = getHeroImageForProperty(property);
  const bookingUrl = `${siteUrl}/bookings/${booking._id}`;

  const html = renderHomexaEmail({
    previewText: `Booking confirmed at ${property?.title || 'Homexa Stay'} (${checkIn} - ${checkOut})`,
    badge: 'CONFIRMED',
    badgeBg: '#ecfdf5',
    badgeColor: '#047857',
    eyebrow: 'Reservation Confirmed',
    title: 'Your stay is confirmed',
    greeting: `Hi ${guest?.name || 'Guest'},`,
    intro: `Great news! Payment is verified and your reservation at ${property?.title || 'your selected property'} is confirmed.`,
    heroImage,
    heroAlt: property?.title || 'Booked Homexa stay',
    heroCaption: property?.title || 'Confirmed Homexa Stay',
    heroLinkLabel: 'View booking',
    heroLinkUrl: bookingUrl,
    ticketId: String(booking._id || ''),
    ticketStatus: 'Confirmed',
    ticketStatusColor: '#047857',
    detailsTitle: 'Stay Summary',
    rows: [
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Location', value: location },
      { label: 'Check-in', value: checkIn },
      { label: 'Check-out', value: checkOut },
      { label: 'Guests', value: `${booking.totalGuests || 1} guest${Number(booking.totalGuests) === 1 ? '' : 's'}` },
      { label: 'Nights', value: String(booking?.pricing?.nights || '') },
      { label: 'Total Paid', value: totalAmount, strong: true }
    ],
    messageLabel: 'SPECIAL REQUESTS',
    messageBlock: booking.specialRequests ? String(booking.specialRequests) : '',
    ctaLabel: 'View booking details',
    ctaUrl: bookingUrl,
    ctaBg: '#FF385C',
    secondaryCtaLabel: 'Visit Homexa',
    secondaryCtaUrl: siteUrl,
    outro: 'We wish you a wonderful stay. Please review house rules and check-in timing inside your booking page.'
  });

  const text = [
    `Booking Confirmed: ${property?.title || 'Homexa Stay'}`,
    `Booking ID: ${booking._id}`,
    `Location: ${location}`,
    `Check-in: ${checkIn}`,
    `Check-out: ${checkOut}`,
    `Guests: ${booking.totalGuests || 1}`,
    `Total Paid: ${totalAmount}`,
    `View booking: ${bookingUrl}`,
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`
  ].join('\n');

  return sendEmail({
    to: guest.email,
    subject: `Booking Confirmed: ${property?.title || 'Homexa Stay'} (${formatDateIN(booking.checkIn, false)})`,
    html,
    text
  });
};

export const sendHostBookingNotification = async (booking, host, property, guest, options = {}) => {
  const siteUrl = getSiteBaseUrl();
  const checkIn = formatDateIN(booking.checkIn, true);
  const checkOut = formatDateIN(booking.checkOut, true);
  const earnings = formatINR(booking?.pricing?.subtotal ?? booking?.pricing?.totalAmount);
  const totalPaid = formatINR(booking?.pricing?.totalAmount);
  const heroImage = getHeroImageForProperty(property);
  const recipient = options.overrideTo || host?.email;
  const isAdminAlert = Boolean(options.isAdminAlert);
  const targetUrl = isAdminAlert ? `${siteUrl}/bookings/${booking._id}` : `${siteUrl}/host`;

  const html = renderHomexaEmail({
    previewText: `New confirmed booking for ${property?.title || 'your property'} by ${guest?.name || 'a guest'}`,
    badge: isAdminAlert ? 'ADMIN ALERT' : 'NEW BOOKING',
    badgeBg: '#eff6ff',
    badgeColor: '#1d4ed8',
    eyebrow: isAdminAlert ? 'Admin Notification' : 'Host Notification',
    title: isAdminAlert ? 'New booking received on Homexa' : 'You have a new confirmed booking',
    greeting: isAdminAlert ? 'Hi Homexa Team,' : `Hi ${host?.name || 'Host'},`,
    intro: `${guest?.name || 'A guest'} just completed payment for ${property?.title || 'a property'}.`,
    heroImage,
    heroAlt: property?.title || 'Booked Homexa stay',
    heroCaption: property?.title || 'Homexa Stay',
    heroLinkLabel: isAdminAlert ? 'View booking' : 'Host dashboard',
    heroLinkUrl: targetUrl,
    ticketId: String(booking._id || ''),
    ticketStatus: 'Paid',
    ticketStatusColor: '#047857',
    detailsTitle: 'Booking Details',
    rows: [
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Guest', value: guest?.name || 'Guest' },
      { label: 'Guest Email', value: guest?.email || '', href: buildMailtoUrl(guest?.email) },
      { label: 'Check-in', value: checkIn },
      { label: 'Check-out', value: checkOut },
      { label: 'Nights', value: String(booking?.pricing?.nights || '') },
      { label: 'Guests', value: `${booking.totalGuests || 1}` },
      { label: isAdminAlert ? 'Total Paid' : 'Host Earnings', value: isAdminAlert ? totalPaid : earnings, strong: true }
    ],
    messageLabel: 'GUEST NOTE',
    messageBlock: booking.specialRequests ? String(booking.specialRequests) : '',
    ctaLabel: isAdminAlert ? 'Open booking details' : 'Open host dashboard',
    ctaUrl: targetUrl,
    ctaBg: '#1f1b16',
    secondaryCtaLabel: 'Visit Homexa',
    secondaryCtaUrl: siteUrl,
    outro: 'Please ensure check-in instructions are up to date before the guest arrives.'
  });

  const text = [
    `${isAdminAlert ? 'Admin Alert - ' : ''}New Confirmed Booking: ${property?.title || 'Homexa Stay'}`,
    `Booking ID: ${booking._id}`,
    `Guest: ${guest?.name || 'Guest'} (${guest?.email || ''})`,
    `Check-in: ${checkIn}`,
    `Check-out: ${checkOut}`,
    `Total Paid: ${totalPaid}`,
    `Manage: ${targetUrl}`,
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`
  ].join('\n');

  return sendEmail({
    to: recipient,
    replyTo: isValidEmail(guest?.email) ? guest.email : undefined,
    subject: `${isAdminAlert ? '[Homexa Booking] ' : 'New Booking: '}${property?.title || 'Stay'} - ${guest?.name || 'Guest'}`,
    html,
    text
  });
};

export const sendBookingCancellationEmail = async (booking, recipientUser, property, refundAmount = 0) => {
  if (!recipientUser?.email) return { mocked: true, skipped: true };
  const siteUrl = getSiteBaseUrl();
  const checkIn = formatDateIN(booking.checkIn, true);
  const checkOut = formatDateIN(booking.checkOut, true);
  const heroImage = getHeroImageForProperty(property);

  const html = renderHomexaEmail({
    previewText: `Booking cancelled for ${property?.title || 'Homexa Stay'}`,
    badge: 'CANCELLED',
    badgeBg: '#fef2f2',
    badgeColor: '#b91c1c',
    eyebrow: 'Reservation Update',
    title: 'Booking cancelled',
    greeting: `Hi ${recipientUser.name || 'Traveler'},`,
    intro: `The reservation for ${property?.title || 'your stay'} has been cancelled.`,
    heroImage,
    heroAlt: property?.title || 'Cancelled Homexa stay',
    heroCaption: property?.title || 'Homexa Stay',
    heroLinkUrl: siteUrl,
    ticketId: String(booking._id || ''),
    ticketStatus: 'Cancelled',
    ticketStatusColor: '#b91c1c',
    detailsTitle: 'Cancellation Summary',
    rows: [
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Original Dates', value: `${checkIn} - ${checkOut}` },
      { label: 'Reason', value: booking?.cancellation?.reason || 'Cancelled by request' },
      { label: 'Refund Amount', value: formatINR(refundAmount), strong: true }
    ],
    ctaLabel: 'Browse other stays',
    ctaUrl: `${siteUrl}/properties`,
    ctaBg: '#1f1b16',
    secondaryCtaLabel: 'Contact support',
    secondaryCtaUrl: `${siteUrl}/contact`,
    outro: refundAmount > 0
      ? 'Eligible refunds are processed back to your original payment method according to Razorpay timelines.'
      : 'If you have any questions regarding this cancellation, reply directly to this email.'
  });

  const text = [
    `Booking Cancelled: ${property?.title || 'Homexa Stay'}`,
    `Booking ID: ${booking._id}`,
    `Dates: ${checkIn} - ${checkOut}`,
    `Reason: ${booking?.cancellation?.reason || 'Cancelled by request'}`,
    `Refund Amount: ${formatINR(refundAmount)}`,
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`
  ].join('\n');

  return sendEmail({
    to: recipientUser.email,
    subject: `Booking Cancelled: ${property?.title || 'Homexa Stay'}`,
    html,
    text
  });
};

export const sendContactNotificationEmail = async (entry) => {
  const recipient = getSupportRecipientEmail();
  const siteUrl = getSiteBaseUrl();
  const heroImage = `${getAssetBaseUrl()}/assets/og-cover.jpg`;
  const visitorFirstName = getFirstName(entry?.name, 'Visitor');
  const replyMailto = buildMailtoUrl(entry?.email, `Re: ${entry?.subject || 'Homexa Inquiry'}`);
  const telHref = buildTelUrl(entry?.phone);
  const receivedAt = formatTimestampIST(entry?.createdAt || new Date());

  const html = renderHomexaEmail({
    previewText: `New inquiry from ${entry.name}: ${entry.subject} — Reply directly to respond.`,
    badge: 'CONTACT INQUIRY',
    badgeBg: '#fff1f3',
    badgeColor: '#d9264a',
    eyebrow: 'Hospitality Desk Alert',
    timestamp: receivedAt,
    title: 'New Contact Inquiry',
    intro: 'A visitor just submitted a message through the Homexa contact form. Review their details below and reply directly from Gmail.',
    heroImage,
    heroAlt: 'Homexa coastal infinity pool villa at sunset',
    heroCaption: DEFAULT_SITE_LINK_LABEL,
    heroLinkLabel: getSiteDisplayHost(siteUrl),
    heroLinkUrl: siteUrl,
    ticketId: String(entry._id || ''),
    ticketStatus: 'Action Needed',
    ticketStatusColor: '#d9264a',
    detailsTitle: 'Sender Details',
    rows: [
      { label: 'Name', value: entry.name || '' },
      { label: 'Email', value: entry.email || '', href: replyMailto || undefined },
      { label: 'Phone', value: entry.phone || 'Not provided', href: telHref || undefined, linkColor: '#1f1b16' },
      { label: 'Subject', value: entry.subject || '', strong: true }
    ],
    messageLabel: 'VISITOR MESSAGE',
    messageBlock: entry.message || '',
    ctaLabel: `Reply to ${visitorFirstName}`,
    ctaUrl: replyMailto || siteUrl,
    ctaBg: '#FF385C',
    secondaryCtaLabel: 'Open Contact Page',
    secondaryCtaUrl: `${siteUrl}/contact`,
    showWebsiteCard: true,
    outro: `Tip: You can also click Reply in Gmail to respond directly to ${entry.email}.`
  });

  const text = [
    'New Contact Inquiry - Homexa',
    `Reference ID: ${entry._id || ''}`,
    `Received: ${receivedAt}`,
    `Name: ${entry.name || ''}`,
    `Email: ${entry.email || ''}`,
    `Phone: ${entry.phone || 'Not provided'}`,
    `Subject: ${entry.subject || ''}`,
    '',
    'Message:',
    entry.message || '',
    '',
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`,
    `Contact Page: ${siteUrl}/contact`
  ].join('\n');

  return sendEmail({
    to: recipient,
    replyTo: entry.email,
    subject: `[Homexa Contact] ${entry.subject} (Ref: ${entry._id})`,
    html,
    text
  });
};

export const sendContactAutoReplyEmail = async (entry) => {
  const siteUrl = getSiteBaseUrl();
  const heroImage = `${getAssetBaseUrl()}/assets/og-cover.jpg`;
  const receivedAt = formatTimestampIST(entry?.createdAt || new Date());

  const html = renderHomexaEmail({
    previewText: `Thanks for contacting Homexa — we received your inquiry (Ref: ${entry._id}).`,
    badge: 'MESSAGE RECEIVED',
    badgeBg: '#ecfdf5',
    badgeColor: '#047857',
    eyebrow: 'Inquiry Confirmation',
    timestamp: receivedAt,
    title: 'We received your message',
    greeting: `Hi ${entry.name || 'Traveler'},`,
    intro: 'Thank you for reaching out to Homexa. Our hospitality desk has logged your message and will get back to you within one business day.',
    heroImage,
    heroAlt: 'Homexa coastal infinity pool villa at sunset',
    heroCaption: DEFAULT_SITE_LINK_LABEL,
    heroLinkLabel: getSiteDisplayHost(siteUrl),
    heroLinkUrl: siteUrl,
    ticketId: String(entry._id || ''),
    ticketStatus: 'Logged',
    ticketStatusColor: '#047857',
    detailsTitle: 'Your Inquiry Summary',
    rows: [
      { label: 'Name', value: entry.name || '' },
      { label: 'Subject', value: String(entry.subject || ''), strong: true },
      { label: 'Expected Reply', value: 'Within 24 hours' }
    ],
    messageLabel: 'COPY OF YOUR MESSAGE',
    messageBlock: entry.message || '',
    ctaLabel: 'Explore verified stays',
    ctaUrl: `${siteUrl}/properties`,
    ctaBg: '#FF385C',
    secondaryCtaLabel: 'Visit Homexa',
    secondaryCtaUrl: siteUrl,
    showWebsiteCard: true,
    outro: 'If you have urgent details to share, simply reply to this email quoting your Reference ID.'
  });

  const text = [
    `Hi ${entry.name || 'Traveler'},`,
    '',
    'Thank you for reaching out to Homexa. We received your inquiry and will reply within one business day.',
    `Reference ID: ${entry._id || ''}`,
    `Subject: ${entry.subject || ''}`,
    '',
    'Your message:',
    entry.message || '',
    '',
    `Explore stays: ${siteUrl}/properties`,
    `${DEFAULT_SITE_LINK_LABEL}: ${siteUrl}`
  ].join('\n');

  return sendEmail({
    to: entry.email,
    subject: `We received your inquiry (Ref: ${entry._id}) | Homexa`,
    html,
    text
  });
};

export default {
  sendWelcomeEmail,
  sendBookingConfirmation,
  sendHostBookingNotification,
  sendBookingCancellationEmail,
  sendContactNotificationEmail,
  sendContactAutoReplyEmail,
  getSupportRecipientEmail
};
