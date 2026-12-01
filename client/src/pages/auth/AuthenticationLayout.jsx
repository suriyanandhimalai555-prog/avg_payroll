import WorkspaceShell from '../../components/workspace/WorkspaceShell';
import { ThemeSwitcher } from '../../components/workspace/WorkspaceNavigation';
import './authentication.css';

const AuthenticationLayout = ({ children, back }) => (
    <WorkspaceShell role="authentication">
        <main className="avg-auth-layout">
            <div className="avg-auth-brand">
                <div className="avg-auth-wordmark">
                    <img src="/logo.jpg" width="40" height="40" alt="" />
                    <span>AVG <strong>Payroll</strong></span>
                </div>
                <div className="avg-auth-intro">
                    <p>Workforce operations</p>
                    <h2>Payroll and people management</h2>
                    <span>Manage attendance, employee records, and pay in one workspace.</span>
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
