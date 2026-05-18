import { Router, Request, Response, NextFunction } from 'express';
import ExpiryNotificationTestController from '../controllers/expiryNotificationTest.controller';

const router = Router();

/**
 * Guarded test routes. Two layers:
 *  1) Hard gate: routes are only mounted if EXPIRY_NOTIFICATION_TEST_ENABLED=true
 *     in production-like envs. In NODE_ENV !== 'production' they are always on.
 *  2) Optional shared-secret header X-Test-Token when EXPIRY_NOTIFICATION_TEST_TOKEN is set.
 */

function testGate(req: Request, res: Response, next: NextFunction) {
    const requiredToken = process.env.EXPIRY_NOTIFICATION_TEST_TOKEN;
    if (requiredToken) {
        const provided = req.header('X-Test-Token');
        if (provided !== requiredToken) {
            return res.status(401).json({ success: false, message: 'invalid test token' });
        }
    }
    return next();
}

router.use(testGate);

router.post('/subscription-expiry', ExpiryNotificationTestController.triggerRun);
router.get('/subscription-expiry/status', ExpiryNotificationTestController.getStatus);

export default router;
