import { ThemeSwitcher, WorkspaceBreadcrumbs } from '../workspace/WorkspaceNavigation';
import { useState, useRef, useEffect } from 'react';
import { FaBell, FaBars, FaAlignLeft } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import SuperAdminNotificationCom from './SuperAdminNotificationCom';

const SuperAdminNavbar = ({ toggleMobileSidebar, toggleDesktopSidebar, isDesktopCollapsed }) => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [isNotifOpen, setIsNotifOpen] = useState(false);
    const notifRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setIsNotifOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <header className="avg-navbar" data-tour="workspace-navigation">
            <div className="avg-toolbar">

                {/* ==================== NAVIGATION ==================== */}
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

                    {/* Date Pill */}
                    <div className="hidden lg:inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                        {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>

                    {/* Notification Bell with Dropdown */}
                    <div className="relative" ref={notifRef}>
                        <button
                            onClick={() => setIsNotifOpen(!isNotifOpen)}
                            className={`avg-action relative w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border active:scale-95 transition-all ${isNotifOpen ? 'bg-white border-[#0437cc]/30 text-[#0437cc]' : 'bg-slate-50 border-slate-200/80 text-slate-600 hover:text-[#0437cc] hover:bg-white hover:border-[#0437cc]/30'}`}
                            aria-label="Notifications"
                            aria-expanded={isNotifOpen}
                        >
                            <FaBell className="text-base sm:text-lg" />
                            <span className="absolute top-2 right-2 w-2 h-2 bg-[#f77704] rounded-full border-2 border-white shadow-sm">
                                <span className="absolute inset-0 rounded-full bg-[#f77704] animate-ping opacity-75"></span>
                            </span>
                        </button>

                        {/* Popup Container */}
                        {isNotifOpen && (
                            <div className="avg-panel avg-admin-notifications absolute right-0 mt-3 w-[320px] sm:w-[380px] bg-white rounded-2xl shadow-[0_15px_50px_-10px_rgba(0,0,0,0.15)] border border-slate-100 z-50 animate-in fade-in slide-in-from-top-4 duration-200 overflow-hidden">
                                <SuperAdminNotificationCom />
                            </div>
                        )}
                    </div>

                    {/* Vertical Divider */}
                    <div className="hidden md:block w-px h-8 bg-slate-200/80"></div>

                    {/* Profile */}
                    <div
                        onClick={() => navigate('/superadmin/profile')}
                        role="button"
                        tabIndex={0}
                        aria-label="Open Super Admin profile"
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.currentTarget.click();
                            }
                        }}
                        className="flex items-center gap-2 sm:gap-3 cursor-pointer group rounded-xl px-1 py-1 md:pl-2 hover:bg-slate-50 transition-colors"
                    >
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden ring-2 ring-[#0437cc]/15 group-hover:ring-[#0437cc]/40 transition-all">
                                <img
                                    src={user?.profile_photo || `https://ui-avatars.com/api/?name=${user?.full_name || user?.first_name || 'Super+Admin'}&background=0437cc&color=fff`}
                                    alt="Admin Profile"
                                    className="w-full h-full object-cover"
                                />
                            </div>
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white"></span>
                        </div>
                        <div className="hidden sm:block min-w-0 pr-1">
                            <p className="text-[13px] font-bold text-[#010a1f] group-hover:text-[#0437cc] transition-colors truncate max-w-[110px] lg:max-w-[160px] leading-tight">
                                {user?.full_name || user?.first_name || 'Super Admin'}
                            </p>
                            <p className="text-[10.5px] text-slate-500 truncate max-w-[110px] lg:max-w-[160px] mt-0.5">
                                System Administrator
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default SuperAdminNavbar;