import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCheck, FaRegBell, FaRegClock } from 'react-icons/fa';
import { attendanceRoutes, notificationsApi, WorkspaceNotifications } from './workspaceNotifications';

const reminderTypes = ['shift_check_in', 'shift_check_out'];

export default function WorkspaceNotificationList({ onNavigate }) {
    const { unread, error: syncError, revision, refresh, markRead, role } = useContext(WorkspaceNotifications);
    const [filter, setFilter] = useState('all');
    const [cursors, setCursors] = useState([]);
    const [result, setResult] = useState(null);
    const [failure, setFailure] = useState(null);
    const [retry, setRetry] = useState(0);
    const [saving, setSaving] = useState(false);
    const action = useRef(false);
    const before = cursors.at(-1);
    const key = `${filter}:${before || ''}`;

    useEffect(() => {
        const controller = new AbortController();
        notificationsApi.get('/', { params: { filter, before }, signal: controller.signal })
            .then(({ data }) => {
                if (!controller.signal.aborted) {
                    setResult({ ...data, key });
                    setFailure(current => current?.kind === 'load' ? null : current);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailure({ kind: 'load', message: 'Could not load notifications.' });
            });
        return () => controller.abort();
    }, [key, filter, before, revision, retry]);

    async function mark(id) {
        if (action.current) return;
        action.current = true;
        setSaving(true);
        setFailure(null);
        try {
            await markRead(id);
        } catch {
            setFailure({ kind: 'update', message: 'Could not save the read status. Try again.' });
        } finally {
            action.current = false;
            setSaving(false);
        }
    }

    function selectFilter(next) {
        if (next === filter) return;
        setFilter(next);
        setCursors([]);
        setFailure(null);
    }

    const page = result?.key === key ? result : null;
    const dateFormat = new Intl.DateTimeFormat('en-IN', {
        timeZone: page?.timeZone, dateStyle: 'medium', timeStyle: 'short'
    });
    const visibleError = failure?.message || syncError;

    return <div className="avg-notification-list">
        <div className="avg-notification-controls">
            <span>{unread == null ? (syncError ? 'Unread count unavailable' : 'Loading unread count…') : `${unread} unread`}</span>
            <button type="button" onClick={() => void mark()} disabled={saving || !unread}>Mark all as read</button>
        </div>
        <div className="avg-notification-filters" role="group" aria-label="Filter notifications">
            <button type="button" aria-pressed={filter === 'all'} onClick={() => selectFilter('all')}>All</button>
            <button type="button" aria-pressed={filter === 'unread'} onClick={() => selectFilter('unread')}>Unread</button>
        </div>
        {visibleError && <div className="avg-notification-error" role="status">
            {visibleError}
            <button type="button" onClick={() => { setFailure(null); setRetry(count => count + 1); void refresh(); }}>Retry</button>
        </div>}
        <div className="avg-notification-scroll">
            {!page && !failure && <p className="avg-notification-empty" role="status">Loading notifications…</p>}
            {page && !page.notifications.length && !visibleError && <div className="avg-notification-empty">
                <FaRegBell aria-hidden="true" />
                <p>You’re all caught up.</p>
            </div>}
            {page?.notifications.length > 0 && <ul>
                {page.notifications.map(item => <li key={item.id} className="avg-notification-row" data-unread={!item.read_at}>
                    <FaRegClock className="avg-notification-icon" aria-hidden="true" />
                    <div className="avg-notification-copy">
                        <strong>{item.title}</strong>
                        <p>{item.message}</p>
                        <div className="avg-notification-meta">
                            <time dateTime={item.created_at}>{dateFormat.format(new Date(item.created_at))}</time>
                            {!item.read_at && <span className="avg-notification-unread">Unread</span>}
                        </div>
                        {attendanceRoutes[role] && reminderTypes.includes(item.notification_type) &&
                            <Link to={attendanceRoutes[role]} onClick={() => {
                                if (!item.read_at) void mark(item.id);
                                onNavigate?.();
                            }}>View attendance</Link>}
                    </div>
                    {!item.read_at && <button type="button" className="avg-notification-read" aria-label={`Mark ${item.title} as read`}
                        title="Mark as read" onClick={() => void mark(item.id)} disabled={saving}><FaCheck aria-hidden="true" /></button>}
                </li>)}
            </ul>}
        </div>
        {(page?.nextCursor || cursors.length > 0) && <div className="avg-notification-pagination">
            <button type="button" disabled={!cursors.length} onClick={() => setCursors(cursors.slice(0, -1))}>Newer</button>
            <button type="button" disabled={!page?.nextCursor} onClick={() => setCursors([...cursors, page.nextCursor])}>Older</button>
        </div>}
    </div>;
}
