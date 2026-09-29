import express from 'express';
import authenticate from '@/middleware/auth/auth.middleware';
import requireRole from '@/middleware/auth/requireRole.middleware';
import optionalAuthenticate from '@/middleware/auth/optional-auth.middleware';
import advertisementPageController from '@/controller/advertisementPage.controller';

const router = express.Router();
const adminOnly = requireRole('admin');

router.get('/public/:slug', optionalAuthenticate, advertisementPageController.public);
router.get('/', authenticate, adminOnly, advertisementPageController.list);
router.post('/', authenticate, adminOnly, advertisementPageController.create);
router.get('/:id', authenticate, adminOnly, advertisementPageController.get);
router.put('/:id', authenticate, adminOnly, advertisementPageController.update);
router.post('/:id/status/:status', authenticate, adminOnly, advertisementPageController.setStatus);
router.delete('/:id', authenticate, adminOnly, advertisementPageController.archive);

export default router;
