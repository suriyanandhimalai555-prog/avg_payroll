import { useContext, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaChevronRight, FaAdjust, FaQuestionCircle } from 'react-icons/fa';
import { WorkspaceTourContext } from './workspaceTourContext';
import { WorkspaceAppearance, appearanceOptions } from './workspaceAppearance';
import { useAuth } from '../../context/AuthContext';

const labels = {
    employee: 'Employee',
    hr: 'HR',
    coordinator: 'Coordinator',
    manager: 'Manager',
    superadmin: 'Super Admin',
    'virtual-id': 'Virtual ID',
    'client-visit': 'Client Visits',
    'client-visit-logs': 'Client Visit Logs',
    'my-coordinators': 'My Coordinators',
    'coordinator-attendance': 'Team Attendance',
    'state-heads-overview': 'State Heads Overview',
    'live-tracking': 'Live Tracking',
    'employee-requests': 'Employee Requests',
};

const labelFor = (part) => labels[part] || part.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');

export const WorkspaceBreadcrumbs = () => {
    const { pathname } = useLocation();
    const [role, ...parts] = pathname.split('/').filter(Boolean);
    const adminSections = { org: 'Organization', users: 'Users', payroll: 'Payroll', attendance: 'Attendance', leave: 'Leave', reports: 'Reports', settings: 'Settings' };
    const currentPage = role === 'coordinator' && parts.join('/') === 'leave/team' ? 'Team Leave Requests'
        : parts.length ? labelFor(parts.at(-1)) : 'Dashboard';
    const section = role === 'superadmin' && parts.length > 1 ? adminSections[parts[0]] : null;

    return (
        <nav aria-label="Breadcrumb" className="avg-breadcrumb">
            <Link to={`/${role}`}>{labelFor(role)}</Link>
            <FaChevronRight aria-hidden="true" />
            {section && (
                <>
                    <span className="avg-admin-breadcrumb-section">{section}</span>
                    <FaChevronRight aria-hidden="true" />
                </>
            )}
            <span aria-current="page">{currentPage}</span>
        </nav>
    );
};

function closePopup(menu, restoreFocus = false) {
    menu.open = false;
    if (restoreFocus) menu.querySelector('summary')?.focus();
}

function WorkspacePopup({ label, trigger, children, className = '', tour }) {
    const ref = useRef(null);
    useEffect(() => {
        const menu = ref.current;
        const closeOutside = event => { if (menu.open && !menu.contains(event.target)) closePopup(menu); };
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, []);

    return <details ref={ref} className={'avg-appearance ' + className} data-tour={tour} onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.open) {
            event.stopPropagation();
            closePopup(event.currentTarget, true);
        }
    }}>
        <summary aria-label={label} title={label}>{trigger}</summary>
        {children}
    </details>;
}

export function WorkspaceProfile({ href, loginPath = '/login', name, subtitle, children }) {
    const navigate = useNavigate();
    const { logout } = useAuth();
    return <>
        {href ? <Link to={href} aria-label="Open profile" className="avg-toolbar-profile-desktop">{children}</Link> :
            <div className="avg-toolbar-profile-desktop">{children}</div>}
        <WorkspacePopup label="Account menu" className="avg-toolbar-profile-menu" trigger={children}>
            <div className="avg-navbar-popover avg-account-options">
                <p className="font-bold">{name}</p>
                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
                {href && <Link to={href} onClick={event => closePopup(event.currentTarget.closest('details'))}>Open profile</Link>}
                <button type="button" onClick={async event => {
                    closePopup(event.currentTarget.closest('details'));
                    await logout();
                    navigate(loginPath, { replace: true });
                }}>Logout</button>
            </div>
        </WorkspacePopup>
    </>;
}

export const ThemeSwitcher = () => {
    const guide = useContext(WorkspaceTourContext);
    const { appearance, chooseAppearance } = useContext(WorkspaceAppearance);

    return <>
        {guide && <WorkspacePopup label="Guided Tours" className="avg-tour-menu" tour="workspace-help"
            trigger={<FaQuestionCircle aria-hidden="true" />}>
            <fieldset className="avg-tour-options avg-navbar-popover">
                <legend>Guided Tours</legend>
                {[guide.dashboard, ...guide.sections].map(tour => (
                    <button type="button" key={tour.path} onClick={event => {
                        closePopup(event.currentTarget.closest('details'), true);
                        guide.start(tour);
                    }}>{tour.title}{tour.path === guide.route && tour !== guide.dashboard ? ' · This page' : ''}</button>
                ))}
            </fieldset>
        </WorkspacePopup>}
        <WorkspacePopup label="Appearance" tour="workspace-appearance" trigger={<FaAdjust aria-hidden="true" />}>
            <fieldset className="avg-navbar-popover">
                <legend>Appearance</legend>
                {appearanceOptions.map(option => (
                    <button key={option} type="button" aria-pressed={appearance === option} data-appearance-choice={option}
                        onClick={event => { chooseAppearance(option); closePopup(event.currentTarget.closest('details'), true); }}>
                        {labelFor(option)}
                    </button>
                ))}
            </fieldset>
        </WorkspacePopup>
    </>;
};
