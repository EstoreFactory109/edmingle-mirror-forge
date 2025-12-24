import { Router } from 'express';
import PaymentsController from '../../controller/payments.controller';

const router = Router();

router.post('/razorpay/order', PaymentsController.createOrder);
router.post('/razorpay/verify', PaymentsController.verifyPayment);

export default router;
