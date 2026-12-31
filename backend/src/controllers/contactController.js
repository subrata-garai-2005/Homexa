import ContactMessage from '../models/ContactMessage.js';
import {
  sendContactAutoReplyEmail,
  sendContactNotificationEmail
} from '../utils/mailTemplates.js';
import { logger } from '../utils/logger.js';

export const submitContactMessage = async (req, res) => {
  try {
    const { name, email, phone, subject, message, website } = req.body || {};

    // Silent honeypot drop for automated spam bots
    if (typeof website === 'string' && website.trim()) {
      return res.status(201).json({
        success: true,
        message: 'Message received. Our support team will respond within 24 hours.'
      });
    }

    if (!name || !email || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, subject, and message are required'
      });
    }

    if (typeof name !== 'string' || typeof email !== 'string' || typeof subject !== 'string' || typeof message !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid contact form payload'
      });
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address'
      });
    }

    if (message.trim().length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Please write at least 10 characters in your message'
      });
    }

    const entry = await ContactMessage.create({
      name: name.trim(),
      email: trimmedEmail,
      phone: typeof phone === 'string' ? phone.trim() : '',
      subject: subject.trim(),
      message: message.trim(),
      user: req.user?._id || null
    });

    logger.info('Contact message submitted', { contactId: entry._id, email: trimmedEmail });

    // Only auto-reply to an authenticated user's own verified account email to prevent third-party email-bombing
    const shouldSendAutoReply = Boolean(
      req.user?.email && String(req.user.email).trim().toLowerCase() === trimmedEmail
    );

    const emailTasks = [sendContactNotificationEmail(entry)];
    if (shouldSendAutoReply) {
      emailTasks.push(sendContactAutoReplyEmail(entry));
    }

    const [notifyResult, replyResult] = await Promise.allSettled(emailTasks);

    if (notifyResult.status === 'rejected' || notifyResult.value?.failed || notifyResult.value?.mocked) {
      logger.warn('Contact notification email not delivered', {
        contactId: entry._id,
        mocked: Boolean(notifyResult.value?.mocked),
        errMessage: notifyResult.reason?.message || notifyResult.value?.error || null
      });
    }

    if (shouldSendAutoReply && (replyResult?.status === 'rejected' || replyResult?.value?.failed)) {
      logger.warn('Contact auto-reply email failed', {
        contactId: entry._id,
        errMessage: replyResult.reason?.message || replyResult.value?.error || null
      });
    }

    res.status(201).json({
      success: true,
      message: 'Message received. Our support team will respond within 24 hours.',
      ticketId: entry._id
    });
  } catch (error) {
    logger.error('Contact submission failed', { errMessage: error.message });
    res.status(500).json({
      success: false,
      message: 'Could not send message right now. Please try again.'
    });
  }
};
