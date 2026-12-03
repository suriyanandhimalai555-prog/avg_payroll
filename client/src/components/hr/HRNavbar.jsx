import WorkspaceNotificationBell from '../workspace/WorkspaceNotificationBell';
import { ThemeSwitcher, WorkspaceBreadcrumbs } from '../workspace/WorkspaceNavigation';
import { FaBars, FaAlignLeft } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const HRNavbar = ({ toggleMobileSidebar, toggleDesktopSidebar, isDesktopCollapsed }) => {
    const { user } = useAuth();
    const navigate = useNavigate();

    return (
        <header className="avg-navbar" data-tour="workspace-navigation">
            <div className="avg-toolbar">

                {/* ==================== LEFT: NAVIGATION ==================== */}
                <div className="flex items-center gap-2 sm:gap-3 md:gap-5 flex-1 min-w-0">

                    {/* Mobile Toggle */}
                    <button
                        onClick={toggleMobileSidebar}
                        className="avg-action md:hidden p-2 text-slate-600 hover:text-[#0437cc] hover:bg-slate-100/80 active:scale-95 rounded-xl transition-all shrink-0"
                        aria-label="Open menu"
                    >
                        <FaBars className="text-lg sm:text-xl" />
                    </button>

                    {/* Desktop Toggle */}
                    <button
                        onClick={toggleDesktopSidebar}
                        className="avg-action hidden md:flex items-center justify-center w-10 h-10 text-slate-600 hover:text-[#0437cc] hover:bg-slate-100/80 active:scale-95 rounded-xl transition-all shrink-0"
                        aria-label="Toggle sidebar"
                    >
                        <FaAlignLeft className={`text-lg transition-transform duration-300 ${isDesktopCollapsed ? 'rotate-180' : ''}`} />
                    </button>

                    <WorkspaceBreadcrumbs />
                </div>

                {/* ==================== RIGHT: DATE + BELL + PROFILE ==================== */}
                <div className="flex items-center gap-2 sm:gap-3 md:gap-4 lg:gap-5 shrink-0">
                    <ThemeSwitcher />
                    <WorkspaceNotificationBell />

                    {/* Date Pill */}
                    <div className="hidden lg:inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                        {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>

                    {/* Vertical Divider */}
                    <div className="hidden md:block w-px h-8 bg-slate-200/80"></div>

                    {/* Profile */}
                    <button type="button" aria-label="Open profile"
                        onClick={() => navigate('/hr/settings')}
                        className="flex items-center gap-2 sm:gap-3 cursor-pointer group rounded-xl px-1 py-1 md:pl-2 hover:bg-slate-50 transition-colors"
                    >
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden ring-2 ring-[#0437cc]/15 group-hover:ring-[#0437cc]/40 transition-all">
                                <img
                                    src={user?.profile_photo || `https://ui-avatars.com/api/?name=${user?.first_name || 'HR'}+${user?.last_name || 'Manager'}&background=f1f5f9&color=0437cc`}
                                    alt={`${user?.first_name} ${user?.last_name}`}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white"></span>
                        </div>
                        <div className="hidden sm:block min-w-0 pr-1">
                            <p className="text-[13px] font-bold text-[#010a1f] group-hover:text-[#0437cc] transition-colors truncate max-w-[110px] lg:max-w-[160px] leading-tight">
                                {user?.first_name || 'HR'} {user?.last_name || 'Manager'}
                            </p>
                            <p className="text-[10.5px] text-slate-500 truncate max-w-[110px] lg:max-w-[160px] mt-0.5">
                                ID: {user?.hr_id || 'HR Admin'}
                            </p>
                        </div>
                    </button>
                </div>
            </div>
        </header>
    );
};

export default HRNavbar;