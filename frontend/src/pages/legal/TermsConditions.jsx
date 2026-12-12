import { Link } from 'react-router-dom';
import { SITE_CONTACT } from '../../data/siteInfo';
import SeoHead from '../../components/seo/SeoHead';

const clauses = [
  {
    title: '1. Platform scope and eligibility',
    body: [
      'Homexa operates an online stay discovery and booking platform connecting guests with independent hosts across India. You must provide accurate registration details and be legally capable of entering into binding agreements to create an account or reserve a property.',
      'You are responsible for safeguarding your login credentials and notifying support immediately of any unauthorized account activity.'
    ]
  },
  {
    title: '2. Bookings, pricing, and Razorpay checkout',
    body: [
      'All nightly rates, cleaning fees, service fees, taxes, and total reservation amounts are displayed in Indian Rupees (INR) prior to payment confirmation.',
      'Dates are locked upon payment verification. Unpaid pending reservations automatically expire after 30 minutes so calendars remain accurate for other travelers.'
    ]
  },
  {
    title: '3. Guest responsibilities and house rules',
    body: [
      'Guests must respect maximum occupancy limits, check-in/check-out timings, and property-specific house rules listed on each stay page.',
      'Any damage, unauthorized events, or violation of local laws may result in booking termination without refund and account suspension.'
    ]
  },
  {
    title: '4. Host obligations',
    body: [
      'Hosts must provide truthful descriptions, accurate coordinates, verified photos, and maintain calendar availability for confirmed reservations.',
      'Homexa reserves the right to pause or remove listings that misrepresent property conditions, pricing, or safety standards.'
    ]
  },
  {
    title: '5. Cancellations, modifications, and liability',
    body: [
      'All booking cancellations and refunds are governed by our Refund and Cancellation Policy. Homexa is not liable for indirect losses, travel disruptions outside our control, or force majeure events.',
      'These terms are governed by the laws of India, with disputes subject to applicable jurisdiction in West Bengal, India.'
    ]
  }
];

const TermsConditions = () => {
  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Terms and Conditions"
        description="Review the terms governing stay bookings, guest responsibilities, host obligations, and INR payments on Homexa."
        canonicalPath="/terms"
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        <div>
          <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-2">Legal</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            Terms and Conditions
          </h1>
          <p className="mt-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            Effective date: December 12, 2026 • Rules governing use of {SITE_CONTACT.brandName}.
          </p>
        </div>

        <div className="card p-6 sm:p-8 space-y-8">
          {clauses.map((clause) => (
            <section key={clause.title} className="space-y-2.5">
              <h2 className="font-display text-lg font-medium text-[#1f1b16] dark:text-[#efe9de]">
                {clause.title}
              </h2>
              {clause.body.map((para, i) => (
                <p key={i} className="text-sm text-[#5e554a] dark:text-[#aaa398] leading-relaxed">
                  {para}
                </p>
              ))}
            </section>
          ))}

          <section className="pt-6 border-t border-[#1f1b16]/10 dark:border-[#efe9de]/10 space-y-2 text-sm text-[#5e554a] dark:text-[#aaa398]">
            <h2 className="font-display text-base font-medium text-[#1f1b16] dark:text-[#efe9de]">
              Support &amp; legal notices
            </h2>
            <p>Email: <a href={`mailto:${SITE_CONTACT.email}`} className="text-[#1f1b16] dark:text-[#efe9de] underline hover:text-primary-600">{SITE_CONTACT.email}</a></p>
            <p>Phone: <a href={`tel:${SITE_CONTACT.phone}`} className="text-[#1f1b16] dark:text-[#efe9de] tabular-nums hover:text-primary-600">{SITE_CONTACT.phone}</a></p>
            <p>Office address: {SITE_CONTACT.address}</p>
            <p>Support hours: {SITE_CONTACT.supportHours}</p>
          </section>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-[#5e554a] dark:text-[#aaa398]">
          <Link to="/privacy-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Privacy Policy</Link>
          <Link to="/refund-policy" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Refund and Cancellation Policy</Link>
          <Link to="/contact" className="hover:text-[#1f1b16] dark:hover:text-[#efe9de] underline">Contact Us</Link>
        </div>
      </div>
    </div>
  );
};

export default TermsConditions;
