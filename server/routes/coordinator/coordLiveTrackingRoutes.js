import express from 'express';
import { authenticateToken } from '../../middleware/authMiddleware.js';
import {
    getLiveTrackingEmployees,
    getEmployeeHistorySessions,
    getSessionRoamingLogs,
    getSuperAdminCoordinatorsLiveTracking,
    getSuperAdminCoordinatorHistory,
    getSuperAdminCoordinatorRoaming
} from '../../controllers/coordinator/coordLiveTrackingController.js';

const router = express.Router();

router.get('/superadmin', authenticateToken, getSuperAdminCoordinatorsLiveTracking);
router.get('/superadmin/history', authenticateToken, getSuperAdminCoordinatorHistory);
router.get('/superadmin/roaming/:attendanceId', authenticateToken, getSuperAdminCoordinatorRoaming);

router.get('/', authenticateToken, getLiveTrackingEmployees);
router.get('/history', authenticateToken, getEmployeeHistorySessions);
router.get('/roaming/:attendanceId', authenticateToken, getSessionRoamingLogs);

export default router;