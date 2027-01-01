import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMapJsonLd,
  buildOrganizationWebsiteJsonLd,
  buildPropertyJsonLd,
  buildServicesJsonLd,
  formatPropertyLocation,
  toAbsoluteUrl,
  truncateMetaDescription,
} from '../src/utils/seo.js';

test('Frontend SEO helpers generate valid Organization/WebSite and Property JSON-LD without fake ratings', () => {
  assert.equal(toAbsoluteUrl('/about'), 'https://homexa.subratadev.workers.dev/about');
  assert.equal(toAbsoluteUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp');

  assert.equal(formatPropertyLocation('Goa', 'Goa'), 'Goa');
  assert.equal(formatPropertyLocation('Manali', 'Himachal Pradesh'), 'Manali, Himachal Pradesh');

  const truncated = truncateMetaDescription(
    'This is a deliberately long description about a scenic mountain cabin in Manali with cedar interiors and high-speed wifi for remote work across the valley',
    80
  );
  assert.equal(truncated.length <= 80, true);
  assert.match(truncated, /…$/);

  const org = buildOrganizationWebsiteJsonLd();
  assert.equal(org['@context'], 'https://schema.org');
  assert.equal(org['@graph'][0]['@type'], 'Organization');
  assert.equal(org['@graph'][1]['@type'], 'WebSite');
  assert.match(org['@graph'][1].potentialAction.target, /\/properties\?search=/);

  assert.equal(buildServicesJsonLd()['@type'], 'WebPage');
  assert.equal(buildMapJsonLd()['@type'], 'CollectionPage');

  const noReviewsSchema = buildPropertyJsonLd({
    _id: 'prop-1',
    title: 'Hilltop Cabin',
    description: 'Quiet pine cabin',
    price: 3200,
    location: { city: 'Manali', state: 'Himachal Pradesh', country: 'India' },
    rating: { average: 4.8, count: 0 },
  });
  assert.equal(noReviewsSchema['@graph'][0]['@type'], 'LodgingBusiness');
  assert.equal(noReviewsSchema['@graph'][0].address.addressCountry, 'IN');
  assert.equal(noReviewsSchema['@graph'][0].makesOffer.priceCurrency, 'INR');
  assert.equal(noReviewsSchema['@graph'][0].makesOffer.price, 3200);
  assert.equal(noReviewsSchema['@graph'][0].aggregateRating, undefined);
  assert.equal(noReviewsSchema['@graph'][1]['@type'], 'BreadcrumbList');
  assert.equal(noReviewsSchema['@graph'][1].itemListElement.length, 4);
});
