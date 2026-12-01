import AuthenticationLayout from './AuthenticationLayout';
import { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams, Navigate } from 'react-router-dom';
import axios from 'axios';
import {
    FaUser, FaLock, FaSignInAlt, FaUserTie,
    FaShieldAlt, FaArrowLeft, FaEye, FaEyeSlash, FaEnvelope, FaKey
} from 'react-icons/fa';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';

const VALID_ROLES = ['employee', 'hr', 'coordinator'];

const CommonLogin = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { login, user, loading: authLoading } = useAuth();

    const getInitialRole = () => {
        const stateRole = location.state?.role?.toLowerCase();
        const queryRole = searchParams.get('role')?.toLowerCase();
        if (VALID_ROLES.includes(stateRole)) return stateRole;
        if (VALID_ROLES.includes(queryRole)) return queryRole;
        return 'employee';
    };

    const [loginRole, setLoginRole] = useState(getInitialRole);
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const [loginAttempts, setLoginAttempts] = useState(() => parseInt(localStorage.getItem('common_login_attempts')) || 0);
    const [blockCountdown, setBlockCountdown] = useState(0);

    const [flowView, setFlowView] = useState('login');
    const [forgotEmail, setForgotEmail] = useState('');
    const [forgotOtp, setForgotOtp] = useState('');
    const [forgotNewPwd, setForgotNewPwd] = useState('');

    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [focusedField, setFocusedField] = useState(null);

    useEffect(() => {
        const incomingRole = location.state?.role?.toLowerCase() || searchParams.get('role')?.toLowerCase();
        if (VALID_ROLES.includes(incomingRole)) {
            setLoginRole(incomingRole);
        }
    }, [location.state, searchParams]);

    useEffect(() => {
        const checkLockout = () => {
            const lockoutUntil = parseInt(localStorage.getItem('common_lockout_until'), 10);

            if (lockoutUntil && lockoutUntil > Date.now()) {
                const remainingSeconds = Math.ceil((lockoutUntil - Date.now()) / 1000);
                setBlockCountdown(remainingSeconds);
            } else if (lockoutUntil && lockoutUntil <= Date.now()) {
                localStorage.removeItem('common_lockout_until');
                localStorage.removeItem('common_login_attempts');
                setBlockCountdown(0);
                setLoginAttempts(0);
                if (error.includes('Too many') || error.includes('Security lock')) setError('');
            }
        };

        checkLockout();
        const timer = setInterval(checkLockout, 1000);
        return () => clearInterval(timer);
    }, [error]);

    if (authLoading) {
        return (
            <AuthenticationLayout>
                <div className="avg-auth-loading" role="status">
                <div className="w-10 h-10 border-3 border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin"></div>
                <p className="text-sm font-bold text-[#0437cc] uppercase tracking-widest">Loading Portal...</p>
                </div>
            </AuthenticationLayout>
        );
    }

    if (user) {
        if (user.role === 'employee') return <Navigate to="/employee" replace />;
        if (user.role === 'hr') return <Navigate to="/hr" replace />;
        if (user.role === 'coordinator') return <Navigate to="/coordinator" replace />;
        if (user.role === 'superadmin') return <Navigate to="/superadmin" replace />;
    }

    const handleLogin = async (e) => {
        e.preventDefault();
        if (blockCountdown > 0) return;

        setError('');
        setIsSubmitting(true);

        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
                identifier: identifier.trim(),
                password,
                role: loginRole
            });

            if (response.status === 200) {
                localStorage.removeItem('common_login_attempts');
                localStorage.removeItem('common_lockout_until');
                setLoginAttempts(0);

                login(response.data.user, response.data.token);

                if (loginRole === 'hr') navigate('/hr', { replace: true });
                else if (loginRole === 'coordinator') navigate('/coordinator', { replace: true });
                else navigate('/employee', { replace: true });
            }
        } catch (err) {
            let newAttempts = loginAttempts;

            if (err.response?.status === 429) newAttempts = 3;
            else newAttempts += 1;

            setLoginAttempts(newAttempts);
            localStorage.setItem('common_login_attempts', newAttempts);

            if (newAttempts >= 3) {
                const lockoutTime = Date.now() + 30000;
                localStorage.setItem('common_lockout_until', lockoutTime.toString());
                setBlockCountdown(30);
                setError('Too many failed attempts. Security lock initiated.');
            } else {
                setError(err.response?.data?.message || 'Failed to login. Please check your credentials.');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleRequestOtp = async (e) => {
        e.preventDefault();
        setError('');
        setSuccessMsg('');
        setIsSubmitting(true);
        try {
            await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/request-otp`, {
                email: forgotEmail.trim(),
                role: loginRole
            });

            setSuccessMsg('OTP sent to your email successfully.');
            setTimeout(() => {
                setSuccessMsg('');
                setFlowView('verify');
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to send OTP. Ensure email is correct.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setError('');
        setIsSubmitting(true);
        try {
            await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/verify-otp`, {
                email: forgotEmail.trim(),
                otp: forgotOtp.trim()
            });

            setFlowView('reset');
        } catch (err) {
            setError(err.response?.data?.message || 'Invalid or expired OTP.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (forgotNewPwd.length < 8 || forgotNewPwd.length > 128) {
            return setError('Password must be between 8 and 128 characters.');
        }

        setError('');
        setIsSubmitting(true);
        try {
            await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/reset-password`, {
                email: forgotEmail.trim(),
                role: loginRole,
                newPassword: forgotNewPwd
            });

            setSuccessMsg('Password has been reset successfully!');
            setTimeout(() => {
                setSuccessMsg('');
                setFlowView('login');
                setPassword('');
                setIdentifier(forgotEmail);
            }, 2000);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to reset password.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetToLogin = () => {
        setFlowView('login');
        setError('');
        setSuccessMsg('');
    };

    const roles = [
        { id: 'employee', label: 'Employee', icon: FaUser },
        { id: 'hr', label: 'HR', icon: FaUserTie },
        { id: 'coordinator', label: 'Coordinator', icon: FaShieldAlt },
    ];

    const getIdentifierLabel = () => {
        if (loginRole === 'employee') return 'Employee ID / Email';
        if (loginRole === 'coordinator') return 'Coordinator ID / Email';
        return 'Official Email';
    };

    const getIdentifierPlaceholder = () => {
        if (loginRole === 'employee') return 'AVG-2026-001 or email';
        if (loginRole === 'coordinator') return 'CRD-001 or email';
        return 'Enter your email address';
    };

    return (
        <AuthenticationLayout back={
            <button
                type="button"
                onClick={() => navigate('/')}
                className="avg-auth-back"
            >
                <FaArrowLeft className="text-xs" />
                <span className="hidden sm:inline">Home</span>
                <span className="sm:hidden">Back</span>
            </button>
        }>
            <div className="avg-auth-form">

                {flowView === 'login' && (
                    <>
                        <div className="mb-5 sm:mb-6 text-center">
                            <h2 className="text-lg sm:text-[20px] font-bold text-[#010a1f] leading-tight">Sign in</h2>
                            <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-1.5">Select your role to continue</p>
                        </div>

                        <div className="avg-auth-roles" role="group" aria-label="Account role">
                            {roles.map((r) => {
                                const Icon = r.icon;
                                const isActive = loginRole === r.id;
                                return (
                                    <button
                                        key={r.id}
                                        aria-pressed={isActive}
                                        type="button"
                                        disabled={blockCountdown > 0}
                                        onClick={() => { setLoginRole(r.id); setError(''); }}
                                        className={`flex-1 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 text-[10px] sm:text-[11px] font-bold rounded-xl transition-all ${isActive
                                            ? 'bg-white text-[#0437cc] shadow-sm shadow-[#0437cc]/10 ring-1 ring-[#0437cc]/10'
                                            : 'text-slate-500 hover:text-slate-700'
                                            } ${blockCountdown > 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                        <Icon className="w-3.5 h-3.5" />
                                        <span>{r.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <form onSubmit={handleLogin} className="space-y-4 sm:space-y-5">
                            <div className="space-y-1.5">
                                <label htmlFor="login-identifier" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">
                                    {getIdentifierLabel()}
                                </label>
                                <div className="relative group">
                                    <div className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors ${focusedField === 'identifier' ? 'text-[#0437cc]' : 'text-slate-400'}`}>
                                        <FaUser className="text-sm" />
                                    </div>
                                    <input id="login-identifier"
                                        type="text"
                                        name="identifier"
                                        value={identifier}
                                        onChange={(e) => { setIdentifier(e.target.value); setError(''); }}
                                        onFocus={() => setFocusedField('identifier')}
                                        onBlur={() => setFocusedField(null)}
                                        placeholder={getIdentifierPlaceholder()}
                                        required
                                        disabled={isSubmitting || blockCountdown > 0}
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] disabled:opacity-60 placeholder:text-slate-400 placeholder:font-normal"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <label htmlFor="login-password" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">Password</label>
                                    <button
                                        type="button"
                                        disabled={blockCountdown > 0}
                                        onClick={() => { setFlowView('request'); setError(''); }}
                                        className={`text-[10px] sm:text-[11px] font-bold text-[#0437cc] hover:underline focus:outline-none ${blockCountdown > 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                        Forgot?
                                    </button>
                                </div>
                                <div className="relative group">
                                    <div className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors ${focusedField === 'password' ? 'text-[#0437cc]' : 'text-slate-400'}`}>
                                        <FaLock className="text-sm" />
                                    </div>
                                    <input id="login-password"
                                        type={showPassword ? 'text' : 'password'}
                                        name="password"
                                        value={password}
                                        onChange={(e) => { setPassword(e.target.value); setError(''); }}
                                        onFocus={() => setFocusedField('password')}
                                        onBlur={() => setFocusedField(null)}
                                        placeholder="••••••••"
                                        required
                                        disabled={isSubmitting || blockCountdown > 0}
                                        className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] disabled:opacity-60 placeholder:text-slate-400"
                                    />
                                    <button
                                        type="button"
                                                                                    disabled={blockCountdown > 0}
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-[#0437cc] transition-colors disabled:opacity-50"
                                    >
                                        {showPassword ? <FaEyeSlash className="text-sm" /> : <FaEye className="text-sm" />}
                                    </button>
                                </div>
                            </div>

                            {error && (
                                <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-2xl text-xs font-semibold text-center border border-red-100 animate-in fade-in flex flex-col items-center justify-center gap-1">
                                    <div className="flex items-center justify-center gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span>
                                        {error}
                                    </div>
                                </div>
                            )}
                            {successMsg && (
                                <div className="bg-green-50 text-green-700 p-3 rounded-2xl text-xs font-semibold text-center border border-green-100 animate-in fade-in flex items-center justify-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0"></span>
                                    {successMsg}
                                </div>
                            )}

                            <div className="pt-2 sm:pt-3">
                                <Button
                                    type="submit"
                                    variant={blockCountdown > 0 ? 'danger' : 'primary'}
                                    disabled={isSubmitting || blockCountdown > 0}
                                    className={`avg-action w-full !py-3.5 !text-[13px] sm:!text-sm ${blockCountdown > 0 ? 'bg-red-50 text-red-500 border-red-100 cursor-not-allowed opacity-100' : 'shadow-lg shadow-[#0437cc]/25'}`}
                                >
                                    {isSubmitting ? (
                                        <span className="flex items-center justify-center gap-2">
                                            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                                            Authenticating...
                                        </span>
                                    ) : blockCountdown > 0 ? (
                                        <span className="flex items-center justify-center gap-2 font-bold text-white tracking-wider">
                                            <FaLock className="text-sm" /> LOCKED ({blockCountdown}s)
                                        </span>
                                    ) : (
                                        <span className="flex items-center justify-center gap-2">
                                            <FaSignInAlt className="text-sm" /> Sign In to Portal
                                        </span>
                                    )}
                                </Button>
                            </div>
                        </form>
                    </>
                )}

                {flowView === 'request' && (
                    <div className="avg-auth-step">
                        <div className="mb-6 text-center">
                            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                                <FaEnvelope className="text-[#0437cc] text-lg" />
                            </div>
                            <h2 className="text-lg sm:text-[20px] font-bold text-[#010a1f] leading-tight">Forgot password</h2>
                            <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-1.5">Select your role and enter your registered email.</p>
                        </div>

                        <div className="avg-auth-roles" role="group" aria-label="Account role">
                            {roles.map((r) => {
                                const isActive = loginRole === r.id;
                                return (
                                    <button
                                        key={r.id}
                                        aria-pressed={isActive}
                                        type="button"
                                        onClick={() => setLoginRole(r.id)}
                                        className={`flex-1 flex justify-center py-2 text-[11px] font-bold rounded-xl transition-all ${isActive ? 'bg-white text-[#0437cc] shadow-sm' : 'text-slate-500'}`}
                                    >
                                        {r.label}
                                    </button>
                                );
                            })}
                        </div>

                        <form onSubmit={handleRequestOtp} className="space-y-5">
                            <div className="space-y-1.5">
                                <label htmlFor="recovery-email" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">Registered Email</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                                        <FaEnvelope className="text-sm" />
                                    </div>
                                    <input id="recovery-email"
                                        type="email"
                                        value={forgotEmail}
                                        onChange={(e) => { setForgotEmail(e.target.value); setError(''); }}
                                        placeholder="name@avgprimetech.com"
                                        required
                                        disabled={isSubmitting}
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] placeholder:text-slate-400 placeholder:font-normal"
                                    />
                                </div>
                            </div>

                            {error && <div role="alert" className="text-red-600 text-xs font-semibold text-center bg-red-50 border border-red-100 rounded-xl p-2.5">{error}</div>}
                            {successMsg && <div role="status" className="text-green-600 text-xs font-semibold text-center bg-green-50 border border-green-100 rounded-xl p-2.5">{successMsg}</div>}

                            <div className="pt-2 flex flex-col gap-3">
                                <Button type="submit" variant="primary" disabled={isSubmitting} fullWidth className="avg-action !py-3 shadow-lg shadow-[#0437cc]/25">
                                    {isSubmitting ? 'Sending...' : 'Send Recovery OTP'}
                                </Button>
                                <button type="button" onClick={resetToLogin} className="text-xs font-bold text-slate-500 hover:text-[#010a1f] transition-colors">
                                    ← Back to Login
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {flowView === 'verify' && (
                    <div className="avg-auth-step">
                        <div className="mb-6 text-center">
                            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                                <FaKey className="text-[#0437cc] text-lg" />
                            </div>
                            <h2 className="text-lg sm:text-[20px] font-bold text-[#010a1f] leading-tight">Verify your code</h2>
                            <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-1.5 leading-relaxed">
                                Enter the 6-digit OTP sent to<br />
                                <strong className="text-[#0437cc] break-all">{forgotEmail}</strong>
                            </p>
                        </div>

                        <form onSubmit={handleVerifyOtp} className="space-y-5">
                            <div className="space-y-1.5">
                                <label htmlFor="recovery-code" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">One-Time Password (OTP)</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                                        <FaKey className="text-sm" />
                                    </div>
                                    <input id="recovery-code"
                                        type="text"
                                        maxLength="6"
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        value={forgotOtp}
                                        onChange={(e) => { setForgotOtp(e.target.value); setError(''); }}
                                        placeholder="123456"
                                        required
                                        disabled={isSubmitting}
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-lg tracking-[0.5em] font-bold text-center focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] placeholder:text-slate-300 placeholder:tracking-widest"
                                    />
                                </div>
                            </div>

                            {error && <div role="alert" className="text-red-600 text-xs font-semibold text-center bg-red-50 border border-red-100 rounded-xl p-2.5">{error}</div>}

                            <div className="pt-2 flex flex-col gap-3">
                                <Button type="submit" variant="primary" disabled={isSubmitting} fullWidth className="avg-action !py-3 shadow-lg shadow-[#0437cc]/25">
                                    {isSubmitting ? 'Verifying...' : 'Verify OTP'}
                                </Button>
                                <button type="button" onClick={resetToLogin} className="text-xs font-bold text-slate-500 hover:text-[#010a1f] transition-colors">
                                    Cancel Request
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {flowView === 'reset' && (
                    <div className="avg-auth-step">
                        <div className="mb-6 text-center">
                            <div className="w-12 h-12 rounded-2xl bg-green-50 border border-green-100 flex items-center justify-center mx-auto mb-3">
                                <FaLock className="text-green-600 text-lg" />
                            </div>
                            <h2 className="text-lg sm:text-[20px] font-bold text-[#010a1f] leading-tight">Set a new password</h2>
                            <p className="text-xs sm:text-[13px] text-slate-500 font-medium mt-1.5">Set a strong, secure password for your account.</p>
                        </div>

                        <form onSubmit={handleResetPassword} className="space-y-5">
                            <div className="space-y-1.5">
                                <label htmlFor="recovery-password" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">New Password</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                                        <FaLock className="text-sm" />
                                    </div>
                                    <input id="recovery-password"
                                        type={showPassword ? 'text' : 'password'}
                                        value={forgotNewPwd}
                                        onChange={(e) => { setForgotNewPwd(e.target.value); setError(''); }}
                                        placeholder="Min. 8 characters"
                                        required
                                        disabled={isSubmitting}
                                        className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] placeholder:text-slate-400 placeholder:font-normal"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-[#0437cc] transition-colors"
                                    >
                                        {showPassword ? <FaEyeSlash className="text-sm" /> : <FaEye className="text-sm" />}
                                    </button>
                                </div>
                            </div>

                            {error && <div role="alert" className="text-red-600 text-xs font-semibold text-center bg-red-50 border border-red-100 rounded-xl p-2.5">{error}</div>}

                            {successMsg && (
                                <div role="status" className="text-green-600 bg-green-50 border border-green-100 rounded-lg p-2.5">
                                    {successMsg}
                                </div>
                            )}

                            <div className="pt-2">
                                <Button type="submit" variant="primary" disabled={isSubmitting} fullWidth className="avg-action !py-3 shadow-lg shadow-[#0437cc]/25">
                                    {isSubmitting ? 'Updating...' : 'Set New Password'}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}

            </div>

            <div className="flex flex-col items-center gap-1 sm:gap-2 mt-6 sm:mt-8">
                <p className="text-center text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-widest">
                    © {new Date().getFullYear()} AVG Prime Tech
                </p>
            </div>
        </AuthenticationLayout>
    );
};

export default CommonLogin;