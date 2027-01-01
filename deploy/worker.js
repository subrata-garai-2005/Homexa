const HOP_BY_HOP_AND_CF_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'cdn-loop',
  'cf-ray',
  'cf-visitor',
  'cf-ipcountry',
  'cf-ew-via',
  'cf-worker',
  'cf-connecting-ip',
]);

// Fallback in-memory cache for *.pages.dev where caches.default is a no-op
const ISOLATE_CACHE = new Map();
const MAX_ISOLATE_CACHE_ENTRIES = 80;

const getIsolateCache = (key) => {
  const entry = ISOLATE_CACHE.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    ISOLATE_CACHE.delete(key);
    return null;
  }
  return entry;
};

const setIsolateCache = (key, body, status, headers, ttlSec) => {
  if (!key || ttlSec <= 0) return;
  if (ISOLATE_CACHE.size >= MAX_ISOLATE_CACHE_ENTRIES && !ISOLATE_CACHE.has(key)) {
    const oldestKey = ISOLATE_CACHE.keys().next().value;
    if (oldestKey !== undefined) ISOLATE_CACHE.delete(oldestKey);
  }
  ISOLATE_CACHE.set(key, {
    body,
    status,
    headers: Array.from(headers.entries()),
    expiresAt: Date.now() + ttlSec * 1000,
  });
};

const STATIC_EXT_RE = /\.(js|css|mjs|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|eot|json|txt|xml|pdf)$/i;

const PERMANENT_REDIRECTS = new Map([
  ['/privacy', '/privacy-policy'],
  ['/terms-and-conditions', '/terms'],
  ['/cancellation-policy', '/refund-policy'],
  ['/trip-planner', '/'],
  ['/host/bookings', '/host'],
]);

