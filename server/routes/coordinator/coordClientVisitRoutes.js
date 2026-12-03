import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { createCoordinatorClientVisit, getClientVisitsByCoordinator, updateCoordinatorClientVisit, deleteCoordinatorClientVisit, getCoordinatorClientVisitAttachment } from '../../controllers/coordinator/coordClientVisitController.js';
import { getCoordinatorVisitTeam, getCoordinatorTeamVisits, getCoordinatorTeamVisitDetails, getCoordinatorTeamVisitAttachment } from '../../controllers/coordinator/coordClientVisitController.js';

const router = express.Router();

router.use(authenticateToken, requireRole('coordinator'));
router.post('/', createCoordinatorClientVisit);
router.get('/team/scope', getCoordinatorVisitTeam);
router.get('/team/logs', getCoordinatorTeamVisits);
router.get('/team/:id/attachments/:position', getCoordinatorTeamVisitAttachment);
router.get('/team/:id', getCoordinatorTeamVisitDetails);
router.get('/:id/attachments/:position', getCoordinatorClientVisitAttachment);
router.get('/:owner', getClientVisitsByCoordinator);
router.put('/:id', updateCoordinatorClientVisit);
router.delete('/:id', deleteCoordinatorClientVisit);

export default router;
