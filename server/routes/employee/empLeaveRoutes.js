import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import {
    applyLeave, adminAssignLeave, getApplicantBalances, getMyRequests, getMyBalances, getMyPolicy, getMyHolidays,
    getAllRequests, getLeaveRequestDetails, getTeamRequests, getTeamRequestDetails, updateLeaveStatus, updateLeaveRequest, deleteLeaveRequest
} from '../../controllers/employee/empLeaveController.js';

const router = express.Router();
router.use(authenticateToken);
router.post('/apply', applyLeave);
router.get('/requests', getMyRequests);
router.get('/requests/:employeeId', getMyRequests);
router.get('/balances', getMyBalances);
router.get('/balances/:employeeId', getMyBalances);
router.get('/policy', getMyPolicy);
router.get('/holidays', getMyHolidays);
router.get('/team', getTeamRequests);
router.get('/team/:id', requireRole('coordinator'), getTeamRequestDetails);
router.get('/all', requireRole('superadmin'), getAllRequests);
router.get('/details/:id', requireRole('superadmin'), getLeaveRequestDetails);
router.get('/applicant-balances/:id', requireRole('superadmin'), getApplicantBalances);
router.post('/admin-assign', requireRole('superadmin'), adminAssignLeave);
router.put('/status/:id', requireRole('superadmin'), updateLeaveStatus);
router.put('/:id', updateLeaveRequest);
router.delete('/:id', deleteLeaveRequest);

export default router;
