import { SITE_CONTACT_INFO } from './siteSeoConfig.js';
import { isTrustedWorkerProxy } from '../middleware/rateLimiter.js';

export const DEFAULT_SITE_URL = 'https://homexa.subratadev.workers.dev';
export const DEFAULT_HOME_TITLE = 'Homexa - Vacation Rentals and Verified Stays in India';

export const PERMANENT_REDIRECTS = new Map([
  ['/privacy', '/privacy-policy'],
  ['/terms-and-conditions', '/terms'],
  ['/cancellation-policy', '/refund-policy'],
  ['/trip-planner', '/'],
  ['/host/bookings', '/host'],
]);

export const NOINDEX_PREFIXES = [
  '/api',
  '/admin',
  '/dashboard',
  '/host',
  '/bookings',
  '/profile',
  '/settings',
  '/wishlist',
  '/login',
  '/register',
];

export const STATIC_INDEXABLE_PATHS = [
  '/',
  '/properties',
  '/properties?city=Goa',
  '/properties?city=Jaipur',
  '/properties?city=Manali',
  '/properties?city=Kerala',
  '/map',
  '/services',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms',
  '/refund-policy',
];

export const isNoindexPath = (pathname = '/') =>
  NOINDEX_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

const HOSTNAME_PORT_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

const getAllowedSeoHosts = () => {
  const hosts = new Set();
  const addUrlHost = (raw) => {
    const val = String(raw || '').trim();
    if (!val) return;
    try {
      const parsed = new URL(val.includes('://') ? val : `https://${val}`);
      if (parsed.host) hosts.add(parsed.host.toLowerCase());
    } catch {}
  };
  addUrlHost(DEFAULT_SITE_URL);
  addUrlHost(process.env.FRONTEND_URL);
  for (const origin of String(process.env.ALLOWED_ORIGINS || '').split(',')) {
    addUrlHost(origin);
  }
  for (const h of String(process.env.ALLOWED_SEO_HOSTS || '').split(',')) {
    addUrlHost(h);
  }
  return hosts;
};

export const getSiteUrl = (req) => {
  const configured = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  const hasPublicConfigured =
    configured && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured);

  if (req) {
    const rawProto = String(req.get?.('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim().toLowerCase();
    const proto = rawProto === 'http' ? 'http' : 'https';
    const rawForwardedHost = req.get?.('x-forwarded-host');
    const forwardedHost = rawForwardedHost ? String(rawForwardedHost).split(',')[0].trim().toLowerCase() : '';
    const allowedHosts = getAllowedSeoHosts();

    if (
      forwardedHost &&
      HOSTNAME_PORT_RE.test(forwardedHost) &&
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(forwardedHost) &&
      !/\.onrender\.com$/i.test(forwardedHost) &&
      isTrustedWorkerProxy(req) &&
      allowedHosts.has(forwardedHost)
    ) {
      return `${proto}://${forwardedHost}`.replace(/\/+$/, '');
    }
    if (hasPublicConfigured) {
      return configured;
    }
    const rawHost = req.get?.('host');
    const host = rawHost ? String(rawHost).trim().toLowerCase() : '';
    if (host && HOSTNAME_PORT_RE.test(host) && (allowedHosts.has(host) || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host))) {
      return `${proto}://${host}`.replace(/\/+$/, '');
    }
  }
  return configured || DEFAULT_SITE_URL;
};

export const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const escapeXml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const toAbsoluteUrl = (pathOrUrl = '', siteUrl = DEFAULT_SITE_URL) => {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin = String(siteUrl || DEFAULT_SITE_URL).replace(/\/+$/, '');
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${origin}${normalized}`;
};

export const formatPropertyLocation = (city = '', state = '') => {
  const c = String(city || '').trim();
  const s = String(state || '').trim();
  if (c && s && c.toLowerCase() !== s.toLowerCase()) return `${c}, ${s}`;
  return c || s || 'India';
};

export const truncateMetaDescription = (text = '', maxLength = 158) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const slice = clean.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxLength * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.replace(/[.,;:\-–—]+$/, '')}…`;
};

const normalizeCountryCode = (country = '') => {
  const val = String(country || '').trim();
  if (!val || /^india$/i.test(val)) return 'IN';
  return val;
};

