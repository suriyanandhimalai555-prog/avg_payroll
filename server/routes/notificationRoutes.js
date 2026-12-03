import express from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
    acknowledgeReminderToasts, listNotifications, notificationCount,
    readAllNotifications, readNotification, syncNotifications
} from '../services/userNotificationService.js';
import { positiveId, RequestError, sendRequestError } from '../utils/requestError.js';

const router = express.Router();
const roles = ['employee', 'hr', 'coordinator', 'manager', 'superadmin'];

router.use(authenticateToken, (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'Notifications are unavailable for this account.' });
    next();
});

const respond = handler => async (req, res) => {
    try {
        const actor = { ...req.user, id: positiveId(req.user.id) };
        res.json(await handler(req, actor));
    } catch (error) {
        sendRequestError(res, error, 'Unable to complete the notification request.');
    }
};

router.get('/', respond((req, actor) => listNotifications(actor, {
    unread: req.query.filter === 'unread', before: req.query.before ? positiveId(req.query.before) : null
})));
router.get('/unread-count', respond(async (_req, actor) => ({ unread: await notificationCount(actor) })));
router.post('/sync', respond((_req, actor) => syncNotifications(actor)));
router.post('/toast-delivered', respond(async (req, actor) => {
    const receipt = req.body?.receipt;
    if (typeof receipt !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(receipt)) {
        throw new RequestError(400, 'Invalid reminder receipt.');
    }
    await acknowledgeReminderToasts(actor, receipt);
    return { delivered: true };
}));
router.patch('/read-all', respond(async (_req, actor) => ({ unread: await readAllNotifications(actor) })));
router.patch('/:id/read', respond(async (req, actor) => ({ unread: await readNotification(actor, positiveId(req.params.id)) })));

export default router;
