import express from 'express';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { generatePayroll, payrollOptions, payrollPageRuns, payrollRun, previewPayroll } from '../../services/payrollRunService.js';
import { payrollDashboard, payrollHistory, payrollHistoryEmployee, payrollHistoryExport, payrollHistoryRun, reportingOptions } from '../../services/payrollReportingService.js';
import { sendRequestError } from '../../utils/requestError.js';

const router = express.Router();
router.use(authenticateToken, requireRole('superadmin'));

const respond = operation => async (req, res) => {
    try {
        res.json(await operation(req));
    } catch (error) {
        sendRequestError(res, error, 'Unable to complete the payroll request. Please retry.');
    }
};

router.get('/reporting/options', respond(() => reportingOptions()));
router.get('/dashboard', respond(req => payrollDashboard(req.query)));
router.get('/history', respond(req => payrollHistory(req.query)));
router.get('/history/export', respond(req => payrollHistoryExport(req.query)));
router.get('/history/:id', respond(req => payrollHistoryRun(req.params.id, req.query)));
router.get('/history/:id/employees/:recordId', respond(req => payrollHistoryEmployee(req.params.id, req.params.recordId, req.query)));

router.get('/options', respond(req => payrollOptions(req.query)));
router.get('/generate/runs', respond(req => payrollPageRuns(req.query.period)));
router.get('/generate/runs/:id', respond(req => payrollRun(req.params.id)));
router.post('/preview', respond(req => previewPayroll(req.body || {})));
router.post('/generate', respond(req => generatePayroll(req.body || {}, req.user.id)));

export default router;
