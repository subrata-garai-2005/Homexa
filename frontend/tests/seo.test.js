import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOrganizationWebsiteJsonLd, buildPropertyJsonLd, toAbsoluteUrl } from '../src/utils/seo.js';

test('Frontend SEO helpers generate valid Organization/WebSite and Property JSON-LD without fake ratings', () => {
  assert.equal(toAbsoluteUrl('/about'), 'https://homexa-bqs.pages.dev/about');
  assert.equal(toAbsoluteUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp');

  const org = buildOrganizationWebsiteJsonLd();
  assert.equal(org['@context'], 'https://schema.org');
  assert.equal(org['@graph'][0]['@type'], 'Organization');
  assert.equal(org['@graph'][1]['@type'], 'WebSite');
  assert.match(org['@graph'][1].potentialAction.target, /\/properties\?search=/);

  const noReviewsSchema = buildPropertyJsonLd({
    _id: 'prop-1',
    title: 'Hilltop Cabin',
    description: 'Quiet pine cabin',
    price: 3200,
    location: { city: 'Manali', state: 'Himachal Pradesh', country: 'India' },
    rating: { average: 4.8, count: 0 },
  });
  assert.equal(noReviewsSchema['@graph'][0]['@type'], 'LodgingBusiness');
  assert.equal(noReviewsSchema['@graph'][0].aggregateRating, undefined);
  assert.equal(noReviewsSchema['@graph'][1]['@type'], 'BreadcrumbList');
  assert.equal(noReviewsSchema['@graph'][1].itemListElement.length, 4);
});
