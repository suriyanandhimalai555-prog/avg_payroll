import WorkspaceNotificationBell from '../workspace/WorkspaceNotificationBell';
import { ThemeSwitcher, WorkspaceBreadcrumbs, WorkspaceProfile } from '../workspace/WorkspaceNavigation';
import { useState, useEffect, useCallback } from 'react';
import {
    FaAlignLeft, FaMapMarkerAlt,
    FaExclamationTriangle, FaCrown, FaUserTie
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const CoordinatorsNavbar = ({
    toggleDesktopSidebar,
    isDesktopCollapsed,
    locationStatus: propLocationStatus,
    onRequestLocation: propOnRequestLocation,
    isRequestingLocation: propIsRequestingLocation
}) => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [internalLocationStatus, setInternalLocationStatus] = useState('checking');
    const [internalIsRequesting, setInternalIsRequesting] = useState(false);

    const isControlled = propLocationStatus !== undefined;
    const locationStatus = isControlled ? propLocationStatus : internalLocationStatus;
    const isRequestingLocation = propIsRequestingLocation !== undefined ? propIsRequestingLocation : internalIsRequesting;

    const requestLocationInternal = useCallback(() => {
        if (!navigator.geolocation) {
            setInternalLocationStatus('denied');
            return;
        }

        setInternalIsRequesting(true);
        navigator.geolocation.getCurrentPosition(
            () => {
                setInternalLocationStatus('granted');
                setInternalIsRequesting(false);
            },
            (error) => {
                if (error.code === 1) {
                    setInternalLocationStatus('denied');
                } else {
                    setInternalLocationStatus('prompt');
                }
                setInternalIsRequesting(false);
            },
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 30000 }
        );
    }, []);

    useEffect(() => {
        if (isControlled) return;

        if (!navigator.geolocation) {
            setInternalLocationStatus('denied');
            return;
        }

        let permStatusObj = null;

        if (navigator.permissions && navigator.permissions.query) {
            navigator.permissions.query({ name: 'geolocation' })
                .then((result) => {
                    permStatusObj = result;
                    setInternalLocationStatus(result.state);
                    if (result.state === 'prompt') {
                        requestLocationInternal();
                    }

                    result.onchange = () => {
                        setInternalLocationStatus(result.state);
                    };
                })
                .catch(() => {
                    requestLocationInternal();
                });
        } else {
            requestLocationInternal();
        }

        return () => {
            if (permStatusObj) permStatusObj.onchange = null;
        };
    }, [isControlled, requestLocationInternal]);

    const handleGpsClick = () => {
        if (locationStatus === 'granted' || isRequestingLocation) return;
        if (propOnRequestLocation) {
            propOnRequestLocation();
        } else {
            requestLocationInternal();
        }
    };

    const isGpsGranted = locationStatus === 'granted';
    const isHead = user?.coordinator_level === 'Coordinator Head';
    const roleLabel = isHead ? 'Coordinator Head' : 'Coordinator';

    return (
        <header className="avg-navbar" data-tour="workspace-navigation">
            <div className="avg-toolbar">
                <div className="avg-toolbar-main flex items-center gap-2.5 sm:gap-3 lg:gap-5 flex-1 min-w-0">
                    <button type="button" aria-label="Open dashboard"
                        onClick={() => navigate('/coordinator')}
                        className="avg-toolbar-brand lg:hidden flex items-center gap-2.5 cursor-pointer min-w-0"
                    >
                        <img
                            src="/logo.jpg"
                            alt="AVG Logo"
                            className="w-9 h-9 object-cover rounded-xl shadow-sm ring-1 ring-slate-200/70 shrink-0"
                        />
                        <div className="min-w-0 leading-tight">
                            <span className="block font-bold text-[#010a1f] text-sm sm:text-base tracking-tight truncate">
                                AVG <span className="text-[#f77704]">Payroll</span>
                            </span>
                            <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold truncate ${
                                    isHead ? 'text-[#f77704]' : 'text-[#0437cc]'
                                }`}
                            >
                                {isHead ? <FaCrown className="text-[9px] shrink-0" /> : <FaUserTie className="text-[9px] shrink-0" />}
                                <span className="truncate">{roleLabel}</span>
                            </span>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={toggleDesktopSidebar}
                        className="avg-action hidden lg:flex items-center justify-center w-10 h-10 text-slate-600 hover:text-[#0437cc] hover:bg-slate-100/80 active:scale-95 rounded-xl transition-all shrink-0"
                        aria-label="Toggle sidebar"
                    >
                        <FaAlignLeft className={`text-lg transition-transform duration-300 ${isDesktopCollapsed ? 'rotate-180' : ''}`} />
                    </button>

                    <WorkspaceBreadcrumbs />
                </div>

                <div className="avg-toolbar-actions flex items-center gap-1.5 sm:gap-3 lg:gap-4 shrink-0">
                    <ThemeSwitcher />
                    <WorkspaceNotificationBell />
                    <span
                        className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border shrink-0 ${
                            isHead
                                ? 'bg-orange-50 text-[#f77704] border-orange-200'
                                : 'bg-blue-50 text-[#0437cc] border-blue-200'
                        }`}
                    >
                        {isHead ? (
                            <FaCrown className="text-[11px] shrink-0" />
                        ) : (
                            <FaUserTie className="text-[11px] shrink-0" />
                        )}
                        <span>{roleLabel}</span>
                    </span>

                    <button
                        type="button"
                        onClick={handleGpsClick}
                        disabled={isRequestingLocation}
                        title={isGpsGranted ? 'Location Access Active' : 'Click to enable mandatory GPS location access'}
                        className={`avg-action inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl text-[11px] font-bold border transition-all shrink-0 ${
                            isGpsGranted
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default'
                                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 cursor-pointer'
                        }`}
                    >
                        {isGpsGranted ? (
                            <>
                                <FaMapMarkerAlt className="text-xs shrink-0" />
                                <span className="hidden sm:inline">Active</span>
                            </>
                        ) : (
                            <>
                                <FaExclamationTriangle className="text-xs shrink-0" />
                                <span className="hidden sm:inline">
                                    {isRequestingLocation ? 'Locating...' : 'Enable GPS'}
                                </span>
                            </>
                        )}
                    </button>

                    <div className="hidden xl:inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                        {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>

                    <div className="hidden lg:block w-px h-8 bg-slate-200/80"></div>

                    <WorkspaceProfile href="/coordinator/profile" loginPath="/login?role=coordinator" name={[user?.first_name, user?.last_name].filter(Boolean).join(' ') || roleLabel} subtitle={user?.coordinator_id}>
                        <span className="flex min-w-0 items-center gap-2 px-1 py-1">
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden ring-2 ring-[#0437cc]/15 group-hover:ring-[#0437cc]/40 transition-all">
                                <img
                                    src={user?.profile_photo || `https://ui-avatars.com/api/?name=${user?.first_name || 'C'}+${user?.last_name || ''}&background=f1f5f9&color=0437cc`}
                                    alt={`${user?.first_name || ''} ${user?.last_name || ''}`}
                                    className="w-full h-full object-cover"
                                />
                            </div>
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-green-500 border-2 border-white"></span>
                        </div>
                        <div className="hidden sm:block min-w-0 pr-1">
                            <p className="text-[13px] font-bold text-[#010a1f] group-hover:text-[#0437cc] transition-colors truncate max-w-[110px] lg:max-w-[160px] leading-tight">
                                {user?.first_name} {user?.last_name}
                            </p>
                            <p className="text-[10.5px] text-slate-500 truncate max-w-[110px] lg:max-w-[160px] mt-0.5">
                                ID: {user?.coordinator_id || user?.email}
                            </p>
                        </div>
                        </span>
                    </WorkspaceProfile>
                </div>
            </div>
        </header>
    );
};

export default CoordinatorsNavbar;