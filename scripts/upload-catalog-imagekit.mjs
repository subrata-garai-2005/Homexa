import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT, 'backend', '.env') });

import { uploadToImageKit } from '../backend/src/config/imagekit.js';

const CATALOG_PATH = path.join(ROOT, 'scripts', 'property-image-catalog.json');
const STAGING_DIR = path.resolve(process.argv[2] || path.join(ROOT, 'staging', 'stays'));
const OUTPUT_PATH = path.join(ROOT, 'backend', 'src', 'data', 'uploaded-catalog.json');

const main = async () => {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const existing = fs.existsSync(OUTPUT_PATH)
    ? JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'))
    : { listings: [] };

  const existingBySlug = new Map(existing.listings.map((item) => [item.slug, item]));
  const outputListings = [];
  let uploadedCount = 0;
  let reusedCount = 0;
  let missingCount = 0;

  for (const listing of catalog.listings) {
    const prev = existingBySlug.get(listing.slug);
    const prevByFile = new Map((prev?.images || []).map((img) => [img.fileName, img]));
    const images = [];

    for (const photo of listing.photos) {
      const prior = prevByFile.get(photo.fileName);
      if (prior?.url && /^https:\/\//i.test(prior.url) && prior.fileId) {
        images.push(prior);
        reusedCount += 1;
        continue;
      }

      const localPath = path.join(STAGING_DIR, listing.category, listing.slug, photo.fileName);
      if (!fs.existsSync(localPath)) {
        console.warn(`[MISSING] ${listing.category}/${listing.slug}/${photo.fileName}`);
        missingCount += 1;
        continue;
      }

      const buffer = fs.readFileSync(localPath);
      const result = await uploadToImageKit(
        { buffer },
        photo.fileName,
        `/homexa/properties/${listing.category}/${listing.slug}`,
        { tags: ['homexa', 'property', listing.category] }
      );

      images.push({
        fileName: photo.fileName,
        alt: photo.alt,
        url: result.url,
        fileId: result.fileId,
        thumbnailUrl: result.thumbnailUrl || result.url
      });
      uploadedCount += 1;
      console.log(`[UPLOADED] ${listing.category}/${listing.slug}/${photo.fileName} -> ${result.url}`);
    }

    outputListings.push({
      ...listing,
      images
    });
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(
    OUTPUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalListings: outputListings.length,
        totalImages: outputListings.reduce((sum, l) => sum + l.images.length, 0),
        listings: outputListings
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(
    `\nDone! Uploaded: ${uploadedCount} | Reused: ${reusedCount} | Missing: ${missingCount}\nManifest saved to: ${OUTPUT_PATH}`
  );
};

main().catch((err) => {
  console.error('Upload failed:', err.message);
  process.exit(1);
});