const NOINDEX_PREFIXES = [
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

const STATIC_PUBLIC_PATHS = [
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

const ROUTE_SEO = {
  '/': {
    title: 'Homexa - Vacation Rentals and Verified Stays in India',
    h1: 'Handpicked homes across India',
    description:
      'Book verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.',
    canonicalPath: '/',
    image: '/assets/og-cover.jpg',
  },
  '/properties': {
    title: 'Explore Verified Stays, Villas & Cabins | Homexa',
    h1: 'Explore Verified Stays, Villas & Cabins',
    description:
      'Browse verified vacation rentals, luxury pool villas, boutique apartments, and mountain cabins across India with instant INR checkout.',
    canonicalPath: '/properties',
    image: '/assets/og-cover.jpg',
  },
  '/map': {
    title: 'Interactive Stay Map Across India | Homexa',
    h1: 'Explore on map',
    description:
      'Explore Homexa vacation rentals, villas, and heritage homes on an interactive map with live nightly INR pricing across India.',
    canonicalPath: '/map',
    image: '/assets/og-cover.jpg',
  },
  '/services': {
    title: 'Services, Stay Collections & Hosting Pricing | Homexa',
    h1: 'Stay collections and transparent hosting plans',
    description:
      'Discover curated stay collections across India and transparent pricing: free for guests, 3% commission per confirmed booking for hosts, and ₹999/year for unlimited portfolio listings.',
    canonicalPath: '/services',
    image: '/assets/services-manali-chalet.webp',
  },
  '/about': {
    title: 'About Homexa - Curated Stays Across India',
    h1: 'Thoughtful stays built around place and craft',
    description:
      'Learn how Homexa verifies independent villas, heritage havelis, and mountain cabins across India with direct host relationships and transparent pricing.',
    canonicalPath: '/about',
    image: '/assets/about-jaipur-courtyard.webp',
  },
  '/contact': {
    title: 'Contact Homexa Support & Hospitality Desk',
    h1: 'Get in touch with Homexa',
    description:
      'Get in touch with Homexa for group villa bookings, host onboarding, or Razorpay payment and refund support.',
    canonicalPath: '/contact',
    image: '/assets/kerala-backwater-villa.webp',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | Homexa',
    h1: 'Privacy Policy',
    description: 'Read how Homexa collects, protects, and uses account, booking, and Razorpay payment information.',
    canonicalPath: '/privacy-policy',
    image: '/assets/og-cover.jpg',
  },
  '/terms': {
    title: 'Terms and Conditions | Homexa',
    h1: 'Terms and Conditions',
    description: 'Review the terms governing stay bookings, guest responsibilities, host obligations, and INR payments on Homexa.',
    canonicalPath: '/terms',
    image: '/assets/og-cover.jpg',
  },
  '/refund-policy': {
    title: 'Refund & Cancellation Policy | Homexa',
    h1: 'Refund and Cancellation Policy',
    description: 'Clear cancellation windows and Razorpay refund timelines for Homexa stay reservations.',
    canonicalPath: '/refund-policy',
    image: '/assets/og-cover.jpg',
  },
};

const isNoindexPath = (pathname = '/') =>
  NOINDEX_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeXml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const toAbsoluteUrl = (pathOrUrl = '', origin = '') => {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanOrigin}${normalized}`;
};

const formatPropertyLocation = (city = '', state = '') => {
  const c = String(city || '').trim();
  const s = String(state || '').trim();
  if (c && s && c.toLowerCase() !== s.toLowerCase()) return `${c}, ${s}`;
  return c || s || 'India';
};

const truncateMetaDescription = (text = '', maxLength = 158) => {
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

const buildOrgWebsiteJsonLd = (origin) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${origin}/#organization`,
      name: 'Homexa',
      url: `${origin}/`,
      logo: { '@type': 'ImageObject', url: `${origin}/assets/logo.png` },
      email: 'subratagarai050@gmail.com',
      telephone: '+918918808600',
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
        telephone: '+918918808600',
        email: 'subratagarai050@gmail.com',
        contactType: 'customer service',
        areaServed: 'IN',
        availableLanguage: ['en', 'hi'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      url: `${origin}/`,
      name: 'Homexa',
      publisher: { '@id': `${origin}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/properties?search={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ],
});

const buildPropertyJsonLd = (property, origin) => {
  if (!property?._id) return null;
  const url = `${origin}/properties/${property._id}`;
  const images = (property.images || [])
    .map((img) => toAbsoluteUrl(typeof img === 'string' ? img : img?.url, origin))
    .filter(Boolean);
  const city = property.location?.city || '';
  const numericPrice = Number(property.price);

  const lodgingNode = {
    '@type': 'LodgingBusiness',
    '@id': `${url}#lodging`,
    name: property.title,
    description: property.description,
    url,
    image: images.length ? images : [`${origin}/assets/og-cover.jpg`],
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
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
    { '@type': 'ListItem', position: 2, name: 'Stays', item: `${origin}/properties` },
  ];
  if (city) {
    breadcrumbs.push({
      '@type': 'ListItem',
      position: 3,
      name: city,
      item: `${origin}/properties?city=${encodeURIComponent(city)}`,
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
      { '@type': 'BreadcrumbList', itemListElement: breadcrumbs },
    ],
  };
};

const resolveRouteSeo = (pathname, searchParams, origin, property = null, propertyLookupFailed = false) => {
  const cleanPath = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';

  if (isNoindexPath(cleanPath)) {
    return {
      statusCode: 200,
      title: 'Account & Management | Homexa',
      h1: 'Account & Management',
      description: 'Manage your Homexa account, bookings, wishlist, and hosted properties.',
      canonicalUrl: `${origin}${cleanPath}`,
      image: `${origin}/assets/og-cover.jpg`,
      robots: 'noindex, nofollow',
      jsonLd: null,
    };
  }

  if (cleanPath.startsWith('/properties/')) {
    if (property) {
      const city = property.location?.city || '';
      const state = property.location?.state || 'India';
      const locationLabel = formatPropertyLocation(city, state);
      const priceText = property.price ? `₹${Number(property.price).toLocaleString('en-IN')}/${property.priceUnit || 'night'}` : '';
      const snippet = String(property.description || '').replace(/\s+/g, ' ').trim();
      const firstImage = property.images?.[0]?.url || (typeof property.images?.[0] === 'string' ? property.images[0] : `${origin}/assets/og-cover.jpg`);
      const absImage = toAbsoluteUrl(firstImage, origin);
      return {
        statusCode: 200,
        title: `${property.title}${city ? ` in ${city}` : ''} | Homexa`,
        h1: property.title,
        description: truncateMetaDescription(`${priceText ? `${priceText} • ` : ''}${locationLabel}. ${snippet}`, 158),
        canonicalUrl: `${origin}/properties/${property._id}`,
        image: absImage,
        robots: 'index, follow, max-image-preview:large',
        jsonLd: buildPropertyJsonLd(property, origin),
      };
    }

    if (propertyLookupFailed) {
      return {
        statusCode: 404,
        title: 'Stay Not Found | Homexa',
        h1: 'Property not found',
        description: 'This stay listing could not be found or is no longer available on Homexa.',
        canonicalUrl: `${origin}/properties`,
        image: `${origin}/assets/og-cover.jpg`,
        robots: 'noindex, nofollow',
        jsonLd: null,
      };
    }

    return {
      statusCode: 200,
      title: 'Stay Details | Homexa',
      h1: 'Stay Details',
      description: ROUTE_SEO['/properties'].description,
      canonicalUrl: `${origin}${cleanPath}`,
      image: `${origin}/assets/og-cover.jpg`,
      robots: 'index, follow, max-image-preview:large',
      jsonLd: null,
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
        : ROUTE_SEO['/properties'].description,
      canonicalUrl: `${origin}/properties${qs ? `?${qs}` : ''}`,
      image: `${origin}/assets/og-cover.jpg`,
      robots: search ? 'noindex, follow' : 'index, follow, max-image-preview:large',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: computedName,
        url: `${origin}/properties${qs ? `?${qs}` : ''}`,
      },
    };
  }

  const preset = ROUTE_SEO[cleanPath];
  if (preset) {
    let jsonLd = null;
    if (cleanPath === '/') jsonLd = buildOrgWebsiteJsonLd(origin);
    else if (cleanPath === '/about') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: 'About Homexa',
        url: `${origin}/about`,
        mainEntity: { '@id': `${origin}/#organization` },
      };
    } else if (cleanPath === '/contact') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: 'Contact Homexa',
        url: `${origin}/contact`,
        mainEntity: { '@id': `${origin}/#organization` },
      };
    } else if (cleanPath === '/services') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': `${origin}/services#webpage`,
        name: preset.title,
        url: `${origin}/services`,
        isPartOf: { '@id': `${origin}/#website` },
        about: {
          '@type': 'Service',
          name: 'Verified Stay Booking & Property Hosting',
          provider: { '@id': `${origin}/#organization` },
          areaServed: { '@type': 'Country', name: 'India' },
        },
      };
    } else if (cleanPath === '/map') {
      jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${origin}/map#collection`,
        name: preset.title,
        url: `${origin}/map`,
        isPartOf: { '@id': `${origin}/#website` },
      };
    }
    return {
      statusCode: 200,
      title: preset.title,
      h1: preset.h1,
      description: preset.description,
      canonicalUrl: `${origin}${preset.canonicalPath}`,
      image: `${origin}${preset.image}`,
      robots: 'index, follow, max-image-preview:large',
      jsonLd,
    };
  }

  return {
    statusCode: 404,
    title: 'Page Not Found | Homexa',
    h1: 'Page not found',
    description: 'The requested page could not be found on Homexa.',
    canonicalUrl: `${origin}/`,
    image: `${origin}/assets/og-cover.jpg`,
    robots: 'noindex, nofollow',
    jsonLd: null,
  };
};

