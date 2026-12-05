import WorkspaceNotificationBell from '../workspace/WorkspaceNotificationBell';
import { ThemeSwitcher, WorkspaceBreadcrumbs, WorkspaceProfile } from '../workspace/WorkspaceNavigation';
import { FaBars, FaAlignLeft } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';

const ManagerNavbar = ({ toggleMobileSidebar, toggleDesktopSidebar, isDesktopCollapsed }) => {
    const { user } = useAuth();
    const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Manager';
    return (
        <header className="avg-navbar" data-tour="workspace-navigation">
            <div className="avg-toolbar">

                {/* Left side - navigation */}
                <div className="avg-toolbar-main flex min-w-0 flex-1 items-center gap-2 md:gap-6">

                    {/* Mobile Toggle Button */}
                    <button
                        onClick={toggleMobileSidebar}
                        aria-label="Open navigation"
                        className="avg-action md:hidden p-2 text-slate-600 hover:text-[#0437cc] hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        <FaBars className="text-xl" />
                    </button>

                    {/* Desktop Toggle Button */}
                    <button
                        onClick={toggleDesktopSidebar}
                        aria-label="Toggle sidebar"
                        className="avg-action hidden md:block p-2 text-slate-600 hover:text-[#0437cc] hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        <FaAlignLeft className={`text-xl transition-transform duration-300 ${isDesktopCollapsed ? 'rotate-180' : ''}`} />
                    </button>

                    <WorkspaceBreadcrumbs />
                </div>

                {/* Right side - Quick Actions & Profile */}
                <div className="avg-toolbar-actions flex shrink-0 items-center gap-4 md:gap-6">
                    <ThemeSwitcher />
                    <WorkspaceNotificationBell />

                    {/* Quick Date Display */}
                    <div className="hidden lg:block text-sm font-medium text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                        {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>

                    {/* Profile Dropdown Trigger */}
                    <WorkspaceProfile name={name} subtitle={user?.manager_id || 'Manager'}>
                        <span className="flex min-w-0 items-center gap-2">
                            <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-blue-100 bg-blue-50 font-bold text-[#0437cc]">
                                {user?.profile_photo ? <img src={user.profile_photo} alt="" className="size-full object-cover" /> : name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="hidden min-w-0 max-w-[110px] sm:block">
                                <span className="block truncate text-sm font-bold text-[#010a1f]">{name}</span>
                                <span className="block truncate text-xs text-slate-500">{user?.manager_id || 'Manager'}</span>
                            </span>
                        </span>
                    </WorkspaceProfile>

                </div>
            </div>
        </header>
    );
};

export default ManagerNavbar;