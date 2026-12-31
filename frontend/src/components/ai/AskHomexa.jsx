import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { EASE_EDITORIAL } from '../../utils/motion';
import {
  FiX,
  FiSend,
  FiRotateCcw,
  FiMinus,
  FiZap,
  FiExternalLink,
  FiCompass,
  FiMessageSquare,
  FiMapPin,
  FiCalendar,
  FiUsers,
  FiDollarSign,
  FiClock,
  FiArrowLeft,
  FiCheckSquare,
  FiSquare,
  FiStar
} from 'react-icons/fi';
import api from '../../api/axios';
import { toast } from '../../utils/toast';
import { LOCAL_MEDIA, extractImageUrl, handleImageFallback } from '../../utils/media';

// Robot icon matching the user's design with cutout eyes and pixel smile
export const RobotIcon = ({ className = "w-6 h-6", color = "currentColor" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <mask id="homexa-robot-mask">
      <rect width="24" height="24" fill="white" />
      {/* Square/Pixel Cutout Eyes */}
      <rect x="7" y="10" width="3" height="3" rx="0.6" fill="black" />
      <rect x="14" y="10" width="3" height="3" rx="0.6" fill="black" />
      {/* Pixel Smile Cutouts */}
      <rect x="7.5" y="15" width="2" height="1.8" rx="0.4" fill="black" />
      <rect x="9.5" y="16.2" width="5" height="1.8" rx="0.4" fill="black" />
      <rect x="14.5" y="15" width="2" height="1.8" rx="0.4" fill="black" />
    </mask>

    <g mask="url(#homexa-robot-mask)" fill={color}>
      {/* Antenna */}
      <rect x="11" y="2" width="2" height="3.5" rx="0.8" />
      <circle cx="12" cy="2.5" r="1.6" />
      {/* Ears */}
      <rect x="2" y="10" width="2" height="4.5" rx="1" />
      <rect x="20" y="10" width="2" height="4.5" rx="1" />
      {/* Head */}
      <rect x="4" y="5.5" width="16" height="14" rx="3.5" />
    </g>
  </svg>
);

const INITIAL_MESSAGE = {
  id: 'welcome-1',
  role: 'assistant',
  content: `Hello, I am **Homexa**, your stay and travel concierge.\n\nAsk me to suggest verified homes, build a day-by-day itinerary, or explain Razorpay UPI checkout.`,
  quickReplies: [
    'Plan a trip',
    'Stays in Goa',
    'Cabins in Manali',
    'UPI & QR payments'
  ],
  timestamp: new Date()
};

let msgSequence = 0;
const generateMessageId = (role) => `${role}-${Date.now()}-${++msgSequence}`;

// Client-side fallback trip generator in case server is offline or loading
const generateClientTripPlan = ({
  destination = 'Goa',
  days = 3,
  travelers = '2 guests',
  interests = ['beach', 'food'],
  budget = 'Moderate'
}) => {
  const interestMap = {
    beach: ['Sunrise beach walk', 'Water sports & jet ski', 'Seafood shack lunch', 'Sunset cruise & beach cafe'],
    mountain: ['Scenic ridge trek', 'Pine forest trail', 'Mountain cafe breakfast', 'Stargazing campfire'],
    culture: ['Heritage fort tour', 'Local artisan market', 'Ancient temple visit', 'Traditional dance evening'],
    food: ['Street food tasting walk', 'Cooking class with local host', 'Hidden gems cafe tour', 'Regional thali dinner'],
    adventure: ['River rafting expedition', 'Zip-lining canyon tour', 'Offroad jeep safari', 'Paragliding flight']
  };

  const selectedInterests = interests && interests.length ? interests : ['culture', 'food'];
  let pool = [];
  selectedInterests.forEach(i => {
    if (interestMap[i]) pool = [...pool, ...interestMap[i]];
  });
  if (pool.length === 0) pool = ['City exploration', 'Local market walk', 'Scenic sunset point', 'Authentic dinner'];

  const numDays = Math.min(Math.max(parseInt(days) || 3, 2), 7);
  const itinerary = [];

  for (let d = 1; d <= numDays; d++) {
    const dayActivities = [
      {
        time: '09:30 AM',
        activity: pool[(d * 3) % pool.length] || 'Morning sightseeing',
        duration: '2 hours',
        cost: '₹500 - ₹1,200',
        tip: 'Arrive early to beat morning crowds'
      },
      {
        time: '02:00 PM',
        activity: pool[(d * 3 + 1) % pool.length] || 'Afternoon experience',
        duration: '2.5 hours',
        cost: '₹400 - ₹900',
        tip: 'Try the local street coolers or fresh coconut water'
      },
      {
        time: '06:00 PM',
        activity: pool[(d * 3 + 2) % pool.length] || 'Sunset & evening stroll',
        duration: '2 hours',
        cost: '₹600 - ₹1,500',
        tip: 'Great spot for evening photography and relaxing'
      }
    ];

    itinerary.push({
      day: d,
      theme: d === 1 ? 'Arrival & Gentle Exploration' : d === numDays ? 'Farewell & Cultural Highlights' : `Destination Discovery Day ${d}`,
      activities: dayActivities,
      staySuggestion: `Top-rated verified homestays & villas in ${destination}`,
      foodSuggestion: d % 2 === 0 ? 'Local family thali & regional street bites' : 'Beachfront/rooftop cafe with fresh seasonal cuisine'
    });
  }

  const budgetLabel = budget.includes('Budget') ? 'Budget - ₹3,000/day' : budget.includes('Luxury') ? 'Luxury - ₹12,000/day' : 'Moderate - ₹6,000/day';
  const dailyAccom = budget.includes('Luxury') ? 8000 : budget.includes('Budget') ? 2000 : 4200;

  return {
    destination: destination || 'Goa',
    duration: `${numDays} days`,
    travelers: travelers || '2 guests',
    budget: budgetLabel,
    overview: `A ${numDays}-day route for ${destination || 'your trip'} tailored for ${travelers}, focused on ${selectedInterests.join(', ')}. Balances local sights, regional food, and verified stays.`,
    itinerary,
    packingList: [
      'Comfortable walking footwear',
      'Sunscreen & UV sunglasses',
      'Power bank & charging cables',
      'Government photo ID & booking slips',
      'Light breathable outfits',
      'Reusable water flask'
    ],
    budgetBreakdown: {
      accommodation: `₹${(numDays * dailyAccom).toLocaleString('en-IN')}`,
      food: `₹${(numDays * 1600).toLocaleString('en-IN')}`,
      activities: `₹${(numDays * 2200).toLocaleString('en-IN')}`,
      transport: `₹${(numDays * 1100).toLocaleString('en-IN')}`,
      total: `₹${(numDays * (dailyAccom + 4900)).toLocaleString('en-IN')}`
    },
    localTips: [
      `Best time to explore outdoor sights in ${destination} is before 11:00 AM.`,
      'Book homestays early to secure properties with verified superhosts.',
      'Keep UPI apps handy (GPay, PhonePe, Paytm) — widely accepted at cafes & transport.',
      'Check local timings for night markets and museum entries.'
    ]
  };
};

// Client-side fallback intelligence in case backend is offline or loading
const getFallbackResponse = (query) => {
  const q = query.toLowerCase();

  if (q.includes('trip') || q.includes('plan') || q.includes('itinerary')) {
    const dest = q.includes('manali') ? 'Manali' : q.includes('jaipur') ? 'Jaipur' : q.includes('kerala') ? 'Kerala' : 'Goa';
    const plan = generateClientTripPlan({ destination: dest, days: 3 });
    return {
      content: `Prepared a **${plan.duration} itinerary for ${dest}**.\n\nReview the daily schedule, estimated costs, and packing checklist below, or adjust days and interests in the **Trip planner** tab.`,
      tripPlan: plan,
      quickReplies: [`View ${dest} stays`, 'Customize trip', 'Packing list', 'Budget details'],
      action: { label: `Customize ${dest} trip`, actionType: 'open_planner', destination: dest }
    };
  }

  if (q.includes('goa')) {
    return {
      content: `**Goa stays and neighbourhoods**\n\n• **North Goa (Anjuna, Vagator):** Cafes, coastal lanes, and contemporary villas.\n• **South Goa (Palolem, Colva):** Quieter beaches and private pool homes.`,
      quickReplies: ['Plan 3-day Goa trip', 'View Goa stays', 'Budget stays under ₹3000'],
      action: { label: 'Explore Goa stays', link: '/properties?city=Goa' }
    };
  }

  if (q.includes('manali') || q.includes('mountain') || q.includes('cabin') || q.includes('snow')) {
    return {
      content: `**Manali & mountain retreats**\n\nBrowse timber cottages and ridge cabins with indoor fireplaces, mountain views, and reliable workspace Wi-Fi.`,
      quickReplies: ['Plan Manali itinerary', 'View Manali stays', 'Cabins with fireplace'],
      action: { label: 'Browse Manali stays', link: '/properties?city=Manali' }
    };
  }

  if (q.includes('host') || q.includes('list') || q.includes('earn')) {
    return {
      content: `All stays on **Homexa** are curated and managed directly by our Admin team to ensure verified photos, pricing, and smooth check-ins.\n\nIf you own a property you would like featured on Homexa, reach out through our Contact page.`,
      quickReplies: ['Contact Homexa', 'Plan a trip', 'Browse stays'],
      action: { label: 'Contact Homexa', link: '/contact' }
    };
  }

  if (q.includes('pay') || q.includes('payment') || q.includes('upi') || q.includes('qr') || q.includes('card') || q.includes('refund') || q.includes('cancel')) {
    return {
      content: `**Payments & cancellation**\n\n• **Methods:** UPI (GPay, PhonePe, Paytm), QR code, cards, and net banking via Razorpay.\n• **Cancellation:** 90% refund 7+ days before check-in, 50% refund 2–6 days before check-in, and 100% refund if cancelled by the host.`,
      quickReplies: ['View my trips', 'Browse available stays'],
      action: { label: 'View my trips', link: '/bookings' }
    };
  }

  if (q.includes('budget') || q.includes('cheap') || q.includes('price') || q.includes('discount')) {
    return {
      content: `**Value stays in India**\n\n• Studios and cottages starting from ₹999/night\n• Filter by max nightly rate in the Stays catalog`,
      quickReplies: ['Stays under ₹2500', 'Budget beach stays'],
      action: { label: 'Browse stays under ₹3,000', link: '/properties?maxPrice=3000' }
    };
  }

  return {
    content: `Ask me to plan a multi-day itinerary, filter stays by city or budget, or explain UPI checkout.`,
    quickReplies: ['Plan a trip', 'Beachfront stays', 'Mountain cabins', 'UPI & QR payments']
  };
};

const interestOptions = [
  { id: 'beach', label: 'Beach' },
  { id: 'mountain', label: 'Mountain' },
  { id: 'culture', label: 'Culture' },
  { id: 'food', label: 'Food' },
  { id: 'adventure', label: 'Adventure' }
];

const AskHomexa = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'planner'
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);

  // Trip planner form state
  const [tripForm, setTripForm] = useState({
    destination: '',
    days: 3,
    travelers: '2 guests',
    interests: ['beach', 'food'],
    budget: 'Moderate - ₹6000/day'
  });
  const [plannerLoading, setPlannerLoading] = useState(false);
  const [currentPlan, setCurrentPlan] = useState(null);
  const [packedItems, setPackedItems] = useState({});

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages, activeTab]);

  // Global listener to trigger Ask Homexa and switch to planner from anywhere in the app
  useEffect(() => {
    const handleOpenHomexa = (e) => {
      setIsDismissed(false);
      setIsOpen(true);
      if (e.detail?.tab) {
        setActiveTab(e.detail.tab);
      }
      if (e.detail?.destination) {
        setTripForm(prev => ({ ...prev, destination: e.detail.destination }));
      }
    };

    window.addEventListener('open-homexa', handleOpenHomexa);
    return () => window.removeEventListener('open-homexa', handleOpenHomexa);
  }, []);

  const handleInterestToggle = (id) => {
    setTripForm(prev => ({
      ...prev,
      interests: prev.interests.includes(id)
        ? prev.interests.filter(i => i !== id)
        : [...prev.interests, id]
    }));
  };

  const handleGenerateTripPlan = async (e) => {
    if (e) e.preventDefault();
    if (!tripForm.destination.trim()) {
      toast.warning('Please enter a destination');
      return;
    }

    setPlannerLoading(true);
    try {
      const res = await api.post('/ai/trip-planner', tripForm);
      if (res.data && res.data.plan) {
        setCurrentPlan(res.data.plan);
      } else {
        throw new Error('No plan in response');
      }
    } catch (plannerErr) {
      console.warn('AI trip planner using client fallback:', plannerErr?.message);
      // Fallback generator
      const fallbackPlan = generateClientTripPlan({
        destination: tripForm.destination,
        days: tripForm.days,
        travelers: tripForm.travelers,
        interests: tripForm.interests,
        budget: tripForm.budget
      });
      setCurrentPlan(fallbackPlan);
    } finally {
      setPlannerLoading(false);
    }
  };

  const handleSendMessage = async (textToSend) => {
    const text = (textToSend || inputValue).trim();
    if (!text || loading) return;

    // Check if user specifically requested to switch to planner or plan trip
    if (text.toLowerCase() === 'plan a trip') {
      setActiveTab('planner');
      setInputValue('');
      return;
    }

    const userMessage = {
      id: generateMessageId('user'),
      role: 'user',
      content: text,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setLoading(true);

    try {
      const response = await api.post('/ai/chat', {
        message: text,
        history: messages.slice(-4).map(m => ({ role: m.role, content: m.content }))
      });

      if (response.data && response.data.reply) {
        const assistantMessage = {
          id: generateMessageId('bot'),
          role: 'assistant',
          content: response.data.reply,
          quickReplies: response.data.quickReplies || [],
          suggestedProperties: response.data.suggestedProperties || [],
          tripPlan: response.data.tripPlan || null,
          action: response.data.action || null,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);

        // If a trip plan was generated, sync with planner state too
        if (response.data.tripPlan) {
          setCurrentPlan(response.data.tripPlan);
        }
      } else {
        throw new Error('No reply from server');
      }
    } catch (chatErr) {
      console.warn('AI chat using client fallback:', chatErr?.message);
      // Graceful fallback to client knowledge
      const fallback = getFallbackResponse(text);
      const assistantMessage = {
        id: generateMessageId('bot'),
        role: 'assistant',
        content: fallback.content,
        quickReplies: fallback.quickReplies || [],
        tripPlan: fallback.tripPlan || null,
        action: fallback.action || null,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, assistantMessage]);

      if (fallback.tripPlan) {
        setCurrentPlan(fallback.tripPlan);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetChat = () => {
    setMessages([INITIAL_MESSAGE]);
  };

  const handleActionClick = (action) => {
    if (!action) return;

    if (action.actionType === 'open_planner' || action.link === '/trip-planner') {
      setActiveTab('planner');
      if (action.destination) {
        setTripForm(prev => ({
          ...prev,
          destination: action.destination,
          days: action.days || prev.days
        }));
      }
      return;
    }

    if (action.link && typeof action.link === 'string') {
      const target = action.link.trim();
      setIsOpen(false);
      if (target.startsWith('/') && !target.startsWith('//')) {
        navigate(target);
        return;
      }
      try {
        const parsed = new URL(target, window.location.origin);
        if (parsed.protocol === 'https:' && parsed.origin === window.location.origin) {
          window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
        }
      } catch {
        // Ignore malformed or disallowed action links
      }
    }
  };

  const togglePackingCheck = (item) => {
    setPackedItems(prev => ({ ...prev, [item]: !prev[item] }));
  };

  const openPlanInChat = (plan) => {
    setActiveTab('chat');
    handleSendMessage(`Tell me more about the itinerary for ${plan.destination}. Any local secrets or best cafes?`);
  };

  return (
    <>
      {/* Floating Widget Container in Bottom Right */}
      <div className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end select-none">
        
        {/* Chat / Planner Window Dialog */}
        <AnimatePresence>
          {isOpen && (
            <m.div
              role="dialog"
              aria-label="Homexa AI Concierge"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
              className="origin-bottom-right w-[calc(100vw-2rem)] sm:w-[420px] md:w-[460px] h-[560px] max-h-[82vh] bg-[#fdfbf7] dark:bg-[#1c1a18] rounded-2xl shadow-large border border-[#1f1b16]/10 dark:border-[#efe9de]/10 flex flex-col overflow-hidden mb-3"
            >
            {/* Header */}
            <div className="bg-[#181614] p-4 text-white border-b border-stone-800 shrink-0">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-2xl bg-primary-500/15 flex items-center justify-center border border-white/15">
                    <RobotIcon className="w-6 h-6 text-white" />
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-400 border-2 border-[#181614] rounded-full"></span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-[15px] leading-tight">Homexa</h3>
                      <span className="text-[11px] bg-[#262421] text-[#d6cfc3] px-2 py-0.5 rounded font-medium">Concierge</span>
                    </div>
                    <p className="text-[12px] text-stone-300 leading-tight">Travel &amp; Stays Assistant</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {activeTab === 'chat' && (
                    <button
                      type="button"
                      onClick={handleResetChat}
                      title="Reset conversation"
                      aria-label="Reset conversation"
                      className="p-2 hover:bg-white/15 rounded-full transition-colors text-stone-300 hover:text-white cursor-pointer"
                    >
                      <FiRotateCcw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Minimize"
                    aria-label="Minimize concierge"
                    className="p-2 hover:bg-white/15 rounded-full transition-colors text-stone-300 hover:text-white cursor-pointer"
                  >
                    <FiMinus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close"
                    aria-label="Close concierge"
                    className="p-2 hover:bg-white/15 rounded-full transition-colors text-stone-300 hover:text-white cursor-pointer"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mode Tabs Switcher */}
              <div className="flex items-center bg-white/10 p-1 rounded-[10px] border border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'chat'
                      ? 'bg-[#efe9de] text-[#1f1b16]'
                      : 'text-[#d6cfc3] hover:text-white hover:bg-white/10'
                  }`}
                >
                  <FiMessageSquare className="w-3.5 h-3.5" />
                  Chat concierge
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('planner')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'planner'
                      ? 'bg-[#efe9de] text-[#1f1b16]'
                      : 'text-[#d6cfc3] hover:text-white hover:bg-white/10'
                  }`}
                >
                  <FiZap className={`w-3.5 h-3.5 ${activeTab === 'planner' ? 'text-primary-500' : 'text-amber-300'}`} />
                  Trip planner
                </button>
              </div>
            </div>

            {/* TAB 1: CHAT CONCIERGE */}
            {activeTab === 'chat' && (
              <>
                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4 bg-stone-50/70 dark:bg-gray-950/60">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-start gap-2 max-w-[90%]">
                        {msg.role === 'assistant' && (
                          <div className="w-7 h-7 rounded-xl bg-stone-900 dark:bg-stone-800 text-white flex items-center justify-center shrink-0 mt-0.5 border border-stone-700">
                            <RobotIcon className="w-4 h-4 text-white" />
                          </div>
                        )}

                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                            msg.role === 'user'
                              ? 'bg-primary-500 text-white rounded-tr-none font-medium'
                              : 'bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 text-gray-800 dark:text-gray-100 rounded-tl-none'
                          }`}
                        >
                          <div className="whitespace-pre-line">
                            {msg.content.split('\n').map((line, i) => {
                              const formattedLine = line.split(/(\*\*.*?\*\*)/).map((segment, j) => {
                                if (segment.startsWith('**') && segment.endsWith('**')) {
                                  return <strong key={j} className="font-semibold text-gray-900 dark:text-white">{segment.slice(2, -2)}</strong>;
                                }
                                return segment;
                              });
                              return <div key={i} className={line === '' ? 'h-2' : ''}>{formattedLine}</div>;
                            })}
                          </div>

                          {/* Inline Trip Plan Preview Card in Chat */}
                          {msg.tripPlan && (
                            <div className="mt-3 p-3.5 rounded-2xl bg-stone-50 dark:bg-gray-900 border border-stone-200 dark:border-gray-700">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-1.5">
                                  <FiCompass className="w-3.5 h-3.5 text-primary-500 shrink-0" />
                                  <h4 className="font-medium text-xs text-[#1f1b16] dark:text-[#efe9de]">
                                    {msg.tripPlan.destination} • {msg.tripPlan.duration}
                                  </h4>
                                </div>
                                <span className="text-[11px] bg-[#1f1b16] dark:bg-[#262421] text-[#efe9de] px-2 py-0.5 rounded font-medium">
                                  {msg.tripPlan.budget}
                                </span>
                              </div>

                              <p className="text-[11px] text-[#5e554a] dark:text-[#aaa398] leading-relaxed mb-3 line-clamp-2">
                                {msg.tripPlan.overview}
                              </p>

                              {/* Daily highlights preview */}
                              <div className="space-y-1.5 mb-3">
                                {msg.tripPlan.itinerary?.slice(0, 3).map((day) => (
                                  <div key={day.day} className="flex items-center gap-2 text-[11px] text-[#1f1b16] dark:text-[#efe9de] bg-[#fdfbf7] dark:bg-[#1c1a18] p-1.5 rounded-lg border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                                    <span className="font-medium text-primary-600 dark:text-primary-400 w-5 tabular-nums">D{day.day}</span>
                                    <span className="truncate flex-1">{day.theme}</span>
                                  </div>
                                ))}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentPlan(msg.tripPlan);
                                  setActiveTab('planner');
                                }}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-medium transition-colors cursor-pointer"
                              >
                                <FiZap className="w-3.5 h-3.5" />
                                View full itinerary
                              </button>
                            </div>
                          )}

                          {/* Attached Suggested Properties */}
                          {msg.suggestedProperties && msg.suggestedProperties.length > 0 && (
                            <div className="mt-3 space-y-2 pt-2 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                              <p className="text-xs font-medium text-[#7b7266] dark:text-[#8a847a]">Recommended stays</p>
                              <div className="grid gap-2">
                                {msg.suggestedProperties.map((prop) => (
                                  <button
                                    key={prop.id}
                                    type="button"
                                    onClick={() => handleActionClick({ link: `/properties/${prop.id}` })}
                                    className="w-full text-left flex items-center gap-3 p-2 rounded-xl bg-stone-50 dark:bg-gray-900 hover:bg-stone-100 dark:hover:bg-gray-700/70 border border-stone-200/80 dark:border-gray-700 hover:border-primary-300 dark:hover:border-primary-600 cursor-pointer transition-colors group"
                                  >
                                    <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-[#efe9df] dark:bg-[#262421]">
                                      <img
                                        src={extractImageUrl(prop.image, LOCAL_MEDIA.defaultStay, { width: 240, quality: 74 })}
                                        onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                                        alt={`${prop.title || 'Stay'}${prop.city ? ` in ${prop.city}` : ''} — recommended stay`}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-cover img-zoom"
                                      />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-medium text-[#1f1b16] dark:text-[#efe9de] truncate group-hover:text-primary-600 dark:group-hover:text-primary-400">{prop.title}</p>
                                      <p className="text-[11px] text-[#7b7266] dark:text-[#8a847a] flex items-center gap-1">{prop.city} · <FiStar className="w-3 h-3 text-amber-500 fill-amber-500" /> {prop.rating}</p>
                                      <p className="text-xs font-medium text-primary-600 dark:text-primary-400 tabular-nums">₹{prop.price?.toLocaleString('en-IN')}<span className="text-[11px] font-normal text-[#7b7266] dark:text-[#8a847a]">/night</span></p>
                                    </div>
                                    <FiExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-primary-500 shrink-0" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Direct Call to Action button */}
                          {msg.action && (
                            <button
                              type="button"
                              onClick={() => handleActionClick(msg.action)}
                              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-stone-100 dark:bg-gray-900 hover:bg-stone-200 dark:hover:bg-gray-700 text-stone-900 dark:text-white text-xs font-semibold border border-stone-200 dark:border-gray-700 transition-colors cursor-pointer"
                            >
                              <FiCompass className="w-3.5 h-3.5 text-primary-500" />
                              {msg.action.label}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick Replies chips */}
                      {msg.quickReplies && msg.quickReplies.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5 ml-9 max-w-[85%]">
                          {msg.quickReplies.map((reply, index) => (
                            <button
                              key={index}
                              type="button"
                              onClick={() => handleSendMessage(reply)}
                              className="text-xs bg-[#fdfbf7] dark:bg-[#262421] hover:bg-[#efe9df] dark:hover:bg-[#312e2a] text-[#5e554a] dark:text-[#aaa398] hover:text-[#1f1b16] dark:hover:text-[#efe9de] font-medium px-3 py-1.5 rounded-lg border border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors cursor-pointer"
                            >
                              {reply}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Thinking Indicator */}
                  {loading && (
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[#161513] dark:bg-[#262421] text-[#efe9de] flex items-center justify-center border border-[#efe9de]/10">
                        <RobotIcon className="w-4 h-4 text-[#efe9de]" />
                      </div>
                      <div className="bg-[#fdfbf7] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 rounded-xl rounded-tl-none px-3.5 py-2 text-xs text-[#5e554a] dark:text-[#aaa398]">
                        Thinking…
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Footer */}
                <div className="p-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 shrink-0">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendMessage();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="Ask about stays, routes, or budget"
                      aria-label="Message Homexa Concierge"
                      className="flex-1 bg-[#f7f4ee] dark:bg-[#262421] text-[#1f1b16] dark:text-[#efe9de] placeholder-[#7b7266] dark:placeholder-[#8a847a] text-sm px-3.5 py-2.5 rounded-[10px] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-colors"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={!inputValue.trim() || loading}
                      className="w-10 h-10 rounded-[10px] bg-primary-500 hover:bg-primary-600 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors active:scale-[0.98] shrink-0 cursor-pointer"
                    >
                      <FiSend className="w-4 h-4" />
                    </button>
                  </form>
                  <div className="flex items-center justify-center gap-1 mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                    <FiZap className="w-3 h-3 text-primary-500" />
                    <span>Homexa Travel Concierge</span>
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: AI TRIP PLANNER IN HOMEXA */}
            {activeTab === 'planner' && (
              <div className="flex-1 overflow-y-auto overscroll-contain bg-stone-50/70 dark:bg-gray-950/60 flex flex-col">
                {!currentPlan ? (
                  /* Form View inside Homexa */
                  <div className="p-4 space-y-4">
                    <div className="bg-white dark:bg-gray-900 border border-stone-200 dark:border-gray-800 rounded-xl p-3.5 text-center">
                      <div className="inline-flex items-center gap-1.5 text-primary-600 dark:text-primary-400 font-medium text-xs mb-1">
                        <FiCompass className="w-3.5 h-3.5" /> Trip planner
                      </div>
                      <h4 className="font-medium text-gray-900 dark:text-white text-sm">Plan a custom itinerary</h4>
                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">Choose a destination and preferences for a day-wise schedule.</p>
                    </div>

                    <form onSubmit={handleGenerateTripPlan} className="space-y-3.5">
                      {/* Destination */}
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                          <FiMapPin className="w-3.5 h-3.5 text-primary-500" /> Destination *
                        </label>
                        <input
                          type="text"
                          required
                          value={tripForm.destination}
                          onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })}
                          placeholder="e.g. Goa, Manali, Jaipur, Kerala"
                          className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-colors shadow-2xs"
                        />
                        {/* Quick destination suggestion chips */}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {['Goa', 'Manali', 'Jaipur', 'Kerala', 'Udaipur', 'Ooty'].map((city) => (
                            <button
                              key={city}
                              type="button"
                              onClick={() => setTripForm({ ...tripForm, destination: city })}
                              className={`text-[11px] px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                                tripForm.destination.toLowerCase() === city.toLowerCase()
                                  ? 'bg-[#1f1b16] dark:bg-[#efe9de] text-[#efe9de] dark:text-[#161513] border-[#1f1b16] dark:border-[#efe9de]'
                                  : 'bg-[#fdfbf7] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] border-[#1f1b16]/10 dark:border-[#efe9de]/10 hover:border-[#1f1b16]/25 dark:hover:border-[#efe9de]/25'
                              }`}
                            >
                              {city}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Days & Travelers */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                            <FiCalendar className="w-3.5 h-3.5 text-primary-500" /> Days
                          </label>
                          <select
                            value={tripForm.days}
                            onChange={(e) => setTripForm({ ...tripForm, days: Number(e.target.value) })}
                            className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-xs sm:text-sm px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 focus:border-primary-500 outline-none shadow-2xs cursor-pointer"
                          >
                            <option value={2}>2 Days</option>
                            <option value={3}>3 Days</option>
                            <option value={4}>4 Days</option>
                            <option value={5}>5 Days</option>
                            <option value={7}>7 Days</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                            <FiUsers className="w-3.5 h-3.5 text-primary-500" /> Travelers
                          </label>
                          <select
                            value={tripForm.travelers}
                            onChange={(e) => setTripForm({ ...tripForm, travelers: e.target.value })}
                            className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-xs sm:text-sm px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 focus:border-primary-500 outline-none shadow-2xs cursor-pointer"
                          >
                            <option value="Solo">Solo Traveler</option>
                            <option value="2 guests">2 Guests (Couple/Friends)</option>
                            <option value="Family (4)">Family (4 guests)</option>
                            <option value="Group (6+)">Group (6+ guests)</option>
                          </select>
                        </div>
                      </div>

                      {/* Interests */}
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5 block">
                          Travel Interests
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {interestOptions.map((opt) => {
                            const isSelected = tripForm.interests.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleInterestToggle(opt.id)}
                                className={`text-xs px-2.5 py-1.5 rounded-xl border flex items-center gap-1 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-gray-900 dark:border-white shadow-2xs'
                                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                                }`}
                              >
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Budget */}
                      <div>
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1">
                          <FiDollarSign className="w-3.5 h-3.5 text-primary-500" /> Daily Budget
                        </label>
                        <select
                          value={tripForm.budget}
                          onChange={(e) => setTripForm({ ...tripForm, budget: e.target.value })}
                          className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-xs sm:text-sm px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 focus:border-primary-500 outline-none shadow-2xs cursor-pointer"
                        >
                          <option value="Budget - ₹3000/day">Budget • ~₹3,000 / day</option>
                          <option value="Moderate - ₹6000/day">Moderate • ~₹6,000 / day</option>
                          <option value="Luxury - ₹12000/day">Luxury • ~₹12,000 / day</option>
                        </select>
                      </div>

                      {/* Submit */}
                      <button
                        type="submit"
                        disabled={plannerLoading}
                        className="w-full py-2.5 px-4 rounded-[10px] text-white font-medium text-xs sm:text-sm bg-primary-500 hover:bg-primary-600 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {plannerLoading ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                            <span>Building itinerary...</span>
                          </>
                        ) : (
                          <>
                            <FiZap className="w-4 h-4" />
                            <span>Generate itinerary</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                ) : (
                  /* Plan Output View inside Homexa */
                  <div className="p-4 space-y-4">
                    {/* Top Action Bar */}
                    <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-700">
                      <button
                        type="button"
                        onClick={() => setCurrentPlan(null)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                      >
                        <FiArrowLeft className="w-3.5 h-3.5" /> Back to Planner Form
                      </button>
                      <button
                        type="button"
                        onClick={() => openPlanInChat(currentPlan)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 cursor-pointer"
                      >
                        <FiMessageSquare className="w-3.5 h-3.5" /> Ask in Chat
                      </button>
                    </div>

                    {/* Header Card */}
                    <div className="p-4 rounded-xl bg-[#161513] text-[#efe9de] border border-[#efe9de]/10">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3 className="font-display font-medium text-base leading-tight">
                          {currentPlan.destination} • {currentPlan.duration}
                        </h3>
                        <span className="text-[11px] bg-white/10 px-2 py-0.5 rounded font-medium">
                          {currentPlan.travelers}
                        </span>
                      </div>
                      <p className="text-[#aaa398] text-xs leading-relaxed mb-3">
                        {currentPlan.overview}
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-[11px] bg-white/10 px-2.5 py-1 rounded font-medium">
                        <FiDollarSign className="w-3 h-3 text-amber-300" /> {currentPlan.budget}
                      </div>
                    </div>

                    {/* Day by Day Cards */}
                    <div className="space-y-3">
                      <h4 className="font-medium text-xs text-[#7b7266] dark:text-[#8a847a]">Day-by-day itinerary</h4>
                      {currentPlan.itinerary?.map((day) => (
                        <div key={day.day} className="bg-[#fdfbf7] dark:bg-[#262421] rounded-xl p-3.5 border border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-[#1f1b16] dark:bg-[#161513] text-[#efe9de] flex items-center justify-center font-medium text-xs shrink-0 tabular-nums">
                              D{day.day}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h5 className="font-medium text-xs text-[#1f1b16] dark:text-[#efe9de] truncate">Day {day.day}: {day.theme}</h5>
                              <p className="text-[11px] text-[#5e554a] dark:text-[#aaa398] truncate">{day.foodSuggestion}</p>
                            </div>
                          </div>

                          {/* Activities */}
                          <div className="space-y-2 pt-2 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                            {day.activities?.map((act, i) => (
                              <div key={i} className="flex gap-2.5 p-2 rounded-lg bg-[#f7f4ee] dark:bg-[#1c1a18] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 text-xs">
                                <span className="text-[11px] font-medium text-[#5e554a] dark:text-[#aaa398] bg-[#fdfbf7] dark:bg-[#262421] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 px-1.5 py-0.5 rounded h-fit shrink-0 tabular-nums">
                                  {act.time}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-[#1f1b16] dark:text-[#efe9de] text-xs">{act.activity}</p>
                                  <p className="text-[11px] text-[#7b7266] dark:text-[#8a847a] mt-0.5 flex items-center gap-1.5">
                                    <FiClock className="w-3 h-3" />
                                    <span>{act.duration}</span>
                                    <span>·</span>
                                    <span>{act.cost}</span>
                                  </p>
                                  {act.tip && (
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">{act.tip}</p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="text-[11px] text-[#5e554a] dark:text-[#aaa398] bg-[#efe9df]/60 dark:bg-[#1c1a18] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 p-2 rounded-lg">
                            Stay note: {day.staySuggestion}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Budget Breakdown */}
                    {currentPlan.budgetBreakdown && (
                      <div className="bg-[#fdfbf7] dark:bg-[#262421] rounded-xl p-3.5 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                        <h4 className="font-medium text-xs text-[#1f1b16] dark:text-[#efe9de] mb-2 flex items-center gap-1.5">
                          <FiDollarSign className="w-3.5 h-3.5 text-primary-500" /> Estimated budget
                        </h4>
                        <div className="space-y-1.5 text-xs">
                          {Object.entries(currentPlan.budgetBreakdown).map(([k, v]) => (
                            <div key={k} className="flex justify-between items-center text-[#5e554a] dark:text-[#aaa398]">
                              <span className="capitalize">{k}</span>
                              <span className={`font-medium tabular-nums ${k === 'total' ? 'text-primary-600 dark:text-primary-400' : 'text-[#1f1b16] dark:text-[#efe9de]'}`}>{v}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Packing Checklist */}
                    {currentPlan.packingList && currentPlan.packingList.length > 0 && (
                      <div className="bg-[#fdfbf7] dark:bg-[#262421] rounded-xl p-3.5 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                        <h4 className="font-medium text-xs text-[#1f1b16] dark:text-[#efe9de] mb-2 flex items-center gap-1.5">
                          <FiCheckSquare className="w-3.5 h-3.5 text-primary-500" /> Packing list
                        </h4>
                        <div className="space-y-1.5">
                          {currentPlan.packingList.map((item, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => togglePackingCheck(item)}
                              className="w-full flex items-center gap-2 text-left text-xs text-[#5e554a] dark:text-[#aaa398] p-1 rounded-lg hover:bg-[#efe9df]/60 dark:hover:bg-[#1c1a18] transition-colors cursor-pointer"
                            >
                              {packedItems[item] ? (
                                <FiCheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <FiSquare className="w-4 h-4 text-[#7b7266] shrink-0" />
                              )}
                              <span className={packedItems[item] ? 'line-through text-[#7b7266]' : ''}>{item}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Local Tips */}
                    {currentPlan.localTips && currentPlan.localTips.length > 0 && (
                      <div className="bg-[#fdfbf7] dark:bg-[#262421] rounded-xl p-3.5 border border-[#1f1b16]/10 dark:border-[#efe9de]/10">
                        <h4 className="font-medium text-xs text-[#1f1b16] dark:text-[#efe9de] mb-2 flex items-center gap-1.5">
                          <FiCompass className="w-3.5 h-3.5 text-primary-500" /> Local tips
                        </h4>
                        <ul className="space-y-1.5 text-xs text-[#5e554a] dark:text-[#aaa398]">
                          {currentPlan.localTips.map((tip, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-primary-500">·</span>
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Bottom CTA Buttons */}
                    <div className="pt-2 space-y-2">
                      <button
                        type="button"
                        onClick={() => handleActionClick({ link: `/properties?city=${encodeURIComponent(currentPlan.destination || '')}` })}
                        className="w-full py-2.5 px-4 rounded-lg text-white font-medium text-xs bg-primary-500 hover:bg-primary-600 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <FiCompass className="w-3.5 h-3.5" />
                        Explore stays in {currentPlan.destination}
                      </button>

                      <button
                        type="button"
                        onClick={() => openPlanInChat(currentPlan)}
                        className="w-full py-2.5 px-4 rounded-lg text-[#1f1b16] dark:text-[#efe9de] font-medium text-xs bg-[#fdfbf7] dark:bg-[#262421] hover:bg-[#efe9df] dark:hover:bg-[#312e2a] border border-[#1f1b16]/10 dark:border-[#efe9de]/10 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <FiMessageSquare className="w-3.5 h-3.5" />
                        Discuss this trip in chat
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            </m.div>
          )}
        </AnimatePresence>

        {/* Ask Homexa Pill Button */}
        {!isDismissed ? (
          <div className="relative group">
            <button
              type="button"
              onClick={() => setIsOpen(prev => !prev)}
              aria-label="Ask Homexa"
              className="relative flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#161513] hover:bg-[#262421] dark:bg-[#262421] dark:hover:bg-[#312e2a] text-[#efe9de] font-medium text-sm shadow-large border border-[#efe9de]/15 transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
            >
              <RobotIcon className="w-4 h-4 text-primary-400 shrink-0" />
              <span>Ask Homexa</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsDismissed(true);
              }}
              title="Dismiss"
              aria-label="Dismiss Ask Homexa button"
              className="absolute -top-2 -right-1.5 w-5 h-5 rounded-full bg-[#161513] text-[#efe9de] border border-[#efe9de]/20 flex items-center justify-center hover:bg-[#262421] transition-colors z-10 cursor-pointer"
            >
              <FiX className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIsDismissed(false);
              setIsOpen(true);
            }}
            title="Open Homexa concierge"
            aria-label="Open Homexa concierge"
            className="w-11 h-11 rounded-xl bg-[#161513] hover:bg-[#262421] dark:bg-[#262421] dark:hover:bg-[#312e2a] text-[#efe9de] flex items-center justify-center shadow-large border border-[#efe9de]/15 transition-colors duration-150 cursor-pointer relative"
          >
            <RobotIcon className="w-5 h-5 text-white" />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 border-2 border-[#fdfbf7] dark:border-[#161513] rounded-full"></span>
          </button>
        )}
      </div>
    </>
  );
};

export default AskHomexa;
