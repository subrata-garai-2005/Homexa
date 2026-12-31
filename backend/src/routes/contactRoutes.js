import express from 'express';
import { submitContactMessage } from '../controllers/contactController.js';
import { optionalAuth } from '../middleware/auth.js';
import { contactLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.post('/', contactLimiter, optionalAuth, submitContactMessage);

export default router;
