import { SITE_CONTACT } from '../data/siteInfo.js';

export const SITE_NAME = 'Homexa';
export const DEFAULT_SITE_URL = 'https://homexa.subratadev.workers.dev';
export const DEFAULT_HOME_TITLE = 'Homexa - Vacation Rentals and Verified Stays in India';

export const getSiteOrigin = () => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  const configured = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SITE_URL) || '';
  return configured.replace(/\/+$/, '') || DEFAULT_SITE_URL;
};

export const toAbsoluteUrl = (pathOrUrl = '') => {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin = getSiteOrigin();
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

export const buildOrganizationWebsiteJsonLd = () => {
  const origin = getSiteOrigin();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: SITE_CONTACT.brandName,
        url: `${origin}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${origin}/assets/logo.png`,
        },
        email: SITE_CONTACT.email,
        telephone: SITE_CONTACT.phone,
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
          telephone: SITE_CONTACT.phone,
          email: SITE_CONTACT.email,
          contactType: 'customer service',
          areaServed: 'IN',
          availableLanguage: ['en', 'hi'],
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: `${origin}/`,
        name: SITE_CONTACT.brandName,
        publisher: { '@id': `${origin}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/properties?search={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
};

export const buildServicesJsonLd = () => {
  const origin = getSiteOrigin();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${origin}/services#webpage`,
    name: 'Services, Stay Collections & Hosting Pricing | Homexa',
    url: `${origin}/services`,
    isPartOf: { '@id': `${origin}/#website` },
    about: {
      '@type': 'Service',
      name: 'Verified Stay Booking & Property Hosting',
      provider: { '@id': `${origin}/#organization` },
      areaServed: { '@type': 'Country', name: 'India' },
    },
  };
};

export const buildMapJsonLd = () => {
  const origin = getSiteOrigin();
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${origin}/map#collection`,
    name: 'Interactive Stay Map Across India | Homexa',
    url: `${origin}/map`,
    isPartOf: { '@id': `${origin}/#website` },
  };
};

export const buildPropertyJsonLd = (property) => {
  if (!property?._id) return null;
  const origin = getSiteOrigin();
  const url = `${origin}/properties/${property._id}`;
  const images = (property.images || [])
    .map((img) => toAbsoluteUrl(typeof img === 'string' ? img : img?.url))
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
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs,
      },
    ],
  };
};
