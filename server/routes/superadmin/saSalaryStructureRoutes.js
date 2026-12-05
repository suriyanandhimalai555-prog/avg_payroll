import express from 'express';
import { updateSalaryStructure } from '../../controllers/superadmin/saSalaryStructureController.js';
import { authenticateToken, requireRole } from '../../middleware/authMiddleware.js';
import { currentEmployeeSalaries, employeeSalaryHistory } from '../../services/employeeSalaryVersionService.js';
import { sendRequestError } from '../../utils/requestError.js';

const router = express.Router();
router.use(authenticateToken, requireRole('superadmin'));

router.put('/update', updateSalaryStructure);
router.get('/current', async (req, res) => {
    try { res.json(await currentEmployeeSalaries()); }
    catch (error) { sendRequestError(res, error, 'Unable to load current salaries.'); }
});
router.get('/employees/:id/history', async (req, res) => {
    try { res.json(await employeeSalaryHistory(req.params.id)); }
    catch (error) { sendRequestError(res, error, 'Unable to load salary revision history.'); }
});

export default router;