export const buildOrganizationWebsiteJsonLd = (siteUrl) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: SITE_CONTACT_INFO.brandName,
      url: `${siteUrl}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/assets/logo.png`,
      },
      email: SITE_CONTACT_INFO.email,
      telephone: SITE_CONTACT_INFO.phone,
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Chandrakona Road',
        addressLocality: 'Paschim Medinipur',
        addressRegion: 'West Bengal',
        postalCode: '721253',
        addressCountry: 'IN',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: SITE_CONTACT_INFO.phone,
        email: SITE_CONTACT_INFO.email,
        contactType: 'customer service',
        areaServed: 'IN',
        availableLanguage: ['en', 'hi'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: SITE_CONTACT_INFO.brandName,
      publisher: { '@id': `${siteUrl}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/properties?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ],
});

export const buildPropertyJsonLd = (property, siteUrl) => {
  if (!property?._id) return null;
  const url = `${siteUrl}/properties/${property._id}`;
  const images = (property.images || [])
    .map((img) => toAbsoluteUrl(typeof img === 'string' ? img : img?.url, siteUrl))
    .filter(Boolean);
  const city = property.location?.city || '';
  const numericPrice = Number(property.price);

  const lodgingNode = {
    '@type': 'LodgingBusiness',
    '@id': `${url}#lodging`,
    name: property.title,
    description: property.description,
    url,
    image: images.length ? images : [`${siteUrl}/assets/og-cover.jpg`],
    priceRange: numericPrice > 0 ? `₹${numericPrice}/${property.priceUnit || 'night'}` : undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: property.location?.address || '',
      addressLocality: city,
      addressRegion: property.location?.state || '',
      postalCode: property.location?.zipCode || '',
      addressCountry: normalizeCountryCode(property.location?.country),
    },
  };

  if (numericPrice > 0) {
    lodgingNode.makesOffer = {
      '@type': 'Offer',
      price: numericPrice,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url,
    };
  }

  if (property.location?.coordinates?.lat && property.location?.coordinates?.lng) {
    lodgingNode.geo = {
      '@type': 'GeoCoordinates',
      latitude: Number(property.location.coordinates.lat),
      longitude: Number(property.location.coordinates.lng),
    };
  }

  // Only emit AggregateRating when genuine reviews exist
  if (Number(property.rating?.count) > 0 && Number(property.rating?.average) > 0) {
    lodgingNode.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(property.rating.average),
      reviewCount: Number(property.rating.count),
      bestRating: 5,
      worstRating: 1,
    };
  }

  const breadcrumbs = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
    { '@type': 'ListItem', position: 2, name: 'Stays', item: `${siteUrl}/properties` },
  ];
  if (city) {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 3,
      name: city,
      item: `${siteUrl}/properties?city=${encodeURIComponent(city)}`,
    });
  }
  breadcrumbs.push({
    '@type': 'ListItem',
    position: city ? 4 : 3,
    name: property.title,
    item: url,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      lodgingNode,
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs,
      },
    ],
  };
};

