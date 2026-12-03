import { useContext, useEffect, useId, useRef, useState } from 'react';
import { FaRegBell, FaTimes } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { WorkspaceNotifications } from './workspaceNotifications';
import WorkspaceNotificationList from './WorkspaceNotificationList';

export default function WorkspaceNotificationBell() {
    const { unread, refresh, lastArrival, role } = useContext(WorkspaceNotifications);
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const button = useRef(null);
    const heading = useRef(null);
    const panelId = useId();

    function close() {
        setOpen(false);
        button.current?.focus();
    }

    function toggle() {
        setOpen(!open);
        if (!open) void refresh();
    }

    useEffect(() => {
        if (!open) return;
        heading.current?.focus();
        const onKey = event => {
            if (event.key === 'Escape' && !event.defaultPrevented && root.current?.contains(document.activeElement)) {
                event.preventDefault();
                close();
            }
        };
        const onPointer = event => {
            if (!root.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('pointerdown', onPointer);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('pointerdown', onPointer);
        };
    }, [open]);

    return <div className="avg-notification-bell" ref={root}>
        <button className="avg-notification-trigger" type="button" ref={button} onClick={toggle}
            data-tour="workspace-notifications" aria-expanded={open} aria-controls={open ? panelId : undefined}
            aria-haspopup="dialog" aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}>
            <FaRegBell aria-hidden="true" />
            {unread > 0 && <span key={lastArrival} aria-hidden="true"
                className={`avg-notification-badge${lastArrival ? ' avg-notification-arrival' : ''}`}>{unread > 99 ? '99+' : unread}</span>}
        </button>
        {open && <section className="avg-notification-panel" role="dialog" id={panelId} aria-labelledby={`${panelId}-heading`}>
            <header>
                <h2 id={`${panelId}-heading`} tabIndex={-1} ref={heading}>Notifications</h2>
                <button type="button" className="avg-notification-close" aria-label="Close notifications" onClick={close}>
                    <FaTimes aria-hidden="true" />
                </button>
            </header>
            <WorkspaceNotificationList onNavigate={() => setOpen(false)} />
            {role === 'superadmin' && <footer className="avg-notification-footer">
                <Link to="/superadmin/notifications" onClick={() => setOpen(false)}>Review account deletion requests</Link>
            </footer>}
        </section>}
    </div>;
}
