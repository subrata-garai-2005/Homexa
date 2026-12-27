import { sendEmail } from '../config/mailer.js';

const DEFAULT_SUPPORT_EMAIL = 'subratagarai050@gmail.com';
const DEFAULT_SITE_URL = 'https://homexa-bqs.pages.dev';

const isValidEmail = (value) =>
  typeof value === 'string' && /^\S+@\S+\.\S+$/.test(value.trim());

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getSiteBaseUrl = () => {
  const configured = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(configured)) return configured;
  return DEFAULT_SITE_URL;
};

const getAssetBaseUrl = () => {
  const site = getSiteBaseUrl();
  // Email clients cannot load localhost images; fall back to the public site origin for static assets
  if (/localhost|127\.0\.0\.1/i.test(site)) return DEFAULT_SITE_URL;
  return site;
};

const toSafeEmailUrl = (rawUrl, fallbackUrl = DEFAULT_SITE_URL) => {
  const value = String(rawUrl || '').trim();
  if (!value) return fallbackUrl;
  if (value.startsWith('/')) return `${getAssetBaseUrl()}${value}`;
  if (/^https?:\/\//i.test(value)) return value;
  return fallbackUrl;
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

const formatINR = (amount) => {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const buildDetailRows = (rows = []) =>
  rows
    .filter((row) => row && row.value !== undefined && row.value !== null && String(row.value).trim() !== '')
    .map(
      (row, idx, list) => `
      <tr>
        <td style="padding: 10px 0; font-size: 13px; color: #6b6257; ${idx < list.length - 1 ? 'border-bottom: 1px solid #ede7dd;' : ''} width: 38%; vertical-align: top;">${escapeHtml(row.label)}</td>
        <td style="padding: 10px 0; font-size: 13px; color: #1f1b16; font-weight: ${row.strong ? '700' : '600'}; text-align: right; ${idx < list.length - 1 ? 'border-bottom: 1px solid #ede7dd;' : ''} vertical-align: top;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join('');

const renderHomexaEmail = ({
  previewText = '',
  badge = 'HOMEXA',
  badgeBg = '#fff1f3',
  badgeColor = '#d9264a',
  title = '',
  greeting = '',
  intro = '',
  heroImage = '',
  heroAlt = 'Homexa curated stay',
  rows = [],
  messageBlock = '',
  ctaLabel = '',
  ctaUrl = '',
  ctaBg = '#FF385C',
  outro = ''
}) => {
  const assetBase = getAssetBaseUrl();
  const logoUrl = `${assetBase}/assets/logo.png`;
  const siteUrl = getSiteBaseUrl();
  const safeHero = heroImage ? toSafeEmailUrl(heroImage, `${assetBase}/assets/og-cover.jpg`) : '';
  const safeCtaUrl = ctaUrl ? toSafeEmailUrl(ctaUrl, siteUrl) : '';
  const rowsHtml = buildDetailRows(rows);
  const safeMessageHtml = messageBlock
    ? `<div style="margin: 18px 0; padding: 14px 16px; background: #faf7f2; border-left: 3px solid ${escapeHtml(ctaBg)}; border-radius: 6px; font-size: 14px; line-height: 1.65; color: #1f1b16;">${escapeHtml(messageBlock).replace(/\r?\n/g, '<br />')}</div>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4efe6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1f1b16;">
  ${previewText ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(previewText)}</div>` : ''}
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f4efe6; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e7dfd2;">
          <!-- Brand Header -->
          <tr>
            <td style="padding: 18px 24px; background-color: #141311;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <a href="${escapeHtml(siteUrl)}" style="text-decoration: none; color: #efe9de; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">
                      <img src="${escapeHtml(logoUrl)}" alt="Homexa" width="28" height="28" style="width: 28px; height: 28px; border-radius: 6px; vertical-align: middle; margin-right: 10px; border: 0;" />Homexa
                    </a>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; padding: 5px 10px; border-radius: 999px; background-color: ${escapeHtml(badgeBg)}; color: ${escapeHtml(badgeColor)}; font-size: 11px; font-weight: 700; letter-spacing: 0.04em;">${escapeHtml(badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ${safeHero ? `
          <!-- Hero Image -->
          <tr>
            <td style="padding: 0; line-height: 0; background-color: #1c1a18;">
              <img src="${escapeHtml(safeHero)}" alt="${escapeHtml(heroAlt)}" width="600" style="width: 100%; max-width: 600px; height: auto; max-height: 280px; object-fit: cover; display: block; border: 0;" />
            </td>
          </tr>` : ''}
          <!-- Content Body -->
          <tr>
            <td style="padding: 28px 24px 24px;">
              <h1 style="margin: 0 0 10px; font-size: 22px; line-height: 1.3; font-weight: 700; color: #1f1b16;">${escapeHtml(title)}</h1>
              ${greeting ? `<p style="margin: 0 0 10px; font-size: 14px; line-height: 1.6; color: #1f1b16; font-weight: 600;">${escapeHtml(greeting)}</p>` : ''}
              ${intro ? `<p style="margin: 0 0 18px; font-size: 14px; line-height: 1.65; color: #5e554a;">${escapeHtml(intro)}</p>` : ''}
              ${rowsHtml ? `
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #faf7f2; border: 1px solid #ede7dd; border-radius: 12px; padding: 6px 16px; margin-bottom: 18px;">
                ${rowsHtml}
              </table>` : ''}
              ${safeMessageHtml}
              ${ctaLabel && safeCtaUrl ? `
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 22px 0 14px;">
                <tr>
                  <td style="border-radius: 10px; background-color: ${escapeHtml(ctaBg)};">
                    <a href="${escapeHtml(safeCtaUrl)}" style="display: inline-block; padding: 12px 22px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 10px;">${escapeHtml(ctaLabel)}</a>
                  </td>
                </tr>
              </table>` : ''}
              ${outro ? `<p style="margin: 14px 0 0; font-size: 13px; line-height: 1.6; color: #6b6257;">${escapeHtml(outro)}</p>` : ''}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 18px 24px; background-color: #faf7f2; border-top: 1px solid #ede7dd; font-size: 12px; line-height: 1.6; color: #7b7266;">
              <strong style="color: #1f1b16;">Homexa</strong> &middot; Curated Stays Across India<br />
              Need help? Write to <a href="mailto:${escapeHtml(DEFAULT_SUPPORT_EMAIL)}" style="color: #d9264a; text-decoration: none;">${escapeHtml(DEFAULT_SUPPORT_EMAIL)}</a> or call +91 89188 08600.<br />
              &copy; 2026 Homexa. All rights reserved.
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
  if (isValidEmail(process.env.SMTP_USER)) return process.env.SMTP_USER.trim();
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
    title: 'Welcome to Homexa',
    greeting: `Hi ${user.name || 'Traveler'},`,
    intro: 'Your account is ready. Discover verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.',
    heroImage,
    heroAlt: 'Coastal infinity pool villa in Goa at sunset',
    rows: [
      { label: 'Member', value: user.name || 'Homexa Guest' },
      { label: 'Email', value: user.email || '' }
    ],
    ctaLabel: 'Explore verified stays',
    ctaUrl: `${siteUrl}/properties`,
    outro: 'Questions about a booking or hosting your property? Just reply to this email or visit our contact page.'
  });

  const text = [
    `Welcome to Homexa, ${user.name || 'Traveler'}!`,
    '',
    'Your account is ready. Browse verified stays across India with transparent INR pricing:',
    `${siteUrl}/properties`,
    '',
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
    title: 'Your stay is confirmed',
    greeting: `Hi ${guest?.name || 'Guest'},`,
    intro: `Great news! Payment is verified and your reservation at ${property?.title || 'your selected property'} is confirmed.`,
    heroImage,
    heroAlt: property?.title || 'Booked Homexa stay',
    rows: [
      { label: 'Booking ID', value: String(booking._id || '') },
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Location', value: location },
      { label: 'Check-in', value: checkIn },
      { label: 'Check-out', value: checkOut },
      { label: 'Guests', value: `${booking.totalGuests || 1} guest${Number(booking.totalGuests) === 1 ? '' : 's'}` },
      { label: 'Nights', value: String(booking?.pricing?.nights || '') },
      { label: 'Total Paid', value: totalAmount, strong: true }
    ],
    messageBlock: booking.specialRequests ? `Special requests: ${booking.specialRequests}` : '',
    ctaLabel: 'View booking details',
    ctaUrl: bookingUrl,
    ctaBg: '#FF385C',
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
    `View booking: ${bookingUrl}`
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

  const html = renderHomexaEmail({
    previewText: `New confirmed booking for ${property?.title || 'your property'} by ${guest?.name || 'a guest'}`,
    badge: isAdminAlert ? 'ADMIN ALERT' : 'NEW BOOKING',
    badgeBg: '#eff6ff',
    badgeColor: '#1d4ed8',
    title: isAdminAlert ? 'New booking received on Homexa' : 'You have a new confirmed booking',
    greeting: isAdminAlert ? 'Hi Homexa Team,' : `Hi ${host?.name || 'Host'},`,
    intro: `${guest?.name || 'A guest'} just completed payment for ${property?.title || 'a property'}.`,
    heroImage,
    heroAlt: property?.title || 'Booked Homexa stay',
    rows: [
      { label: 'Booking ID', value: String(booking._id || '') },
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Guest', value: guest?.name || 'Guest' },
      { label: 'Guest Email', value: guest?.email || '' },
      { label: 'Check-in', value: checkIn },
      { label: 'Check-out', value: checkOut },
      { label: 'Nights', value: String(booking?.pricing?.nights || '') },
      { label: 'Guests', value: `${booking.totalGuests || 1}` },
      { label: isAdminAlert ? 'Total Paid' : 'Host Earnings', value: isAdminAlert ? totalPaid : earnings, strong: true }
    ],
    messageBlock: booking.specialRequests ? `Guest note: ${booking.specialRequests}` : '',
    ctaLabel: isAdminAlert ? 'Open booking details' : 'Open host dashboard',
    ctaUrl: isAdminAlert ? `${siteUrl}/bookings/${booking._id}` : `${siteUrl}/host`,
    ctaBg: '#1f1b16',
    outro: 'Please ensure check-in instructions are up to date before the guest arrives.'
  });

  const text = [
    `${isAdminAlert ? 'Admin Alert - ' : ''}New Confirmed Booking: ${property?.title || 'Homexa Stay'}`,
    `Booking ID: ${booking._id}`,
    `Guest: ${guest?.name || 'Guest'} (${guest?.email || ''})`,
    `Check-in: ${checkIn}`,
    `Check-out: ${checkOut}`,
    `Total Paid: ${totalPaid}`,
    `Manage: ${siteUrl}/host`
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
    title: 'Booking cancelled',
    greeting: `Hi ${recipientUser.name || 'Traveler'},`,
    intro: `The reservation for ${property?.title || 'your stay'} has been cancelled.`,
    heroImage,
    heroAlt: property?.title || 'Cancelled Homexa stay',
    rows: [
      { label: 'Booking ID', value: String(booking._id || '') },
      { label: 'Property', value: property?.title || 'Homexa Stay' },
      { label: 'Original Dates', value: `${checkIn} - ${checkOut}` },
      { label: 'Reason', value: booking?.cancellation?.reason || 'Cancelled by request' },
      { label: 'Refund Amount', value: formatINR(refundAmount), strong: true }
    ],
    ctaLabel: 'Browse other stays',
    ctaUrl: `${siteUrl}/properties`,
    ctaBg: '#1f1b16',
    outro: refundAmount > 0
      ? 'Eligible refunds are processed back to your original payment method according to Razorpay timelines.'
      : 'If you have any questions regarding this cancellation, reply directly to this email.'
  });

  const text = [
    `Booking Cancelled: ${property?.title || 'Homexa Stay'}`,
    `Booking ID: ${booking._id}`,
    `Dates: ${checkIn} - ${checkOut}`,
    `Reason: ${booking?.cancellation?.reason || 'Cancelled by request'}`,
    `Refund Amount: ${formatINR(refundAmount)}`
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

  const html = renderHomexaEmail({
    previewText: `New inquiry from ${entry.name}: ${entry.subject}`,
    badge: 'CONTACT INQUIRY',
    badgeBg: '#fff1f3',
    badgeColor: '#d9264a',
    title: 'New Contact Inquiry',
    intro: 'A visitor submitted a new message through the Homexa contact form.',
    heroImage,
    heroAlt: 'Homexa coastal villa cover',
    rows: [
      { label: 'Reference ID', value: String(entry._id || '') },
      { label: 'Name', value: entry.name || '' },
      { label: 'Email', value: entry.email || '' },
      { label: 'Phone', value: entry.phone || 'Not provided' },
      { label: 'Subject', value: entry.subject || '' }
    ],
    messageBlock: entry.message || '',
    ctaLabel: 'Open Homexa',
    ctaUrl: `${siteUrl}/contact`,
    ctaBg: '#FF385C',
    outro: `Tip: Click Reply in Gmail to respond directly to ${entry.email}.`
  });

  const text = [
    'New Contact Inquiry - Homexa',
    `Reference ID: ${entry._id || ''}`,
    `Name: ${entry.name || ''}`,
    `Email: ${entry.email || ''}`,
    `Phone: ${entry.phone || 'Not provided'}`,
    `Subject: ${entry.subject || ''}`,
    '',
    'Message:',
    entry.message || ''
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

  const html = renderHomexaEmail({
    previewText: `We received your inquiry (Ref: ${entry._id})`,
    badge: 'RECEIVED',
    badgeBg: '#ecfdf5',
    badgeColor: '#047857',
    title: 'We received your message',
    greeting: `Hi ${entry.name || 'Traveler'},`,
    intro: 'Thanks for contacting Homexa. Our hospitality desk has logged your inquiry and will reply within one business day.',
    heroImage,
    heroAlt: 'Homexa curated vacation villa',
    rows: [
      { label: 'Reference ID', value: String(entry._id || '') },
      { label: 'Subject', value: String(entry.subject || '') }
    ],
    ctaLabel: 'Explore verified stays',
    ctaUrl: `${siteUrl}/properties`,
    ctaBg: '#FF385C',
    outro: 'If you have urgent details to add, simply reply to this email quoting your Reference ID.'
  });

  const text = [
    `Hi ${entry.name || 'Traveler'},`,
    '',
    'Thanks for reaching out to Homexa. We received your inquiry and will reply within one business day.',
    `Reference ID: ${entry._id || ''}`,
    `Subject: ${entry.subject || ''}`,
    '',
    `Explore stays: ${siteUrl}/properties`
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
