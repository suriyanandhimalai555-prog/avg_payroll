import { useContext } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FaChevronRight, FaAdjust, FaQuestionCircle } from 'react-icons/fa';
import { WorkspaceTourContext } from './workspaceTourContext';
import { WorkspaceAppearance, appearanceOptions } from './workspaceAppearance';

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

export const ThemeSwitcher = () => {
    const guide = useContext(WorkspaceTourContext);
    const { appearance, chooseAppearance } = useContext(WorkspaceAppearance);

    const closeMenu = (menu) => {
        menu.open = false;
        menu.querySelector('summary').focus();
    };

    return (
        <>
            {guide && <details className="avg-appearance avg-tour-menu" data-tour="workspace-help"
                onKeyDown={event => { if (event.key === 'Escape') closeMenu(event.currentTarget); }}>
                <summary aria-label="Guided Tours" title="Guided Tours"><FaQuestionCircle aria-hidden="true" /></summary>
                <fieldset className="avg-tour-options">
                    <legend>Guided Tours</legend>
                    {[guide.dashboard, ...guide.sections].map(tour => (
                        <button type="button" key={tour.path} onClick={event => {
                            closeMenu(event.currentTarget.closest('details'));
                            guide.start(tour);
                        }}>{tour.title}{tour.path === guide.route && tour !== guide.dashboard ? ' · This page' : ''}</button>
                    ))}
                </fieldset>
            </details>}
        <details data-tour="workspace-appearance"
            className="avg-appearance"
            onKeyDown={(event) => {
                if (event.key === 'Escape' && event.currentTarget.open) closeMenu(event.currentTarget);
            }}
        >
            <summary aria-label="Appearance" title="Appearance">
                <FaAdjust aria-hidden="true" />
            </summary>
            <fieldset>
                <legend>Appearance</legend>
                {appearanceOptions.map((option) => (
                    <button
                        key={option}
                        type="button"
                        aria-pressed={appearance === option}
                        data-appearance-choice={option}
                        onClick={(event) => {
                            chooseAppearance(option);
                            closeMenu(event.currentTarget.closest('details'));
                        }}
                    >
                        {labelFor(option)}
                    </button>
                ))}
            </fieldset>
        </details>
        </>
    );
};
