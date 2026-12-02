import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import {
    listOfficeLocations, getOfficeLocation, saveOfficeLocation, disableOfficeLocation
} from '../../controllers/superadmin/saOfficeLocationController.js';

const router = express.Router();

router.use(authenticateToken, requireRole('superadmin'));
router.get('/', listOfficeLocations);
router.get('/:branchId', getOfficeLocation);
router.put('/:branchId', saveOfficeLocation);
router.patch('/:branchId/disable', disableOfficeLocation);

export default router;
