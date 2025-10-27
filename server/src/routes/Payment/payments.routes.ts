import { Router } from 'express';
import { createOrder, verifyPayment } from '../../controller/payments.controller';

const router = Router();

router.post('/razorpay/order', createOrder);
router.post('/razorpay/verify', verifyPayment);

export default router;
