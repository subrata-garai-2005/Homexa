export const STAY_IMAGES = [
  '/assets/stays/goa-infinity-villa.webp',
  '/assets/stays/manali-cedar-cabin.webp',
  '/assets/stays/mumbai-sea-penthouse.jpg',
  '/assets/stays/jaipur-heritage-haveli.jpg',
  '/assets/stays/srinagar-dal-houseboat.jpg',
  '/assets/stays/udaipur-lake-villa.jpg',
  '/assets/stays/kerala-backwater-villa.webp',
  '/assets/stays/wayanad-bamboo-treehouse.jpg',
  '/assets/stays/bangalore-garden-home.jpg',
  '/assets/stays/jodhpur-sandstone-courtyard.webp'
];

export const LOCAL_MEDIA = {
  heroGoa: '/assets/stays/goa-infinity-villa.webp',
  aboutJaipur: '/assets/stays/jaipur-heritage-haveli.jpg',
  servicesManali: '/assets/stays/manali-cedar-cabin.webp',
  keralaBackwater: '/assets/stays/kerala-backwater-villa.webp',
  notFoundCabin: '/assets/notfound-cabin.webp',
  defaultStay: '/assets/stays/bangalore-garden-home.jpg',
  logo: '/assets/logo.png',
  ogCover: '/assets/og-cover.jpg'
};

const FALLBACK_POOL = STAY_IMAGES;

export const getFallbackImageByKey = (key = '') => {
  const str = String(key || '');
  if (!str) return LOCAL_MEDIA.defaultStay;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_POOL[hash % FALLBACK_POOL.length];
};

export const getPropertyImageUrl = (property, index = 0) => {
  const raw = property?.images?.[index]?.url || property?.images?.[index];
  if (typeof raw === 'string' && raw.trim()) return raw;
  return getFallbackImageByKey(property?._id || property?.title || index);
};

export const handleImageFallback = (fallbackSrc = LOCAL_MEDIA.defaultStay) => (e) => {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === '1') return;
  img.dataset.fallbackApplied = '1';
  img.src = fallbackSrc;
};

export const getAvatarDataUri = (name = 'User') => {
  const cleaned = String(name || 'User').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const rawInitials = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase();
  const initials = rawInitials.replace(/[^A-Z0-9]/g, '') || 'U';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#1f1b16"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#efe9de" font-family="system-ui,-apple-system,sans-serif" font-size="34" font-weight="500">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
