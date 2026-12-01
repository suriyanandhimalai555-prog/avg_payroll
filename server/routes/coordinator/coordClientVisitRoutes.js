import express from 'express';
import { authenticateToken } from '../../middleware/authMiddleware.js';
import {
    createCoordinatorClientVisit,
    getClientVisitsByCoordinator,
    updateCoordinatorClientVisit,
    deleteCoordinatorClientVisit
} from '../../controllers/coordinator/coordClientVisitController.js';

const router = express.Router();

router.post('/', authenticateToken, createCoordinatorClientVisit);
router.get('/:coordinatorId', authenticateToken, getClientVisitsByCoordinator);
router.put('/:id', authenticateToken, updateCoordinatorClientVisit);
router.delete('/:id', authenticateToken, deleteCoordinatorClientVisit);

export default router;