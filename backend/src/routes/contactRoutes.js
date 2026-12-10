import express from 'express';
import { submitContactMessage } from '../controllers/contactController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/', optionalAuth, submitContactMessage);

export default router;
