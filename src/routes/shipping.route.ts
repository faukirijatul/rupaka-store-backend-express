import express from 'express';

import * as shippingController from '../controllers/shipping.controller.js';
import { validate } from '../middleware/validate.js';
import { shippingRatesSchema } from '../schemas/shipping.schema.js';

const router = express.Router();

router.get('/destinations', shippingController.getDestinations);
router.post('/rates', validate(shippingRatesSchema), shippingController.getShippingRates);

export default router;
