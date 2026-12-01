import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { createCoordinatorClientVisit, getClientVisitsByCoordinator, updateCoordinatorClientVisit, deleteCoordinatorClientVisit, getCoordinatorClientVisitAttachment } from '../../controllers/coordinator/coordClientVisitController.js';

const router = express.Router();

router.use(authenticateToken, requireRole('coordinator'));
router.post('/', createCoordinatorClientVisit);
router.get('/:id/attachments/:position', getCoordinatorClientVisitAttachment);
router.get('/:owner', getClientVisitsByCoordinator);
router.put('/:id', updateCoordinatorClientVisit);
router.delete('/:id', deleteCoordinatorClientVisit);

export default router;
