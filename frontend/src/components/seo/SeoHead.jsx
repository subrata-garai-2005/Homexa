import { useEffect } from 'react';
import { SITE_NAME, toAbsoluteUrl } from '../../utils/seo';

const DEFAULT_DESCRIPTION =
  'Book verified coastal villas in Goa, heritage courtyards in Jaipur, cedar cabins in Manali, and Kerala backwater retreats with transparent INR pricing.';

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
    : `${SITE_NAME} - Vacation Rentals, Luxury Villas & Unique Stays Across India`;
  const canonicalUrl = toAbsoluteUrl(canonicalPath);
  const imageUrl = toAbsoluteUrl(image);
  const robotsValue = noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : '';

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

  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={robotsValue} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
      {imageUrl && <meta property="og:image" content={imageUrl} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {imageUrl && <meta name="twitter:image" content={imageUrl} />}
    </>
  );
};

export default SeoHead;
