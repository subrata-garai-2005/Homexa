import { Link } from 'react-router-dom';
import { SITE_CONTACT } from '../../data/siteInfo';
import SeoHead from '../../components/seo/SeoHead';

const sections = [
  {
    title: '1. Information we collect',
    body: [
      'When you register or update your profile on Homexa, we collect your name, email address, optional phone number, biography, and profile avatar.',
      'When you create a stay listing, make a reservation, or send an inquiry through our contact form, we store property details, check-in/check-out dates, guest counts, booking pricing breakdowns, and support messages.',
      'For security and session continuity, Homexa sets an HttpOnly refresh token cookie and records basic request metadata such as IP address and browser user-agent.'
    ]
  },
  {
    title: '2. How we use your information',
    body: [
      'To authenticate your account, manage guest bookings and host calendars, and send reservation confirmations or password security alerts.',
      'To process payments securely in INR through Razorpay and reconcile webhook payment or refund confirmations.',
      'To respond to support tickets, prevent unauthorized access or token reuse, and generate aggregate platform metrics.'
    ]
  },
  {
    title: '3. Payments and third-party services',
    body: [
      'Online payments (UPI, QR code, cards, and net banking) are processed via Razorpay. Homexa does not store your card CVV, UPI PIN, or banking passwords.',
      'Property images uploaded by hosts are stored via ImageKit or configured media storage, and interactive maps render location pins using OpenStreetMap tiles.'
    ]
  },
  {
    title: '4. Cookies, local storage, and data retention',
    body: [
      'We use an HttpOnly cookie for refresh session rotation and browser storage for theme preference and non-sensitive session hints. Passwords are hashed using bcrypt before persistence and are never returned in API responses.',
      'You can revoke active sessions across all devices or update your notification preferences and profile information anytime from Profile & Settings.'
    ]
  },
  {
    title: '5. Your rights and contact',
    body: [
      'You may request access, correction, or deletion of your account data by contacting our support desk using the details below.'
    ]
  }
];

const PrivacyPolicy = () => {
  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Privacy Policy"
        description="Read how Homexa collects, protects, and uses account, booking, and Razorpay payment information."
        canonicalPath="/privacy-policy"
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        <div>
          <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-2">Legal</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            Privacy Policy
          </h1>
          <p className="mt-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            Effective date: December 12, 2026 • Applies to all guests, hosts, and visitors using {SITE_CONTACT.brandName}.
          </p>
        </div>

        <div className="card p-6 sm:p-8 space-y-8">
          {sections.map((section) => (
            <section key={section.title} className="space-y-2.5">
              <h2 className="font-display text-lg font-medium text-[#1f1b16] dark:text-[#efe9de]">
                {section.title}
              </h2>
              {section.body.map((para, i) => (
                <p key={i} className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
                  {para}
                </p>
              ))}
            </section>
          ))}

          <section className="pt-6 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            <h2 className="font-display text-base font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Privacy contact details
            </h2>
            <p>Email: <a href={`mailto:${SITE_CONTACT.email}`} className="text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">{SITE_CONTACT.email}</a></p>
            <p>Phone: <a href={`tel:${SITE_CONTACT.phone}`} className="text-[#1f1b16] dark:text-[#efe9de] tabular-nums hover:text-primary-600">{SITE_CONTACT.phone}</a></p>
            <p>Office address: {SITE_CONTACT.address}</p>
            <p>Support hours: {SITE_CONTACT.supportHours}</p>
          </section>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-[#5e554a] dark:text-[#aaa398]">
          <Link to="/terms" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Terms and Conditions</Link>
          <Link to="/refund-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Refund and Cancellation Policy</Link>
          <Link to="/contact" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Contact Us</Link>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
