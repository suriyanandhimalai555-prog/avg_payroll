import WorkspaceShell from '../../components/workspace/WorkspaceShell';
import { ThemeSwitcher } from '../../components/workspace/WorkspaceNavigation';
import './authentication.css';

const AuthenticationLayout = ({ children, back, admin = false }) => (
    <WorkspaceShell role="authentication">
        <main className="avg-auth-layout" data-admin-login={admin || undefined}>
            <div className="avg-auth-brand">
                <div className="avg-auth-wordmark">
                    <img src="/logo.jpg" width="40" height="40" alt="" />
                    <span>AVG <strong>Payroll</strong></span>
                </div>
                <div className="avg-auth-intro">
                    <h2>{admin ? 'Administration workspace' : 'Attendance and payroll'}</h2>
                    <span>{admin ? 'Manage organization settings, attendance, and payroll operations.' : 'Access your attendance, leave, and payroll records from your role’s workspace.'}</span>
                </div>
            </div>
            <div className="avg-auth-workspace">
                <header className="avg-auth-toolbar">
                    {back}
                    <ThemeSwitcher />
                </header>
                <div className="avg-auth-content">{children}</div>
            </div>
        </main>
    </WorkspaceShell>
);

export default AuthenticationLayout;
