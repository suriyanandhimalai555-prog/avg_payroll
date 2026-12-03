import WorkspaceNotificationBell from '../workspace/WorkspaceNotificationBell';
import { ThemeSwitcher, WorkspaceBreadcrumbs } from '../workspace/WorkspaceNavigation';
import { FaBars, FaAlignLeft } from 'react-icons/fa';

const ManagerNavbar = ({ toggleMobileSidebar, toggleDesktopSidebar, isDesktopCollapsed }) => {
    return (
        <header className="avg-navbar" data-tour="workspace-navigation">
            <div className="avg-toolbar">

                {/* Left side - navigation */}
                <div className="flex items-center gap-4 md:gap-6 flex-1">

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
                <div className="flex items-center gap-4 md:gap-6">
                    <ThemeSwitcher />
                    <WorkspaceNotificationBell />

                    {/* Quick Date Display */}
                    <div className="hidden lg:block text-sm font-medium text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                        {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>

                    {/* Profile Dropdown Trigger */}
                    <div className="flex items-center gap-3 md:pl-4 md:border-l border-slate-200 cursor-pointer group">
                        <div className="w-9 h-9 md:w-10 md:h-10 rounded-full border-2 border-indigo-600/20 p-0.5 group-hover:border-indigo-600 transition-all bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-sm">
                            MG
                        </div>
                        <div className="hidden sm:block">
                            <p className="text-sm font-bold text-[#010a1f]">Manager</p>
                            <p className="text-xs text-slate-500">Engineering</p>
                        </div>
                    </div>

                </div>
            </div>
        </header>
    );
};

export default ManagerNavbar;