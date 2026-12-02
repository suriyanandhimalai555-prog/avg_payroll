import { Link } from 'react-router-dom';
import {
    FaArrowRight, FaBars, FaCalendarCheck, FaClock, FaFileInvoiceDollar, FaMapMarkerAlt,
    FaRoute, FaUser, FaUserShield, FaUsers, FaUserTie
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { ThemeSwitcher } from '../workspace/WorkspaceNavigation';
import './website.css';

const roles = [
    ['employee','Employee','Personal attendance, leave, and payslips',FaUser],
    ['hr','HR','Employee records and attendance workflows',FaUsers],
    ['coordinator','Coordinator','Field visits and coordinator attendance',FaRoute],
    ['manager','Manager','Team summaries and available approvals',FaUserTie],
    ['superadmin','Super Admin','Organization and payroll administration',FaUserShield]
];

const features = [
    ['Employee management','Organize employee records, roles, departments, and branches.',FaUsers],
    ['Attendance and shifts','Review punches, assignments, and the workday’s attendance history.',FaClock],
    ['Office check-in','Configure a location and radius for the users assigned to check in there.',FaMapMarkerAlt],
    ['Leave management','Manage requests, balances, and paid or unpaid approval decisions.',FaCalendarCheck],
    ['Payroll and payslips','Manage salary structures, payroll periods, and payslip access.',FaFileInvoiceDollar],
    ['Client visits and live tracking','Review recorded visits and available routes within your role’s scope.',FaRoute]
];

function Wordmark() {
    return <a href="#top" className="avg-site-wordmark"><img src="/logo.jpg" alt="" width="36" height="36" /> AVG Payroll</a>;
}

const menuLinks = <><a href="#features">Features</a><a href="#portals">Workspaces</a></>;

function ProductPreview() {
    return (
        <figure className="avg-site-preview" aria-labelledby="avg-preview-caption">
            <figcaption id="avg-preview-caption"><FaCalendarCheck aria-hidden="true" /> Attendance workspace</figcaption>
            <div className="avg-site-preview-body">
                <div className="avg-site-preview-summary"><p>My Attendance & Shifts</p><span>Monthly calendar</span></div>
                <div className="avg-site-preview-keys">
                    {[
                        ['P','Present','present'], ['PL','Paid Leave','leave'], ['WO','Weekly Off','off'],
                        ['UL','Unpaid Leave','unpaid']
                    ].map(([code,label,tone]) => <div key={code} data-tone={tone}><strong>{code}</strong><span>{label}</span></div>)}
                </div>
                <div className="avg-site-preview-row"><span><FaClock aria-hidden="true" /> First In / Last Out</span><span>Workday punches</span></div>
                <div className="avg-site-preview-row"><span><FaCalendarCheck aria-hidden="true" /> Timesheet &amp; EOD</span><span>Shift summaries</span></div>
                <div className="avg-site-preview-row"><span><FaMapMarkerAlt aria-hidden="true" /> Office check-in</span><span>Assigned users</span></div>
            </div>
        </figure>
    );
}

export default function HeroCom() {
    const { user } = useAuth();
    const destination = role => user?.role === role ? `/${role}` :
        role === 'superadmin' ? '/portal/superadmin-secure-auth' : `/login?role=${role}`;
    const signIn = user ? `/${user.role}` : '/login';

    return (
        <div id="top" className="avg-site">
            <header className="avg-site-nav">
                <div className="avg-site-container">
                    <Wordmark />
                    <nav className="avg-site-desktop" aria-label="Site navigation">{menuLinks}</nav>
                    <div className="avg-site-nav-actions">
                        <ThemeSwitcher />
                        <Link className="avg-site-link avg-site-nav-signin" to={signIn}>{user ? 'Dashboard' : 'Sign in'}</Link>
                        <details className="avg-site-mobile">
                            <summary aria-label="Open navigation"><FaBars aria-hidden="true" /></summary>
                            <nav aria-label="Mobile site navigation" onClick={event => {
                                if (event.target.closest('a')) event.currentTarget.parentElement.open = false;
                            }}>
                                {menuLinks}
                                <Link to={signIn}>{user ? 'Dashboard' : 'Sign in'}</Link>
                            </nav>
                        </details>
                    </div>
                </div>
            </header>

            <main>
                <section className="avg-site-hero avg-site-container" aria-labelledby="avg-site-title">
                    <div>
                        <p className="avg-site-category">Workforce management and payroll</p>
                        <h1 id="avg-site-title">Manage attendance, leave, and payroll in one workspace.</h1>
                        <p className="avg-site-hero-copy">Give employees, HR, and field teams a workspace for their day-to-day records. Manage attendance and pay from the same platform.</p>
                        <div className="avg-site-actions">
                            <a href="#portals" className="avg-site-button">Find your workspace <FaArrowRight aria-hidden="true" /></a>
                            <a href="#features" className="avg-site-link">Explore features</a>
                        </div>
                    </div>
                    <ProductPreview />
                </section>

                <section id="features" className="avg-site-product" aria-labelledby="avg-site-features">
                    <div className="avg-site-container">
                        <h2 id="avg-site-features">Tools for each part of the workday</h2>
                        <div className="avg-site-features">
                            {features.map(([title,description,Icon]) => (
                                <article key={title}>
                                    <Icon aria-hidden="true" />
                                    <div><h3>{title}</h3><p>{description}</p></div>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                <section id="portals" className="avg-site-portals avg-site-container" aria-labelledby="avg-site-workspaces">
                    <div><h2 id="avg-site-workspaces">Choose your workspace</h2><p>Use the role assigned to your account.</p></div>
                    <div className="avg-site-role-list">
                        {roles.map(([role,title,description,Icon]) => <Link key={role} to={destination(role)} className="avg-site-role">
                            <Icon aria-hidden="true" /><span><strong>{title}</strong><small>{description}</small></span>
                            <FaArrowRight aria-hidden="true" />
                        </Link>)}
                    </div>
                </section>
            </main>

            <footer className="avg-site-footer"><div className="avg-site-container">
                <Wordmark /><p>© {new Date().getFullYear()} AVG Prime Tech</p>
                <nav aria-label="Footer navigation">{menuLinks}<Link to={signIn}>{user ? 'Dashboard' : 'Sign in'}</Link></nav>
            </div></footer>
        </div>
    );
}
