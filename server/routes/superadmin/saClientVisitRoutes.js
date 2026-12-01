import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { listVisits, visitDetails, visitAttachment } from '../../controllers/superadmin/saClientVisitController.js';

const router = express.Router();
router.use(authenticateToken, requireRole('superadmin'));
router.get('/', listVisits);
router.get('/:source/:id/attachments/:position', visitAttachment);
router.get('/:source/:id', visitDetails);

export default router;
