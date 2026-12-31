import express from 'express';
import mongoose from 'mongoose';
import Property from '../models/Property.js';
import { ensureDBConnected } from '../config/db.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { escapeXml, getSiteUrl, STATIC_INDEXABLE_PATHS, toAbsoluteUrl } from '../utils/seo.js';

const router = express.Router();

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

router.get('/robots.txt', (req, res) => {
  const siteUrl = getSiteUrl(req);
  const body = [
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
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');

  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  return res.status(200).send(body);
});

router.get('/sitemap.xml', async (req, res) => {
  try {
    const siteUrl = getSiteUrl(req);
    const today = new Date().toISOString().split('T')[0];

    let properties = [];
    const isConnected =
      mongoose.connection.readyState === 1 || (await ensureDBConnected().catch(() => false));

    if (isConnected) {
      properties = await Property.find({
        isAvailable: true,
        $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
      })
        .select('_id images updatedAt createdAt')
        .sort({ updatedAt: -1 })
        .limit(45000)
        .lean();
    }

    const staticEntries = STATIC_INDEXABLE_PATHS.map(
      (routePath) => `  <url>
    <loc>${escapeXml(`${siteUrl}${routePath}`)}</loc>
    <lastmod>${today}</lastmod>
  </url>`
    ).join('\n');

    const propertyEntries = properties
      .map((prop) => {
        const lastmod = new Date(prop.updatedAt || prop.createdAt || Date.now())
          .toISOString()
          .split('T')[0];
        const firstImg =
          prop.images?.[0]?.url || (typeof prop.images?.[0] === 'string' ? prop.images[0] : '');
        const absImg = firstImg ? toAbsoluteUrl(firstImg, siteUrl) : '';
        const imageBlock = absImg
          ? `\n    <image:image>\n      <image:loc>${escapeXml(absImg)}</image:loc>\n    </image:image>`
          : '';
        return `  <url>
    <loc>${escapeXml(`${siteUrl}/properties/${prop._id}`)}</loc>
    <lastmod>${lastmod}</lastmod>${imageBlock}
  </url>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${staticEntries}${propertyEntries ? `\n${propertyEntries}` : ''}
</urlset>`;

    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(xml);
  } catch (err) {
    return res.status(500).set('Content-Type', 'text/plain').send('Failed to generate sitemap');
  }
});

router.get('/api/seo/property/:id', validateObjectId('id'), async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      const ok = await ensureDBConnected().catch(() => false);
      if (!ok) {
        return res.status(503).json({ success: false, message: 'Database unavailable' });
      }
    }
    const property = await Property.findOne({
      _id: req.params.id,
      isAvailable: true,
      $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
    })
      .select('_id title description price priceUnit propertyType location images rating updatedAt')
      .lean();

    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    return res.json({ success: true, property });
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to load property metadata' });
  }
});

export default router;
