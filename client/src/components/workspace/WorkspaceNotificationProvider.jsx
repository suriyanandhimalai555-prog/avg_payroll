import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaRegClock, FaTimes } from 'react-icons/fa';
import toast, { Toaster } from 'react-hot-toast';
import { attendanceRoutes, notificationsApi, WorkspaceNotifications } from './workspaceNotifications';
import './workspaceNotifications.css';

const refreshInterval = 60_000;

function previouslyShown(key) {
    try {
        const ids = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(ids) ? ids : [];
    } catch { return []; }
}

function ReminderToast({ item, id, role }) {
    return <div className="avg-reminder-toast" role="status">
        <FaRegClock className="avg-notification-icon" aria-hidden="true" />
        <div className="avg-reminder-copy">
            <strong>{item.title}</strong>
            <p>{item.message}</p>
            {attendanceRoutes[role] && <Link to={attendanceRoutes[role]} onClick={() => toast.dismiss(id)}>View attendance</Link>}
        </div>
        <button type="button" aria-label="Dismiss reminder" onClick={() => toast.dismiss(id)}><FaTimes aria-hidden="true" /></button>
    </div>;
}

export default function WorkspaceNotificationProvider({ account, children }) {
    const [unread, setUnread] = useState(null);
    const [error, setError] = useState('');
    const [revision, setRevision] = useState(0);
    const [lastArrival, setLastArrival] = useState(null);
    const inFlight = useRef(false);
    const lifecycle = useRef(null);
    const changes = useRef(0);
    const delivered = useRef(new Set());
    const { id: accountId, role } = account;
    const storageKey = `avg-reminder-delivery:${role}:${accountId}`;

    const refresh = useCallback(async () => {
        const signal = lifecycle.current?.signal;
        if (!accountId || !signal || signal.aborted || inFlight.current || document.visibilityState !== 'visible') return;
        inFlight.current = signal;
        const version = changes.current;
        try {
            const { data } = await notificationsApi.post('/sync', null, { signal });
            if (signal.aborted) return;
            if (version === changes.current) setUnread(data.unread);
            setError('');
            setRevision(value => value + 1);
            if (!data.receipt || document.visibilityState !== 'visible') return;
            const seen = new Set([...previouslyShown(storageKey), ...delivered.current]);
            for (const item of data.toasts) {
                if (seen.has(item.id)) continue;
                const id = `shift:${role}:${accountId}:${item.id}`;
                toast.custom(<ReminderToast item={item} id={id} role={role} />, { id, duration: 9500 });
                seen.add(item.id);
                delivered.current.add(item.id);
                setLastArrival(item.id);
            }
            try { localStorage.setItem(storageKey, JSON.stringify([...seen].slice(-40))); } catch { /* Database receipts still apply. */ }
            void notificationsApi.post('/toast-delivered', { receipt: data.receipt }, { signal }).catch(() => {
                // An expired lease can be acknowledged after the next delivery attempt.
            });
        } catch {
            if (!signal.aborted) setError('Could not refresh notifications.');
        } finally {
            if (inFlight.current === signal) inFlight.current = false;
        }
    }, [accountId, role, storageKey]);

    useEffect(() => {
        const controller = new AbortController();
        lifecycle.current = controller;
        const onVisible = () => { void refresh(); };
        let timer;
        const tick = () => {
            onVisible();
            timer = window.setTimeout(tick, refreshInterval - Date.now() % refreshInterval + 100);
        };
        document.addEventListener('visibilitychange', onVisible);
        tick();
        return () => {
            controller.abort();
            inFlight.current = false;
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
            toast.remove();
        };
    }, [refresh]);

    async function markRead(id) {
        const signal = lifecycle.current?.signal;
        if (!signal || signal.aborted) return;
        const version = ++changes.current;
        const path = id ? `/${id}/read` : '/read-all';
        const { data } = await notificationsApi.patch(path, null, { signal });
        if (signal.aborted) return;
        if (version === changes.current) setUnread(data.unread);
        setRevision(value => value + 1);
    }

    return <WorkspaceNotifications.Provider value={{ unread, error, revision, refresh, markRead, role, lastArrival }}>
        {children}
        <Toaster position="top-right" gutter={8} containerStyle={{
            top: 'calc(var(--avg-navbar-height) + 10px + env(safe-area-inset-top))',
            right: 'max(10px, env(safe-area-inset-right))', left: 10, zIndex: 80
        }} />
    </WorkspaceNotifications.Provider>;
}
