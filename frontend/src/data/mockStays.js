// Local fallback stays data for Homexa (uses fast local .webp assets so offline/cold-start never triggers external CDN failures)
export const RANDOM_STAYS = [
  {
    _id: "stay-goa-01",
    propertyName: "Beachfront Villa with Private Pool",
    title: "Beachfront Villa with Private Pool",
    description: "Wake up to panoramic views of the Arabian Sea in this luxury 3-bedroom villa. Featuring a private infinity pool, direct beach access, sun loungers, and an open-concept kitchen.",
    address: {
      area: "Candolim Beach Road",
      city: "Goa",
      state: "Goa",
      postalCode: "403515",
      country: "India"
    },
    location: {
      address: "Candolim Beach Road",
      city: "Goa",
      state: "Goa",
      country: "India",
      coordinates: { lat: 15.5175, lng: 73.7628 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 8,
    maxGuests: 8,
    bedrooms: 3,
    beds: 4,
    bathrooms: 3,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "Swimming Pool", icon: "pool" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "TV", icon: "tv" },
      { name: "Washing Machine", icon: "local_laundry_service" }
    ],
    images: [
      { url: "/assets/hero-goa-villa.webp" },
      { url: "/assets/property2.webp" },
      { url: "/assets/kerala-backwater-villa.webp" }
    ],
    rating: { average: 4.9, count: 128 },
    currentBookings: []
  },
  {
    _id: "stay-manali-02",
    propertyName: "Himalayan Cedar Pine Cabin",
    title: "Himalayan Cedar Pine Cabin",
    description: "Escape to this serene wooden cabin perched amidst deodar forests. Features a cozy fireplace, wooden balconies with breathtaking views of snowcapped Himalayan peaks.",
    address: {
      area: "Old Manali Road",
      city: "Manali",
      state: "Himachal Pradesh",
      postalCode: "175131",
      country: "India"
    },
    location: {
      address: "Old Manali Road",
      city: "Manali",
      state: "Himachal Pradesh",
      country: "India",
      coordinates: { lat: 32.2396, lng: 77.1887 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 4,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 1,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "TV", icon: "tv" }
    ],
    images: [
      { url: "/assets/services-manali-chalet.webp" },
      { url: "/assets/notfound-cabin.webp" },
      { url: "/assets/property2.webp" }
    ],
    rating: { average: 4.8, count: 94 },
    currentBookings: []
  },
  {
    _id: "stay-mumbai-03",
    propertyName: "Luxury Sea-View Apartment in Bandra",
    title: "Luxury Sea-View Apartment in Bandra",
    description: "Sleek, high-floor luxury apartment facing the Arabian Sea along Carter Road. Modern minimalist interiors, superfast fiber broadband, rooftop gym and pool access.",
    address: {
      area: "Carter Road, Bandra West",
      city: "Mumbai",
      state: "Maharashtra",
      postalCode: "400050",
      country: "India"
    },
    location: {
      address: "Carter Road, Bandra West",
      city: "Mumbai",
      state: "Maharashtra",
      country: "India",
      coordinates: { lat: 19.0596, lng: 72.8295 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "flat",
    roomType: "Entire Home",
    maximumGuest: 4,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "Swimming Pool", icon: "pool" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "TV", icon: "tv" },
      { name: "Washing Machine", icon: "local_laundry_service" },
      { name: "Free Parking", icon: "local_parking" }
    ],
    images: [
      { url: "/assets/property2.webp" },
      { url: "/assets/hero-goa-villa.webp" }
    ],
    rating: { average: 4.7, count: 210 },
    currentBookings: []
  },
  {
    _id: "stay-jaipur-04",
    propertyName: "Heritage Haveli in Pink City",
    title: "Heritage Haveli in Pink City",
    description: "Step into 200 years of royal Rajasthani heritage. Handcrafted fresco ceilings, jharokha balconies, fragrant central courtyard, and rooftop dining with views of Nahargarh Fort.",
    address: {
      area: "Johari Bazaar, Old City",
      city: "Jaipur",
      state: "Rajasthan",
      postalCode: "302003",
      country: "India"
    },
    location: {
      address: "Johari Bazaar, Old City",
      city: "Jaipur",
      state: "Rajasthan",
      country: "India",
      coordinates: { lat: 26.9124, lng: 75.7873 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "hotel",
    roomType: "Room",
    maximumGuest: 6,
    maxGuests: 6,
    bedrooms: 3,
    beds: 3,
    bathrooms: 3,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "TV", icon: "tv" },
      { name: "Free Parking", icon: "local_parking" }
    ],
    images: [
      { url: "/assets/about-jaipur-courtyard.webp" },
      { url: "/assets/property2.webp" }
    ],
    rating: { average: 4.9, count: 168 },
    currentBookings: []
  },
  {
    _id: "stay-srinagar-05",
    propertyName: "Classic Shikara Houseboat on Dal Lake",
    title: "Classic Shikara Houseboat on Dal Lake",
    description: "Carved Kashmiri walnut wood houseboat anchored on tranquil Dal Lake waters. Includes private Shikara transfers, traditional Wazwan dinner, and snow-dusted mountain views.",
    address: {
      area: "Boulevard Road, Dal Lake",
      city: "Srinagar",
      state: "Jammu & Kashmir",
      postalCode: "190001",
      country: "India"
    },
    location: {
      address: "Boulevard Road, Dal Lake",
      city: "Srinagar",
      state: "Jammu & Kashmir",
      country: "India",
      coordinates: { lat: 34.0837, lng: 74.7973 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "guest-house",
    roomType: "Entire Home",
    maximumGuest: 6,
    maxGuests: 6,
    bedrooms: 3,
    beds: 3,
    bathrooms: 2,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "TV", icon: "tv" }
    ],
    images: [
      { url: "/assets/kerala-backwater-villa.webp" },
      { url: "/assets/notfound-cabin.webp" }
    ],
    rating: { average: 4.8, count: 112 },
    currentBookings: []
  },
  {
    _id: "stay-munnar-06",
    propertyName: "Mist & Tea Plantation Estate Cottage",
    title: "Mist & Tea Plantation Estate Cottage",
    description: "Colonial-style stone cottage nestled inside emerald green tea plantations of Munnar. Enjoy fresh estate tea, birdsong, fireplace warmth, and walking trails.",
    address: {
      area: "Kannan Devan Hills",
      city: "Munnar",
      state: "Kerala",
      postalCode: "685612",
      country: "India"
    },
    location: {
      address: "Kannan Devan Hills",
      city: "Munnar",
      state: "Kerala",
      country: "India",
      coordinates: { lat: 10.0889, lng: 77.0595 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 4,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "TV", icon: "tv" }
    ],
    images: [
      { url: "/assets/notfound-cabin.webp" },
      { url: "/assets/services-manali-chalet.webp" }
    ],
    rating: { average: 4.9, count: 135 },
    currentBookings: []
  },
  {
    _id: "stay-udaipur-07",
    propertyName: "Lakefront Palace Villa on Pichola",
    title: "Lakefront Palace Villa on Pichola",
    description: "Ultra-luxury modern lakefront villa on Lake Pichola with private infinity pool merging into the lake waters. Includes butler service, rooftop cocktail terrace, and sunset views.",
    address: {
      area: "Ambamata, Lake Pichola",
      city: "Udaipur",
      state: "Rajasthan",
      postalCode: "313001",
      country: "India"
    },
    location: {
      address: "Ambamata, Lake Pichola",
      city: "Udaipur",
      state: "Rajasthan",
      country: "India",
      coordinates: { lat: 24.5854, lng: 73.6801 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 8,
    maxGuests: 8,
    bedrooms: 4,
    beds: 5,
    bathrooms: 4,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Swimming Pool", icon: "pool" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "TV", icon: "tv" },
      { name: "Washing Machine", icon: "local_laundry_service" }
    ],
    images: [
      { url: "/assets/about-jaipur-courtyard.webp" },
      { url: "/assets/hero-goa-villa.webp" }
    ],
    rating: { average: 5.0, count: 52 },
    currentBookings: []
  },
  {
    _id: "stay-wayanad-08",
    propertyName: "Rainforest Bamboo Treehouse",
    title: "Rainforest Bamboo Treehouse",
    description: "Perched 45 feet above ground amidst tropical rainforest canopy. Eco-friendly architecture with natural bamboo interiors, open-air shower, and wildlife sounds.",
    address: {
      area: "Vythiri Rainforest",
      city: "Wayanad",
      state: "Kerala",
      postalCode: "673576",
      country: "India"
    },
    location: {
      address: "Vythiri Rainforest",
      city: "Wayanad",
      state: "Kerala",
      country: "India",
      coordinates: { lat: 11.5394, lng: 76.0383 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "guest-house",
    roomType: "Entire Home",
    maximumGuest: 2,
    maxGuests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Free Parking", icon: "local_parking" }
    ],
    images: [
      { url: "/assets/kerala-backwater-villa.webp" },
      { url: "/assets/notfound-cabin.webp" }
    ],
    rating: { average: 4.8, count: 88 },
    currentBookings: []
  },
  {
    _id: "stay-delhi-09",
    propertyName: "Sunlit Studio in Central Delhi",
    title: "Sunlit Studio in Central Delhi",
    description: "Chic and modern studio apartment steps away from Connaught Place and Shivaji Stadium metro. Perfect for digital nomads, couples, and travelers wanting central access.",
    address: {
      area: "Barakhamba Road, Connaught Place",
      city: "New Delhi",
      state: "Delhi",
      postalCode: "110001",
      country: "India"
    },
    location: {
      address: "Barakhamba Road, Connaught Place",
      city: "New Delhi",
      state: "Delhi",
      country: "India",
      coordinates: { lat: 28.6315, lng: 77.2167 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "flat",
    roomType: "Room",
    maximumGuest: 2,
    maxGuests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "TV", icon: "tv" },
      { name: "Washing Machine", icon: "local_laundry_service" }
    ],
    images: [
      { url: "/assets/property2.webp" },
      { url: "/assets/about-jaipur-courtyard.webp" }
    ],
    rating: { average: 4.5, count: 280 },
    currentBookings: []
  },
  {
    _id: "stay-bangalore-10",
    propertyName: "Garden Villa in Indiranagar",
    title: "Garden Villa in Indiranagar",
    description: "Quiet and spacious 3BHK independent home with blooming bougainvillea gardens. Steps away from Indiranagar's cafes, breweries, and boutique shops.",
    address: {
      area: "Indiranagar 100 Feet Road",
      city: "Bangalore",
      state: "Karnataka",
      postalCode: "560038",
      country: "India"
    },
    location: {
      address: "Indiranagar 100 Feet Road",
      city: "Bangalore",
      state: "Karnataka",
      country: "India",
      coordinates: { lat: 12.9716, lng: 77.6412 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 6,
    maxGuests: 6,
    bedrooms: 3,
    beds: 4,
    bathrooms: 3,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "TV", icon: "tv" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "Washing Machine", icon: "local_laundry_service" }
    ],
    images: [
      { url: "/assets/property2.webp" },
      { url: "/assets/kerala-backwater-villa.webp" }
    ],
    rating: { average: 4.8, count: 140 },
    currentBookings: []
  },
  {
    _id: "stay-pondicherry-11",
    propertyName: "French Quarter Seaside Villa",
    title: "French Quarter Seaside Villa",
    description: "Sunlit pastel yellow French colonial villa just 150m from Promenade Beach. Features high ceilings, louvered shutter windows, courtyard with frangipani trees.",
    address: {
      area: "White Town, French Quarter",
      city: "Pondicherry",
      state: "Puducherry",
      postalCode: "605001",
      country: "India"
    },
    location: {
      address: "White Town, French Quarter",
      city: "Pondicherry",
      state: "Puducherry",
      country: "India",
      coordinates: { lat: 11.9416, lng: 79.8083 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "hotel",
    roomType: "Entire Home",
    maximumGuest: 4,
    maxGuests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Air Conditioning", icon: "ac_unit" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "Free Parking", icon: "local_parking" },
      { name: "TV", icon: "tv" }
    ],
    images: [
      { url: "/assets/hero-goa-villa.webp" },
      { url: "/assets/about-jaipur-courtyard.webp" }
    ],
    rating: { average: 4.7, count: 96 },
    currentBookings: []
  },
  {
    _id: "stay-shimla-12",
    propertyName: "Colonial Chalet with Fireplace",
    title: "Colonial Chalet with Fireplace",
    description: "Classic British colonial chalet near the Ridge with warm pinewood walls, crackling fireplace, panoramic sunrise vistas, and private outdoor tea deck.",
    address: {
      area: "Near The Ridge, Mall Road",
      city: "Shimla",
      state: "Himachal Pradesh",
      postalCode: "171001",
      country: "India"
    },
    location: {
      address: "Near The Ridge, Mall Road",
      city: "Shimla",
      state: "Himachal Pradesh",
      country: "India",
      coordinates: { lat: 31.1048, lng: 77.1734 }
    },
    price: 500,
    priceUnit: "night",
    propertyType: "house",
    roomType: "Entire Home",
    maximumGuest: 5,
    maxGuests: 5,
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    amenities: [
      { name: "Wi-Fi", icon: "wifi" },
      { name: "Kitchen", icon: "kitchen" },
      { name: "TV", icon: "tv" },
      { name: "Free Parking", icon: "local_parking" }
    ],
    images: [
      { url: "/assets/services-manali-chalet.webp" },
      { url: "/assets/notfound-cabin.webp" }
    ],
    rating: { average: 4.8, count: 83 },
    currentBookings: []
  }
];

export default RANDOM_STAYS;