const injectSeoIntoHtml = (html, seo, googleSiteVerification = '') => {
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
    `<meta property="og:type" content="website" />`,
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

const DEFAULT_IMAGEKIT_ORIGIN = 'https://ik.imagekit.io';
const HASHED_ASSET_RE = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(js|css|mjs|woff2?|png|jpe?g|webp|avif|gif)$/i;

const resolveImageKitOrigin = (env) => {
  const raw = String(env?.IMAGEKIT_URL_ENDPOINT || '').trim();
  if (!raw) return DEFAULT_IMAGEKIT_ORIGIN;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' && parsed.hostname) {
      return parsed.origin;
    }
  } catch {
    // Fall back to default ImageKit origin
  }
  return DEFAULT_IMAGEKIT_ORIGIN;
};

const buildContentSecurityPolicy = (env) => {
  const imageKitOrigin = resolveImageKitOrigin(env);
  return [
    "default-src 'self'",
    "script-src 'self' https://checkout.razorpay.com https://cdn.razorpay.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `img-src 'self' ${imageKitOrigin} blob: https://*.tile.openstreetmap.org https://*.razorpay.com`,
    "connect-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://*.razorpay.com https://*.tile.openstreetmap.org",
    "frame-src https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
};

const applyStandardSecurityHeaders = (headers, pathname, env, status = 200) => {
  const out = new Headers(headers);
  out.set('X-Frame-Options', 'DENY');
  out.set('X-Content-Type-Options', 'nosniff');
  out.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  out.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  out.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  out.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  const isPublicEmailImage = /^\/assets\/.*\.(png|jpe?g|webp|gif|ico)$/i.test(pathname);
  out.set('Cross-Origin-Resource-Policy', isPublicEmailImage ? 'cross-origin' : 'same-origin');
  out.set('Content-Security-Policy', buildContentSecurityPolicy(env));
  const isOk = status >= 200 && status < 300;
  if (pathname.startsWith('/fonts/')) {
    out.set('Cache-Control', isOk ? 'public, max-age=604800, stale-while-revalidate=86400' : 'no-store');
  } else if (pathname.startsWith('/assets/')) {
    if (!isOk) {
      out.set('Cache-Control', 'no-store');
    } else if (HASHED_ASSET_RE.test(pathname)) {
      // Only content-hashed Vite bundles with 2xx status may receive a 1-year immutable cache header
      out.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      out.set('Cache-Control', 'public, max-age=86400, must-revalidate');
    }
  }
  if (isNoindexPath(pathname)) {
    out.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return out;
};

const SHARED_PUBLIC_ALLOWS = [
  'Allow: /',
  'Allow: /api/properties',
  'Allow: /api/seo/',
  'Allow: /assets/',
  'Allow: /fonts/',
];

const SHARED_PRIVATE_DISALLOWS = [
  'Disallow: /api/',
  'Disallow: /admin',
  'Disallow: /dashboard',
  'Disallow: /host',
  'Disallow: /bookings',
  'Disallow: /profile',
  'Disallow: /settings',
  'Disallow: /wishlist',
  'Disallow: /login',
  'Disallow: /register',
];

const buildFallbackRobotsTxt = (origin) =>
  [
    'User-agent: *',
    ...SHARED_PUBLIC_ALLOWS,
    ...SHARED_PRIVATE_DISALLOWS,
    '',
    '# Allow AI search & citation crawlers on public pages only',
    'User-agent: OAI-SearchBot',
    ...SHARED_PUBLIC_ALLOWS,
    ...SHARED_PRIVATE_DISALLOWS,
    '',
    'User-agent: PerplexityBot',
    ...SHARED_PUBLIC_ALLOWS,
    ...SHARED_PRIVATE_DISALLOWS,
    '',
    'User-agent: Claude-SearchBot',
    ...SHARED_PUBLIC_ALLOWS,
    ...SHARED_PRIVATE_DISALLOWS,
    '',
    '# Opt out of AI model training crawlers',
    'User-agent: GPTBot',
    'Disallow: /',
    '',
    'User-agent: Google-Extended',
    'Disallow: /',
    '',
    'User-agent: ClaudeBot',
    'Disallow: /',
    '',
    'User-agent: Bytespider',
    'Disallow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');

const buildFallbackSitemapXml = (origin) => {
  const today = new Date().toISOString().split('T')[0];
  const entries = STATIC_PUBLIC_PATHS.map(
    (p) => `  <url>\n    <loc>${escapeXml(`${origin}${p}`)}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
};

const buildForwardHeaders = (request, url, env) => {
  const forwardHeaders = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (!HOP_BY_HOP_AND_CF_HEADERS.has(key.toLowerCase())) {
      forwardHeaders.set(key, value);
    }
  }
  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '';
  if (clientIp) {
    forwardHeaders.set('X-Homexa-Client-IP', clientIp);
    forwardHeaders.set('X-Forwarded-For', clientIp);
  }
  if (env?.PROXY_SECRET) {
    forwardHeaders.set('X-Homexa-Proxy-Secret', env.PROXY_SECRET);
  }
  forwardHeaders.set('X-Forwarded-Host', url.host);
  forwardHeaders.set('X-Forwarded-Proto', 'https');
  return forwardHeaders;
};

const normalizePathname = (pathname) => pathname.replace(/\/{2,}/g, '/') || '/';

const getEdgeCacheConfig = (request, normalizedPath) => {
  if ((request.method !== 'GET' && request.method !== 'HEAD') || request.headers.get('Authorization')) {
    return null;
  }
  if (
    normalizedPath === '/api/properties' ||
    /^\/api\/properties\/[^/]+$/.test(normalizedPath) ||
    /^\/api\/seo\/property\/[^/]+$/.test(normalizedPath)
  ) {
    // Keep stale edge cache for 1 year so public catalog/details survive long idle periods
    return { freshTtlSec: 120, staleTtlSec: 31536000 };
  }
  if (normalizedPath === '/api/health') {
    return { freshTtlSec: 30, staleTtlSec: 86400 };
  }
  return null;
};

const parseAllowedOrigins = (env, url) => {
  const allowed = new Set([url.origin]);
  const rawList = [env?.FRONTEND_URL, env?.ALLOWED_ORIGINS]
    .filter(Boolean)
    .join(',');
  for (const item of rawList.split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }
  return allowed;
};

const resolveAllowedOrigin = (request, url, env) => {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = parseAllowedOrigins(env, url);
  if (allowed.has(normalized)) return origin;
  return null;
};

const withCorsHeaders = (headers, allowedOrigin) => {
  const out = new Headers(headers);
  if (allowedOrigin) {
    out.set('Access-Control-Allow-Origin', allowedOrigin);
    out.set('Access-Control-Allow-Credentials', 'true');
    out.set('Vary', 'Origin');
  }
  out.set(
    'Access-Control-Expose-Headers',
    'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset'
  );
  return out;
};

const isSensitiveStaticPath = (pathname) => {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const normalized = decoded.replace(/\/{2,}/g, '/');
  if (/(^|\/)\./.test(normalized)) return true;
  if (/^\/(_worker\.js|_headers|_redirects)$/i.test(normalized)) return true;
  if (/\.(env|sql|bak|dump|old|orig|log|pem|key|crt|p12|swp)$/i.test(normalized)) return true;
  return false;
};

const fetchPropertySeoMeta = async (propertyId, url, env) => {
  const backendBase = (env?.BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!backendBase || !/^[a-f\d]{24}$/i.test(propertyId)) {
    return { property: null, notFound: false };
  }

  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheReq = new Request(`${url.origin}/api/seo/property/${propertyId}`, { method: 'GET' });
  if (edgeCache) {
    const cached = await edgeCache.match(cacheReq).catch(() => null);
    if (cached && cached.status === 200) {
      const data = await cached.json().catch(() => null);
      if (data?.property) return { property: data.property, notFound: false };
    }
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 3000) : null;
    let upstreamRes;
    try {
      upstreamRes = await fetch(`${backendBase}/api/seo/property/${propertyId}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Forwarded-Host': url.host,
          'X-Forwarded-Proto': 'https',
          ...(env?.PROXY_SECRET ? { 'X-Homexa-Proxy-Secret': env.PROXY_SECRET } : {}),
        },
        ...(controller ? { signal: controller.signal } : {}),
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    if (upstreamRes.status === 404) {
      return { property: null, notFound: true };
    }
    if (upstreamRes.status === 200) {
      const cloned = upstreamRes.clone();
      const data = await upstreamRes.json().catch(() => null);
      if (data?.property) {
        if (edgeCache) {
          await edgeCache
            .put(
              cacheReq,
              new Response(cloned.body, {
                status: 200,
                headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' },
              })
            )
            .catch(() => {});
        }
        return { property: data.property, notFound: false };
      }
    }
  } catch {
    // Graceful fallback if backend is sleeping
  }
  return { property: null, notFound: false };
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const normalizedPath = normalizePathname(url.pathname);
    const backendBase = (env?.BACKEND_URL || '').trim().replace(/\/+$/, '');

    // 1. Proxy /api/* to Backend API
    if (normalizedPath.startsWith('/api')) {
      const requestOrigin = request.headers.get('Origin');
      const allowedOrigin = resolveAllowedOrigin(request, url, env);

      // CORS Preflight
      if (request.method === 'OPTIONS') {
        if (requestOrigin && !allowedOrigin) {
          return new Response(JSON.stringify({ success: false, message: 'Origin not allowed' }), {
            status: 403,
            headers: applyStandardSecurityHeaders({ 'Content-Type': 'application/json', 'Vary': 'Origin' }, normalizedPath, env),
          });
        }
        const preflightHeaders = {
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Accept, Origin, X-Idempotency-Key',
          'Vary': 'Origin',
        };
        if (allowedOrigin) {
          preflightHeaders['Access-Control-Allow-Origin'] = allowedOrigin;
          preflightHeaders['Access-Control-Allow-Credentials'] = 'true';
        }
        return new Response(null, {
          status: 204,
          headers: preflightHeaders,
        });
      }

      const backendUrl = `${backendBase}${normalizedPath}${url.search}`;
      const cacheCfg = getEdgeCacheConfig(request, normalizedPath);

      // Edge-cache public catalog/detail/health GETs and maintain a stale fallback entry for upstream 429/5xx bursts
      const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      const cacheTargetUrl = new URL(url.toString());
      cacheTargetUrl.pathname = normalizedPath;
      const freshMemKey = cacheCfg ? cacheTargetUrl.toString() : null;
      const cacheKey = cacheCfg ? new Request(freshMemKey, { method: 'GET' }) : null;
      const staleUrl = new URL(cacheTargetUrl.toString());
      staleUrl.searchParams.set('__homexa_stale', '1');
      const staleMemKey = cacheCfg ? staleUrl.toString() : null;
      const staleCacheKey = cacheCfg ? new Request(staleMemKey, { method: 'GET' }) : null;

      if (edgeCache && cacheKey) {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const cachedHeaders = withCorsHeaders(cached.headers, allowedOrigin);
          cachedHeaders.set('X-Edge-Cache', 'HIT');
          cachedHeaders.set('X-Robots-Tag', 'noindex, nofollow');
          return new Response(request.method === 'HEAD' ? null : cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers: cachedHeaders,
          });
        }
        const isolateHit = getIsolateCache(freshMemKey);
        if (isolateHit) {
          const cachedHeaders = withCorsHeaders(new Headers(isolateHit.headers), allowedOrigin);
          cachedHeaders.set('X-Edge-Cache', 'HIT');
          cachedHeaders.set('X-Robots-Tag', 'noindex, nofollow');
          return new Response(request.method === 'HEAD' ? null : isolateHit.body, {
            status: isolateHit.status,
            headers: cachedHeaders,
          });
        }
      }

      if (!backendBase) {
        return new Response(
          JSON.stringify({
            success: false,
            message: 'Backend service is not configured.',
          }),
          {
            status: 503,
            headers: applyStandardSecurityHeaders(
              withCorsHeaders({ 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex, nofollow' }, allowedOrigin),
              normalizedPath,
              env
            ),
          }
        );
      }

      const init = {
        method: request.method,
        headers: buildForwardHeaders(request, url, env),
        redirect: 'follow',
      };

      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
        const bodyBuffer = await request.arrayBuffer();
        if (bodyBuffer && bodyBuffer.byteLength > 0) {
          init.body = bodyBuffer;
        }
      }

      const serveStaleIfAvailable = async () => {
        if (!edgeCache || !staleCacheKey) return null;
        const stale = await edgeCache.match(staleCacheKey);
        if (stale) {
          const staleHeaders = withCorsHeaders(stale.headers, allowedOrigin);
          staleHeaders.set('X-Edge-Cache', 'STALE');
          staleHeaders.set('X-Robots-Tag', 'noindex, nofollow');
          return new Response(request.method === 'HEAD' ? null : stale.body, {
            status: stale.status,
            statusText: stale.statusText,
            headers: staleHeaders,
          });
        }
        const isolateStale = getIsolateCache(staleMemKey);
        if (!isolateStale) return null;
        const staleHeaders = withCorsHeaders(new Headers(isolateStale.headers), allowedOrigin);
        staleHeaders.set('X-Edge-Cache', 'STALE');
        staleHeaders.set('X-Robots-Tag', 'noindex, nofollow');
        return new Response(request.method === 'HEAD' ? null : isolateStale.body, {
          status: isolateStale.status,
          headers: staleHeaders,
        });
      };

      try {
        const isSafeMethod = request.method === 'GET' || request.method === 'HEAD';
        const maxEdgeRetries = isSafeMethod ? 3 : 0;
        let response;
        let lastFetchError = null;

        for (let attempt = 0; attempt <= maxEdgeRetries; attempt++) {
          try {
            response = await fetch(backendUrl, init);
            lastFetchError = null;
          } catch (fetchErr) {
            lastFetchError = fetchErr;
            const quickStale = isSafeMethod ? await serveStaleIfAvailable() : null;
            if (quickStale) return quickStale;
            if (attempt === maxEdgeRetries) throw fetchErr;
            await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
            continue;
          }

          if (!isSafeMethod || ![429, 502, 503, 504].includes(response.status) || attempt === maxEdgeRetries) {
            break;
          }

          const quickStale = await serveStaleIfAvailable();
          if (quickStale) return quickStale;

          const retrySec = Number(response.headers.get('retry-after'));
          const backoffMs = Math.min(1500 * (attempt + 1), 4000);
          const waitMs =
            response.status === 429 && Number.isFinite(retrySec) && retrySec > 0
              ? Math.min(retrySec * 1000, 4000)
              : backoffMs;
          await new Promise((r) => setTimeout(r, waitMs));
        }
        if (lastFetchError && !response) throw lastFetchError;

        const contentType = response.headers.get('content-type') || '';

        // If upstream is throttled/restarting on a cached GET route, serve the last known-good edge cache copy
        if ([429, 502, 503, 504].includes(response.status)) {
          const staleRes = await serveStaleIfAvailable();
          if (staleRes) return staleRes;
        }

        if ([429, 502, 503, 504].includes(response.status) && !contentType.includes('application/json')) {
          const retryAfter = response.headers.get('retry-after');
          const message =
            response.status === 429
              ? 'Server is busy waking up. Please try again in a few seconds.'
              : 'Backend server is waking up or temporarily unavailable. Please try again in a moment.';
          const errHeaders = withCorsHeaders({ 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex, nofollow' }, allowedOrigin);
          if (response.status === 429) {
            errHeaders.set('Retry-After', retryAfter || '5');
          }
          return new Response(
            JSON.stringify({
              success: false,
              code: response.status === 429 ? 'RATE_LIMITED' : 'BACKEND_UNAVAILABLE',
              message,
            }),
            {
              status: response.status,
              headers: applyStandardSecurityHeaders(errHeaders, normalizedPath, env),
            }
          );
        }

        const resHeaders = withCorsHeaders(response.headers, allowedOrigin);
        resHeaders.set('X-Robots-Tag', 'noindex, nofollow');
        const finalResponse = new Response(request.method === 'HEAD' ? null : response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: resHeaders,
        });

        if (edgeCache && cacheKey && cacheCfg && request.method === 'GET' && response.status === 200) {
          const toCache = finalResponse.clone();
          const bodyBytes = await toCache.arrayBuffer();
          const baseCacheHeaders = new Headers(toCache.headers);
          baseCacheHeaders.delete('set-cookie');
          baseCacheHeaders.delete('vary');
          baseCacheHeaders.delete('access-control-allow-origin');
          baseCacheHeaders.delete('access-control-allow-credentials');
          baseCacheHeaders.delete('access-control-expose-headers');
          // bodyBytes is already decoded by Workers runtime; drop origin encoding/length metadata
          baseCacheHeaders.delete('content-encoding');
          baseCacheHeaders.delete('content-length');

          const freshHeaders = new Headers(baseCacheHeaders);
          freshHeaders.set('Vary', 'Origin');
          freshHeaders.set('Cache-Control', `public, max-age=${cacheCfg.freshTtlSec}`);

          const staleHeaders = new Headers(baseCacheHeaders);
          staleHeaders.set('Vary', 'Origin');
          staleHeaders.set('Cache-Control', `public, max-age=${cacheCfg.staleTtlSec}`);

          await Promise.all([
            edgeCache.put(cacheKey, new Response(bodyBytes, { status: 200, headers: freshHeaders })).catch(() => {}),
            edgeCache.put(staleCacheKey, new Response(bodyBytes, { status: 200, headers: staleHeaders })).catch(() => {}),
          ]);

          // Populate isolate fallback cache only when edgeCache is a no-op (e.g. *.pages.dev)
          const persisted = await edgeCache.match(cacheKey).catch(() => null);
          if (!persisted) {
            setIsolateCache(freshMemKey, bodyBytes, 200, freshHeaders, cacheCfg.freshTtlSec);
            setIsolateCache(staleMemKey, bodyBytes, 200, staleHeaders, Math.min(cacheCfg.staleTtlSec, 86400));
          }
        }

        return finalResponse;
      } catch {
        const staleRes = await serveStaleIfAvailable();
        if (staleRes) return staleRes;
        return new Response(
          JSON.stringify({
            success: false,
            code: 'BACKEND_UNAVAILABLE',
            message: 'Backend server is temporarily unavailable. Please try again in a moment.',
          }),
          {
            status: 502,
            headers: applyStandardSecurityHeaders(
              withCorsHeaders({ 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex, nofollow' }, allowedOrigin),
              normalizedPath,
              env
            ),
          }
        );
      }
    }

    if (isSensitiveStaticPath(normalizedPath)) {
      return new Response(JSON.stringify({ success: false, message: 'Access forbidden' }), {
        status: 403,
        headers: applyStandardSecurityHeaders(
          { 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex, nofollow' },
          normalizedPath,
          env
        ),
      });
    }

    // 2. Trailing slash 301 normalization & canonical legacy route 301 redirects
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (normalizedPath.length > 1 && normalizedPath.endsWith('/')) {
        const target = `${url.origin}${normalizedPath.slice(0, -1) || '/'}${url.search}`;
        return Response.redirect(target, 301);
      }
      const redirectTarget = PERMANENT_REDIRECTS.get(normalizedPath);
      if (redirectTarget) {
        return Response.redirect(`${url.origin}${redirectTarget}${url.search}`, 301);
      }
    }

    // 3. Dynamic robots.txt & sitemap.xml
    if (normalizedPath === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
      const robotsTxt = buildFallbackRobotsTxt(url.origin);
      return new Response(request.method === 'HEAD' ? null : robotsTxt, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (normalizedPath === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
      const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      const sitemapMemKey = `${url.origin}/sitemap.xml`;
      const sitemapStaleMemKey = `${url.origin}/sitemap.xml?__homexa_stale=1`;
      const sitemapCacheKey = new Request(sitemapMemKey, { method: 'GET' });
      const sitemapStaleKey = new Request(sitemapStaleMemKey, { method: 'GET' });

      if (edgeCache) {
        const cached = await edgeCache.match(sitemapCacheKey).catch(() => null);
        if (cached) {
          return new Response(request.method === 'HEAD' ? null : cached.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=300, s-maxage=3600',
              'X-Edge-Cache': 'HIT',
            },
          });
        }
        const isolateHit = getIsolateCache(sitemapMemKey);
        if (isolateHit) {
          return new Response(request.method === 'HEAD' ? null : isolateHit.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=300, s-maxage=3600',
              'X-Edge-Cache': 'HIT',
            },
          });
        }
      }

      if (backendBase) {
        try {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timeoutId = controller ? setTimeout(() => controller.abort(), 2500) : null;
          let upstreamSitemap;
          try {
            upstreamSitemap = await fetch(`${backendBase}/sitemap.xml`, {
              method: 'GET',
              headers: {
                'X-Forwarded-Host': url.host,
                'X-Forwarded-Proto': 'https',
                ...(env?.PROXY_SECRET ? { 'X-Homexa-Proxy-Secret': env.PROXY_SECRET } : {}),
              },
              ...(controller ? { signal: controller.signal } : {}),
            });
          } finally {
            if (timeoutId) clearTimeout(timeoutId);
          }

          if (upstreamSitemap && upstreamSitemap.ok) {
            let xmlText = await upstreamSitemap.text();
            // Ensure every <loc> in the sitemap matches the exact host Googlebot requested
            xmlText = xmlText.replace(/<loc>https?:\/\/[^/<]+/gi, `<loc>${url.origin}`);

            if (edgeCache) {
              const xmlHeaders = new Headers({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
              await Promise.all([
                edgeCache.put(
                  sitemapCacheKey,
                  new Response(xmlText, {
                    status: 200,
                    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
                  })
                ).catch(() => {}),
                edgeCache.put(
                  sitemapStaleKey,
                  new Response(xmlText, {
                    status: 200,
                    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=31536000' },
                  })
                ).catch(() => {}),
              ]);
              const persisted = await edgeCache.match(sitemapCacheKey).catch(() => null);
              if (!persisted) {
                setIsolateCache(sitemapMemKey, xmlText, 200, xmlHeaders, 300);
                setIsolateCache(sitemapStaleMemKey, xmlText, 200, xmlHeaders, 86400);
              }
            }

            return new Response(request.method === 'HEAD' ? null : xmlText, {
              status: 200,
              headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=300, s-maxage=3600',
                'X-Edge-Cache': 'MISS',
              },
            });
          }
        } catch {
          // Serve stale sitemap or static fallback immediately on backend timeout/cold-start
        }
      }

      if (edgeCache) {
        const stale = await edgeCache.match(sitemapStaleKey).catch(() => null);
        if (stale) {
          return new Response(request.method === 'HEAD' ? null : stale.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=300, s-maxage=3600',
              'X-Edge-Cache': 'STALE',
            },
          });
        }
        const isolateStale = getIsolateCache(sitemapStaleMemKey);
        if (isolateStale) {
          return new Response(request.method === 'HEAD' ? null : isolateStale.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/xml; charset=utf-8',
              'Cache-Control': 'public, max-age=300, s-maxage=3600',
              'X-Edge-Cache': 'STALE',
            },
          });
        }
      }

      const fallbackXml = buildFallbackSitemapXml(url.origin);
      return new Response(request.method === 'HEAD' ? null : fallbackXml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    // 4. Serve static assets or SPA HTML with edge-injected per-route & per-property SEO tags
    let assetRes = await env.ASSETS.fetch(request);
    const isAssetFile = STATIC_EXT_RE.test(normalizedPath);
    const isHtmlMethod = request.method === 'GET' || request.method === 'HEAD';
    const assetContentType = assetRes.headers.get('content-type') || '';

    // Prevent SPA _redirects fallback from returning HTTP 200 HTML for missing .xml/.json/.txt/asset paths
    if (
      isAssetFile &&
      normalizedPath !== '/index.html' &&
      (assetRes.status === 404 || (assetContentType.includes('text/html') && !normalizedPath.endsWith('.html')))
    ) {
      const notFoundHeaders = applyStandardSecurityHeaders(
        new Headers({ 'Content-Type': 'text/plain; charset=utf-8' }),
        normalizedPath,
        env,
        404
      );
      notFoundHeaders.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(request.method === 'HEAD' ? null : 'Not Found', {
        status: 404,
        headers: notFoundHeaders,
      });
    }

    if (isHtmlMethod && !isAssetFile && (assetRes.status === 404 || assetContentType.includes('text/html'))) {
      if (assetRes.status === 404) {
        assetRes = await env.ASSETS.fetch(new Request(`${url.origin}/index.html`, { method: 'GET' }));
      }

      const contentType = assetRes.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        const htmlTemplate = await assetRes.text();
        let property = null;
        let notFound = false;

        const propMatch = normalizedPath.match(/^\/properties\/([^/]+)$/);
        if (propMatch) {
          const lookup = await fetchPropertySeoMeta(propMatch[1], url, env);
          property = lookup.property;
          notFound = lookup.notFound;
        }

        const seo = resolveRouteSeo(normalizedPath, url.searchParams, url.origin, property, notFound);
        const renderedHtml = injectSeoIntoHtml(htmlTemplate, seo, env?.GOOGLE_SITE_VERIFICATION || '');
        const headers = applyStandardSecurityHeaders(assetRes.headers, normalizedPath, env, seo.statusCode);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
        headers.delete('Content-Length');
        if (seo.robots.includes('noindex')) {
          headers.set('X-Robots-Tag', 'noindex, nofollow');
        }
        return new Response(request.method === 'HEAD' ? null : renderedHtml, {
          status: seo.statusCode,
          headers,
        });
      }
    }

    const headers = applyStandardSecurityHeaders(assetRes.headers, normalizedPath, env, assetRes.status);
    return new Response(request.method === 'HEAD' ? null : assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
