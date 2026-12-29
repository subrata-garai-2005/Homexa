import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dns from 'dns';
import User from './src/models/User.js';
import Property from './src/models/Property.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });
dns.setServers(['1.1.1.1', '8.8.8.8']);

const seedProperties = async () => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    console.error('❌ Refusing to run seed script in production without ALLOW_PROD_SEED=true.');
    process.exit(1);
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ MongoDB Connected for seeding');

    // Use an existing host or admin account (no demo users are created automatically)
    const targetEmail = (process.env.SEED_HOST_EMAIL || '').trim().toLowerCase();
    const hostQuery = targetEmail
      ? { email: targetEmail }
      : { $or: [{ role: { $in: ['host', 'admin'] } }, { isHost: true }] };
    const host = await User.findOne(hostQuery).sort({ createdAt: 1 });

    if (!host) {
      console.error(
        targetEmail
          ? `❌ No user found with SEED_HOST_EMAIL=${targetEmail}. Register the account first.`
          : '❌ No existing host or admin user found. Register a host account or run seedAdmin.js first (or set SEED_HOST_EMAIL).'
      );
      await mongoose.disconnect();
      process.exit(1);
    }

    if (host.role === 'guest' && !host.isHost) {
      console.error(`❌ User ${host.email} is a guest. Upgrade them to host or admin before seeding listings.`);
      await mongoose.disconnect();
      process.exit(1);
    }

    console.log(`👤 Using host: ${host.name} (${host.email})`);
    const useCatalog = process.argv.includes('--catalog');
    const catalogPath = path.join(__dirname, 'src', 'data', 'uploaded-catalog.json');

    let properties = [
      {
        title: 'Candolim Infinity Pool Beach Villa',
        description: 'Wake up to panoramic views of the Arabian Sea in this luxury 3-bedroom coastal villa featuring a private infinity pool, shaded teak verandah, sun loungers, and direct beach access.',
        location: { address: 'Candolim Beach Road', city: 'Goa', state: 'Goa', country: 'India', zipCode: '403515', coordinates: { lat: 15.5175, lng: 73.7628 }, geo: { type: 'Point', coordinates: [73.7628, 15.5175] } },
        price: 8500, priceUnit: 'night', propertyType: 'villa',
        amenities: ['wifi', 'pool', 'kitchen', 'ac', 'parking', 'beach_access', 'bbq'],
        bedrooms: 3, beds: 4, bathrooms: 3, maxGuests: 8,
        images: [{ url: '/assets/stays/goa-infinity-villa.webp' }],
        rating: { average: 4.9, count: 128 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Himalayan Cedar Pine Chalet',
        description: 'Warm cedar-wood living room framed by floor-to-ceiling windows looking out over misty pine ridges in Old Manali, complete with a crackling stone fireplace and private balcony.',
        location: { address: 'Old Manali Road', city: 'Manali', state: 'Himachal Pradesh', country: 'India', zipCode: '175131', coordinates: { lat: 32.2396, lng: 77.1887 }, geo: { type: 'Point', coordinates: [77.1887, 32.2396] } },
        price: 5400, priceUnit: 'night', propertyType: 'cabin',
        amenities: ['fireplace', 'kitchen', 'heating', 'wifi', 'parking'],
        bedrooms: 2, beds: 2, bathrooms: 2, maxGuests: 4,
        images: [{ url: '/assets/stays/manali-cedar-cabin.webp' }],
        rating: { average: 4.8, count: 94 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Bandra Sea-View Sunset Penthouse',
        description: 'Minimalist high-floor penthouse facing the Arabian Sea along Carter Road with full-height glazing, oatmeal linen lounging, and fast fiber Wi-Fi.',
        location: { address: 'Carter Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', country: 'India', zipCode: '400050', coordinates: { lat: 19.0596, lng: 72.8295 }, geo: { type: 'Point', coordinates: [72.8295, 19.0596] } },
        price: 11200, priceUnit: 'night', propertyType: 'apartment',
        amenities: ['wifi', 'gym', 'elevator', 'ac', 'tv', 'workspace', 'parking'],
        bedrooms: 2, beds: 2, bathrooms: 2, maxGuests: 4,
        images: [{ url: '/assets/stays/mumbai-sea-penthouse.jpg' }],
        rating: { average: 4.8, count: 176 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Royal Pink City Heritage Haveli',
        description: 'Restored Rajasthani haveli featuring carved sandstone arches, an octagonal courtyard fountain, hanging brass lanterns, and blooming bougainvillea. Breakfast included.',
        location: { address: 'Johari Bazaar, Old City', city: 'Jaipur', state: 'Rajasthan', country: 'India', zipCode: '302003', coordinates: { lat: 26.9124, lng: 75.7873 }, geo: { type: 'Point', coordinates: [75.7873, 26.9124] } },
        price: 7800, priceUnit: 'night', propertyType: 'unique',
        amenities: ['wifi', 'breakfast', 'ac', 'tv', 'parking'],
        bedrooms: 4, beds: 5, bathrooms: 4, maxGuests: 8,
        images: [{ url: '/assets/stays/jaipur-heritage-haveli.jpg' }],
        rating: { average: 4.9, count: 162 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Walnut-Wood Suite Houseboat on Dal Lake',
        description: 'Hand-carved Kashmiri walnut houseboat suite with khatamband ceilings and latticed lake windows overlooking calm waters and misty Himalayan peaks.',
        location: { address: 'Boulevard Road, Dal Lake', city: 'Srinagar', state: 'Jammu & Kashmir', country: 'India', zipCode: '190001', coordinates: { lat: 34.0837, lng: 74.7973 }, geo: { type: 'Point', coordinates: [74.7973, 34.0837] } },
        price: 6200, priceUnit: 'night', propertyType: 'unique',
        amenities: ['wifi', 'heating', 'breakfast', 'kitchen'],
        bedrooms: 3, beds: 3, bathrooms: 2, maxGuests: 6,
        images: [{ url: '/assets/stays/srinagar-dal-houseboat.jpg' }],
        rating: { average: 4.9, count: 112 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Lake Pichola Marble Infinity Villa',
        description: 'Contemporary white marble lakeside retreat on Lake Pichola with a sunset infinity plunge pool reflecting Aravalli hills and royal palace silhouettes.',
        location: { address: 'Ambamata, Lake Pichola', city: 'Udaipur', state: 'Rajasthan', country: 'India', zipCode: '313001', coordinates: { lat: 24.5854, lng: 73.6801 }, geo: { type: 'Point', coordinates: [73.6801, 24.5854] } },
        price: 12500, priceUnit: 'night', propertyType: 'luxury',
        amenities: ['wifi', 'pool', 'kitchen', 'ac', 'parking', 'breakfast', 'tv'],
        bedrooms: 4, beds: 5, bathrooms: 4, maxGuests: 8,
        images: [{ url: '/assets/stays/udaipur-lake-villa.jpg' }],
        rating: { average: 5.0, count: 74 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Alleppey Backwater Heritage Residence',
        description: 'Traditional gabled Kerala timber-and-laterite home right beside calm palm-lined canals with a private wooden canoe jetty and lantern-lit verandah.',
        location: { address: 'Finishing Point, Punnamada', city: 'Alleppey', state: 'Kerala', country: 'India', zipCode: '688013', coordinates: { lat: 9.4981, lng: 76.3388 }, geo: { type: 'Point', coordinates: [76.3388, 9.4981] } },
        price: 6800, priceUnit: 'night', propertyType: 'countryside',
        amenities: ['wifi', 'kitchen', 'ac', 'parking', 'breakfast'],
        bedrooms: 3, beds: 3, bathrooms: 3, maxGuests: 6,
        images: [{ url: '/assets/stays/kerala-backwater-villa.webp' }],
        rating: { average: 4.9, count: 141 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Wayanad Rainforest Bamboo Treehouse',
        description: 'Elevated eco-luxury bamboo and timber treehouse perched among misty Western Ghats rainforest canopy with a cantilevered viewing deck.',
        location: { address: 'Vythiri Rainforest Estate', city: 'Wayanad', state: 'Kerala', country: 'India', zipCode: '673576', coordinates: { lat: 11.5394, lng: 76.0383 }, geo: { type: 'Point', coordinates: [76.0383, 11.5394] } },
        price: 5900, priceUnit: 'night', propertyType: 'unique',
        amenities: ['wifi', 'breakfast', 'parking'],
        bedrooms: 1, beds: 1, bathrooms: 1, maxGuests: 2,
        images: [{ url: '/assets/stays/wayanad-bamboo-treehouse.jpg' }],
        rating: { average: 4.8, count: 88 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Indiranagar Architectural Garden Residence',
        description: 'Spacious contemporary 4BHK villa featuring black-framed sliding glass doors opening onto a shaded courtyard lawn and warm slatted timber ceilings.',
        location: { address: '100 Feet Road, Indiranagar', city: 'Bangalore', state: 'Karnataka', country: 'India', zipCode: '560038', coordinates: { lat: 12.9716, lng: 77.6412 }, geo: { type: 'Point', coordinates: [77.6412, 12.9716] } },
        price: 7400, priceUnit: 'night', propertyType: 'house',
        amenities: ['wifi', 'kitchen', 'washer', 'dryer', 'ac', 'tv', 'parking', 'pets'],
        bedrooms: 4, beds: 4, bathrooms: 4, maxGuests: 8,
        images: [{ url: '/assets/stays/bangalore-garden-home.jpg' }],
        rating: { average: 4.8, count: 140 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      },
      {
        title: 'Jodhpur Sandstone Courtyard Villa',
        description: 'Serene carved sandstone courtyard suite lined with potted palms, artisanal linen loungers, and a tranquil central water feature in the Blue City.',
        location: { address: 'Old City, Near Stepwell Square', city: 'Jodhpur', state: 'Rajasthan', country: 'India', zipCode: '342001', coordinates: { lat: 26.2918, lng: 73.0168 }, geo: { type: 'Point', coordinates: [73.0168, 26.2918] } },
        price: 6900, priceUnit: 'night', propertyType: 'villa',
        amenities: ['wifi', 'ac', 'breakfast', 'tv', 'parking'],
        bedrooms: 3, beds: 3, bathrooms: 3, maxGuests: 6,
        images: [{ url: '/assets/stays/jodhpur-sandstone-courtyard.webp' }],
        rating: { average: 4.9, count: 96 }, host: host._id,
        approvalStatus: 'approved', isAvailable: true
      }
    ];

    if (useCatalog) {
      if (!fs.existsSync(catalogPath)) {
        console.error(`❌ --catalog requested but ${catalogPath} not found. Run image-pipeline.py and upload-catalog-imagekit.mjs first.`);
        await mongoose.disconnect();
        process.exit(1);
      }
      const uploadedCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
      const catalogItems = Array.isArray(uploadedCatalog.listings) ? uploadedCatalog.listings : [];
      const validCatalogProps = catalogItems
        .filter((item) => Array.isArray(item.images) && item.images.length > 0 && item.images.every((img) => /^https:\/\//i.test(img.url)))
        .map((item) => {
          const lat = Number(item.location?.coordinates?.lat) || 20.5937;
          const lng = Number(item.location?.coordinates?.lng) || 78.9629;
          return {
            title: item.title,
            description: item.description,
            location: {
              address: item.location.address,
              city: item.location.city,
              state: item.location.state,
              country: item.location.country || 'India',
              zipCode: item.location.zipCode || '',
              coordinates: { lat, lng },
              geo: { type: 'Point', coordinates: [lng, lat] }
            },
            price: Number(item.price),
            priceUnit: item.priceUnit || 'night',
            propertyType: item.category,
            amenities: item.amenities || [],
            bedrooms: Number(item.bedrooms) || 1,
            beds: Number(item.beds) || 1,
            bathrooms: Number(item.bathrooms) || 1,
            maxGuests: Number(item.maxGuests) || 2,
            images: item.images.map((img) => ({
              url: img.url,
              fileId: img.fileId,
              thumbnailUrl: img.thumbnailUrl || img.url
            })),
            rating: { average: 4.8, count: 0 },
            host: host._id,
            approvalStatus: 'approved',
            isAvailable: true
          };
        });
      console.log(`🌱 Checking and seeding ${validCatalogProps.length} ImageKit-hosted catalog listings (up to ${validCatalogProps.length * 5} WebP photos)...`);
      properties = validCatalogProps;
    } else {
      console.log('🌱 Checking and seeding 10 approved Homexa stays...');
    }

    const propertiesToInsert = [];
    for (const prop of properties) {
      const exists = await Property.findOne({ title: prop.title });
      if (!exists) {
        propertiesToInsert.push(prop);
      } else if (useCatalog && prop.images.length > (exists.images?.length || 0)) {
        exists.images = prop.images;
        await exists.save();
        console.log(`  ↻ Updated images for "${exists.title}" (${prop.images.length} photos)`);
      }
    }

    if (propertiesToInsert.length > 0) {
      const created = await Property.insertMany(propertiesToInsert);
      console.log(`\n🎉 Successfully seeded ${created.length} new properties!\n`);
      created.forEach((p, i) => {
        console.log(`  ${i + 1}. ${p.title} - ₹${p.price}/night (${p.location.city}) -> ${p.images[0].url}`);
      });
    } else {
      console.log(`\n✅ All ${properties.length} seed properties already exist in database.\n`);
    }

    await mongoose.disconnect();
    console.log('✅ Done! MongoDB disconnected.');
  } catch (error) {
    console.error('❌ Seeding failed:', error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
};

seedProperties();
