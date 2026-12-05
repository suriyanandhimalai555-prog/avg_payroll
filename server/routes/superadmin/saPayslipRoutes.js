import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { downloadPayslip, getAllPayslips, getPayrollEstimates, getPayslipScopes, sendPayslipEmail, sendBulkPayslipEmails } from '../../controllers/superadmin/saPayslipController.js';

const router = express.Router();
router.use(authenticateToken, requireRole('superadmin'));

router.get('/', getAllPayslips);
router.get('/options', getPayslipScopes);
router.get('/estimates', getPayrollEstimates);
router.get('/:id/pdf', downloadPayslip);
router.post('/send', sendPayslipEmail);
router.post('/send-bulk', sendBulkPayslipEmails);

export default router;
