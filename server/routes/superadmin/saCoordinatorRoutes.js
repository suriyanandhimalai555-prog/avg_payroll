import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import {
    getCoordinators,
    createCoordinator,
    updateCoordinator,
    transferCoordinator,
    deleteCoordinator
} from '../../controllers/superadmin/saCoordinatorController.js';

const router = express.Router();

router.get('/', authenticateToken, getCoordinators);
router.use(authenticateToken, requireRole('superadmin'));
router.post('/create', createCoordinator);
router.put('/:id/transfer', transferCoordinator);
router.put('/:id', updateCoordinator);
router.delete('/:id', deleteCoordinator);

export default router;