const ROUTE_META = {
  '/': {
    title: DEFAULT_HOME_TITLE,
    h1: 'Handpicked homes across India',
    description:
      'Book verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.',
    canonicalPath: '/',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
  '/properties': {
    title: 'Explore Verified Stays, Villas & Cabins | Homexa',
    h1: 'Explore Verified Stays, Villas & Cabins',
    description:
      'Browse verified vacation rentals, luxury pool villas, boutique apartments, and mountain cabins across India with instant INR checkout.',
    canonicalPath: '/properties',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
  '/map': {
    title: 'Interactive Stay Map Across India | Homexa',
    h1: 'Explore on map',
    description:
      'Explore Homexa vacation rentals, villas, and heritage homes on an interactive map with live nightly INR pricing across Goa, Jaipur, Manali, and Kerala.',
    canonicalPath: '/map',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
  '/services': {
    title: 'Services, Stay Collections & Hosting Pricing | Homexa',
    h1: 'Stay collections and transparent hosting plans',
    description:
      'Discover curated stay collections across India and transparent pricing: free for guests, 3% commission per confirmed booking for hosts, and ₹999/year for unlimited portfolio listings.',
    canonicalPath: '/services',
    image: '/assets/services-manali-chalet.webp',
    type: 'website',
  },
  '/about': {
    title: 'About Homexa - Curated Stays Across India',
    h1: 'Thoughtful stays built around place and craft',
    description:
      'Learn how Homexa verifies independent villas, heritage havelis, and mountain cabins across India with direct host relationships and transparent pricing.',
    canonicalPath: '/about',
    image: '/assets/about-jaipur-courtyard.webp',
    type: 'website',
  },
  '/contact': {
    title: 'Contact Homexa Support & Hospitality Desk',
    h1: 'Get in touch with Homexa',
    description:
      'Get in touch with Homexa for group villa bookings, host onboarding, or Razorpay payment and refund support.',
    canonicalPath: '/contact',
    image: '/assets/kerala-backwater-villa.webp',
    type: 'website',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | Homexa',
    h1: 'Privacy Policy',
    description:
      'Read how Homexa collects, protects, and uses account, booking, and Razorpay payment information.',
    canonicalPath: '/privacy-policy',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
  '/terms': {
    title: 'Terms and Conditions | Homexa',
    h1: 'Terms and Conditions',
    description:
      'Review the terms governing stay bookings, guest responsibilities, host obligations, and INR payments on Homexa.',
    canonicalPath: '/terms',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
  '/refund-policy': {
    title: 'Refund & Cancellation Policy | Homexa',
    h1: 'Refund and Cancellation Policy',
    description:
      'Clear cancellation windows and Razorpay refund timelines for Homexa stay reservations.',
    canonicalPath: '/refund-policy',
    image: '/assets/og-cover.jpg',
    type: 'website',
  },
};

export const resolveRouteSeo = (pathname = '/', searchParams = new URLSearchParams(), siteUrl = DEFAULT_SITE_URL, property = null) => {
  const cleanPath = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';

  if (isNoindexPath(cleanPath)) {
    return {
      statusCode: 200,
      title: 'Account & Management | Homexa',
      h1: 'Account & Management',
      description: 'Manage your Homexa account, bookings, wishlist, and hosted properties.',
      canonicalUrl: `${siteUrl}${cleanPath}`,
      image: `${siteUrl}/assets/og-cover.jpg`,
      type: 'website',
      robots: 'noindex, nofollow',
      jsonLd: null,
    };
  }

  if (cleanPath.startsWith('/properties/')) {
    if (!property) {
      return {
        statusCode: 404,
        title: 'Stay Not Found | Homexa',
        h1: 'Property not found',
        description: 'This stay listing could not be found or is no longer available on Homexa.',
        canonicalUrl: `${siteUrl}/properties`,
        image: `${siteUrl}/assets/og-cover.jpg`,
        type: 'website',
        robots: 'noindex, nofollow',
        jsonLd: null,
      };
    }

    const city = property.location?.city || '';
    const state = property.location?.state || 'India';
    const locationLabel = formatPropertyLocation(city, state);
    const priceText = property.price ? `₹${Number(property.price).toLocaleString('en-IN')}/${property.priceUnit || 'night'}` : '';
    const snippet = String(property.description || '').replace(/\s+/g, ' ').trim();
    const firstImage = property.images?.[0]?.url || (typeof property.images?.[0] === 'string' ? property.images[0] : `${siteUrl}/assets/og-cover.jpg`);
    const absImage = toAbsoluteUrl(firstImage, siteUrl);

    return {
      statusCode: 200,
      title: `${property.title}${city ? ` in ${city}` : ''} | Homexa`,
      h1: property.title,
      description: truncateMetaDescription(`${priceText ? `${priceText} • ` : ''}${locationLabel}. ${snippet}`, 158),
      canonicalUrl: `${siteUrl}/properties/${property._id}`,
      image: absImage,
      type: 'website',
      robots: 'index, follow, max-image-preview:large',
      jsonLd: buildPropertyJsonLd(property, siteUrl),
    };
  }

  if (cleanPath === '/properties') {
    const city = (searchParams.get('city') || '').trim();
    const propertyType = (searchParams.get('propertyType') || '').trim();
    const search = (searchParams.get('search') || '').trim();
    const pageNum = Number(searchParams.get('page')) || 1;

    const canonicalParams = new URLSearchParams();
    if (city) canonicalParams.set('city', city);
    if (propertyType && propertyType !== 'all') canonicalParams.set('propertyType', propertyType);
    if (pageNum > 1) canonicalParams.set('page', String(pageNum));
    const qs = canonicalParams.toString();

    const hasSpecificFilter = Boolean(city) || (propertyType && propertyType !== 'all') || pageNum > 1;
    let computedName = 'Explore Verified Stays, Villas & Cabins';
    if (hasSpecificFilter) {
      const parts = [];
      if (propertyType && propertyType !== 'all') parts.push(`${propertyType.charAt(0).toUpperCase()}${propertyType.slice(1)} stays`);
      else parts.push('Verified stays');
      if (city) parts.push(`in ${city}`);
      if (pageNum > 1) parts.push(`(Page ${pageNum})`);
      computedName = parts.join(' ');
    }

    return {
      statusCode: 200,
      title: `${computedName} | Homexa`,
      h1: computedName,
      description: city
        ? `Browse verified ${propertyType && propertyType !== 'all' ? propertyType : 'villas, apartments, and cabins'} in ${city} with instant INR booking on Homexa.`
        : ROUTE_META['/properties'].description,
      canonicalUrl: `${siteUrl}/properties${qs ? `?${qs}` : ''}`,
      image: `${siteUrl}/assets/og-cover.jpg`,
      type: 'website',
      robots: search ? 'noindex, follow' : 'index, follow, max-image-preview:large',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: computedName,
        url: `${siteUrl}/properties${qs ? `?${qs}` : ''}`,
      },
    };
  }

  const preset = ROUTE_META[cleanPath];
  if (preset) {
    const absImage = toAbsoluteUrl(preset.image, siteUrl);

    let jsonLd = null;
    if (cleanPath === '/') {
      jsonLd = buildOrganizationWebsiteJsonLd(siteUrl);
    } else if (cleanPath === '/about') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: 'About Homexa',
        url: `${siteUrl}/about`,
        mainEntity: { '@id': `${siteUrl}/#organization` },
      };
    } else if (cleanPath === '/contact') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: 'Contact Homexa',
        url: `${siteUrl}/contact`,
        mainEntity: { '@id': `${siteUrl}/#organization` },
      };
    } else if (cleanPath === '/services') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': `${siteUrl}/services#webpage`,
        name: preset.title,
        url: `${siteUrl}/services`,
        isPartOf: { '@id': `${siteUrl}/#website` },
        about: {
          '@type': 'Service',
          name: 'Verified Stay Booking & Property Hosting',
          provider: { '@id': `${siteUrl}/#organization` },
          areaServed: { '@type': 'Country', name: 'India' },
        },
      };
    } else if (cleanPath === '/map') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${siteUrl}/map#collection`,
        name: preset.title,
        url: `${siteUrl}/map`,
        isPartOf: { '@id': `${siteUrl}/#website` },
      };
    }

    return {
      statusCode: 200,
      title: preset.title,
      h1: preset.h1,
      description: preset.description,
      canonicalUrl: `${siteUrl}${preset.canonicalPath}`,
      image: absImage,
      type: preset.type,
      robots: 'index, follow, max-image-preview:large',
      jsonLd,
    };
  }

  return {
    statusCode: 404,
    title: 'Page Not Found | Homexa',
    h1: 'Page not found',
    description: 'The requested page could not be found on Homexa.',
    canonicalUrl: `${siteUrl}/`,
    image: `${siteUrl}/assets/og-cover.jpg`,
    type: 'website',
    robots: 'noindex, nofollow',
    jsonLd: null,
  };
};

export const injectSeoIntoHtml = (html, seo, googleSiteVerification = '') => {
  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const safeCanonical = escapeHtml(seo.canonicalUrl);
  const safeImage = escapeHtml(seo.image);
  const safeRobots = escapeHtml(seo.robots || 'index, follow');

  const metaTags = [
    `<meta name="description" content="${safeDesc}" />`,
    `<meta name="robots" content="${safeRobots}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:site_name" content="Homexa" />`,
    `<meta property="og:type" content="${escapeHtml(seo.type || 'website')}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${safeCanonical}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
  ];

  if (googleSiteVerification) {
    metaTags.push(`<meta name="google-site-verification" content="${escapeHtml(googleSiteVerification)}" />`);
  }

  if (seo.jsonLd) {
    const serialized = JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c');
    metaTags.push(`<script id="homexa-jsonld" type="application/ld+json">${serialized}</script>`);
  }

  let output = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']robots["'][^>]*>\s*/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<script\s+id=["']homexa-jsonld["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');

  if (googleSiteVerification) {
    output = output.replace(/<meta\s+name=["']google-site-verification["'][^>]*>\s*/gi, '');
  }

  return output.replace('</head>', `  ${metaTags.join('\n  ')}\n</head>`);
};
