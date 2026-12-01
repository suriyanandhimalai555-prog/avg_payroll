import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { createClientVisit, getClientVisitsByEmployee, updateClientVisit, deleteClientVisit, getClientVisitAttachment } from '../../controllers/employee/empClientVisitController.js';

const router = express.Router();

router.use(authenticateToken, requireRole('employee'));
router.post('/', createClientVisit);
router.get('/:id/attachments/:position', getClientVisitAttachment);
router.get('/:owner', getClientVisitsByEmployee);
router.put('/:id', updateClientVisit);
router.delete('/:id', deleteClientVisit);

export default router;
