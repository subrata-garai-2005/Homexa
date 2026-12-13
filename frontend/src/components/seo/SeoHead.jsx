import { useEffect } from 'react';
import { DEFAULT_HOME_TITLE, SITE_NAME, toAbsoluteUrl } from '../../utils/seo';

const DEFAULT_DESCRIPTION =
  'Book verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.';

/**
 * Upsert a single <meta> tag in document.head and remove any duplicate matches
 * (prevents React 19 head hoisting from duplicating SSR/static index.html tags).
 */
const upsertMetaTag = (attrName, attrValue, content) => {
  if (typeof document === 'undefined' || !document.head) return;
  const selector = `meta[${attrName}="${attrValue}"]`;
  const matches = Array.from(document.head.querySelectorAll(selector));
  if (!content) {
    matches.forEach((node) => node.remove());
    return;
  }
  const el = matches[0] || document.createElement('meta');
  el.setAttribute(attrName, attrValue);
  el.setAttribute('content', content);
  if (!matches[0]) {
    document.head.appendChild(el);
  }
  for (let i = 1; i < matches.length; i++) {
    matches[i].remove();
  }
};

/**
 * Upsert a single <link rel="canonical"> tag and remove any duplicates.
 */
const upsertCanonicalLink = (href) => {
  if (typeof document === 'undefined' || !document.head) return;
  const matches = Array.from(document.head.querySelectorAll('link[rel="canonical"]'));
  if (!href) {
    matches.forEach((node) => node.remove());
    return;
  }
  const el = matches[0] || document.createElement('link');
  el.setAttribute('rel', 'canonical');
  el.setAttribute('href', href);
  if (!matches[0]) {
    document.head.appendChild(el);
  }
  for (let i = 1; i < matches.length; i++) {
    matches[i].remove();
  }
};

const SeoHead = ({
  title,
  description = DEFAULT_DESCRIPTION,
  canonicalPath = '/',
  image = '/assets/og-cover.jpg',
  type = 'website',
  noindex = false,
  jsonLd = null,
}) => {
  const fullTitle = title
    ? (title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`)
    : DEFAULT_HOME_TITLE;
  const canonicalUrl = toAbsoluteUrl(canonicalPath);
  const imageUrl = toAbsoluteUrl(image);
  const robotsValue = noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = fullTitle;

    // Remove any stray duplicate <title> tags left over in <head>
    const titles = Array.from(document.head.querySelectorAll('title'));
    for (let i = 1; i < titles.length; i++) {
      titles[i].remove();
    }

    upsertMetaTag('name', 'description', description);
    upsertMetaTag('name', 'robots', robotsValue);
    upsertCanonicalLink(canonicalUrl);

    upsertMetaTag('property', 'og:site_name', SITE_NAME);
    upsertMetaTag('property', 'og:type', type);
    upsertMetaTag('property', 'og:title', fullTitle);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', imageUrl);

    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', fullTitle);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', imageUrl);
  }, [fullTitle, description, robotsValue, canonicalUrl, type, imageUrl]);

  useEffect(() => {
    const id = 'homexa-jsonld';
    const existing = document.getElementById(id);
    if (!jsonLdSerialized) {
      existing?.remove();
      return;
    }
    const script = existing || document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    script.textContent = jsonLdSerialized;
    if (!existing) {
      document.head.appendChild(script);
    }
    return () => {
      document.getElementById(id)?.remove();
    };
  }, [jsonLdSerialized]);

  return null;
};

export default SeoHead;
