import { useState } from 'react';
import { useSelector } from 'react-redux';
import api from '../api/axios';
import { toast } from '../utils/toast';
import { LOCAL_MEDIA, handleImageFallback } from '../utils/media';
import { SITE_CONTACT } from '../data/siteInfo';
import SeoHead from '../components/seo/SeoHead';
import { getSiteOrigin } from '../utils/seo';
import { FiMail, FiPhone, FiMapPin, FiClock, FiSend, FiCheckCircle } from 'react-icons/fi';

const Contact = () => {
  const { user } = useSelector(s => s.auth);
  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    subject: '',
    message: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.message.trim().length < 10) {
      toast.warning('Please enter at least 10 characters in your message');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/contact', form);
      setTicketId(res.data.ticketId || 'RECEIVED');
      toast.success('Message sent to Homexa support');
      setForm(prev => ({ ...prev, subject: '', message: '' }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to send message right now');
    } finally {
      setSubmitting(false);
    }
  };

  const origin = getSiteOrigin();

  return (
    <div className="min-h-screen transition-colors">
      <SeoHead
        title="Contact Homexa Support & Hospitality Desk"
        description="Get in touch with Homexa for group villa bookings, host onboarding, or Razorpay payment and refund support."
        canonicalPath="/contact"
        image={LOCAL_MEDIA.keralaBackwater}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: 'Contact Homexa',
          url: `${origin}/contact`,
          mainEntity: { '@id': `${origin}/#organization` },
        }}
      />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-medium text-primary-600 dark:text-primary-400 mb-2">Contact us</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-[#1f1b16] dark:text-[#efe9de]">
            Get in touch with Homexa
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-[#5e554a] dark:text-[#aaa398]">
            Questions about group villa bookings, host onboarding, or Razorpay settlements are answered within one business day.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Contact Details + Regional Photo */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="group rounded-2xl overflow-hidden border border-[#1f1b16]/10 dark:border-[#efe9de]/10 aspect-[16/10] bg-[#efe9df] dark:bg-[#1c1a18]">
              <img
                src={LOCAL_MEDIA.keralaBackwater}
                onError={handleImageFallback(LOCAL_MEDIA.defaultStay)}
                alt="Traditional Kerala timber waterfront cottage surrounded by palms"
                className="w-full h-full object-cover img-zoom"
              />
            </div>

            <div className="card divide-y divide-[#1f1b16]/10 dark:divide-[#efe9de]/10">
              <div className="p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center shrink-0">
                  <FiMail className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Email</p>
                  <a href={`mailto:${SITE_CONTACT.email}`} className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] hover:text-primary-600 dark:hover:text-primary-400 transition-colors break-all">
                    {SITE_CONTACT.email}
                  </a>
                </div>
              </div>

              <div className="p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center shrink-0">
                  <FiPhone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Phone</p>
                  <a href={`tel:${SITE_CONTACT.phone}`} className="text-sm font-medium text-[#1f1b16] dark:text-[#efe9de] tabular-nums hover:text-primary-600 dark:hover:text-primary-400 transition-colors">
                    {SITE_CONTACT.phone}
                  </a>
                </div>
              </div>

              <div className="p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center shrink-0">
                  <FiMapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Office address</p>
                  <p className="text-sm text-[#1f1b16] dark:text-[#efe9de] leading-relaxed">
                    {SITE_CONTACT.address}
                  </p>
                </div>
              </div>

              <div className="p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-[#efe9df] dark:bg-[#262421] text-[#5e554a] dark:text-[#aaa398] flex items-center justify-center shrink-0">
                  <FiClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#7b7266] dark:text-[#8a847a]">Support hours</p>
                  <p className="text-sm text-[#1f1b16] dark:text-[#efe9de]">{SITE_CONTACT.supportHours}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7">
            <div className="card p-6 sm:p-8">
              <h2 className="font-display text-xl font-medium text-[#1f1b16] dark:text-[#efe9de] mb-1">
                Send an inquiry
              </h2>
              <p className="text-sm text-[#5e554a] dark:text-[#aaa398] mb-6">
                Fill in your details and our regional hospitality desk will follow up.
              </p>

              {ticketId && (
                <div className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
                  <FiCheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">Inquiry received</p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                      Reference ID: {ticketId}. We have logged your message and will reply by email.
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="text-sm font-medium block mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">
                      Full name
                    </label>
                    <input
                      id="contact-name"
                      required
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      placeholder="Rohan Kulkarni"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="text-sm font-medium block mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">
                      Email address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={form.email}
                      onChange={e => setForm({ ...form, email: e.target.value })}
                      placeholder="you@example.com"
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-phone" className="text-sm font-medium block mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">
                      Phone (optional)
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={form.phone}
                      onChange={e => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98200 11223"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-subject" className="text-sm font-medium block mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      required
                      value={form.subject}
                      onChange={e => setForm({ ...form, subject: e.target.value })}
                      placeholder="Booking help, host query, or billing"
                      className="input-field"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-message" className="text-sm font-medium block mb-1.5 text-[#1f1b16] dark:text-[#efe9de]">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={5}
                    value={form.message}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    placeholder="Share stay dates, property name, or how we can help"
                    className="input-field resize-y min-h-[128px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary inline-flex items-center gap-2 text-sm cursor-pointer"
                >
                  <FiSend className="w-4 h-4" />
                  {submitting ? 'Sending…' : 'Send message'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
