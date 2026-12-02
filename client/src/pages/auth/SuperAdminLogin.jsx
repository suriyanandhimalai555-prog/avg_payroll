import AuthenticationLayout from './AuthenticationLayout';
import { useState, useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import { FaEnvelope, FaLock, FaShieldAlt, FaArrowLeft } from 'react-icons/fa';

const SuperAdminLogin = () => {
    const [credentials, setCredentials] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    
    const [loginAttempts, setLoginAttempts] = useState(() => parseInt(localStorage.getItem('sa_login_attempts')) || 0);
    const [blockCountdown, setBlockCountdown] = useState(0);

    const { login, user, loading: authLoading } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        const checkLockout = () => {
            const lockoutUntil = parseInt(localStorage.getItem('sa_lockout_until'), 10);
            
            if (lockoutUntil && lockoutUntil > Date.now()) {
                const remainingSeconds = Math.ceil((lockoutUntil - Date.now()) / 1000);
                setBlockCountdown(remainingSeconds);
            } else if (lockoutUntil && lockoutUntil <= Date.now()) {
                localStorage.removeItem('sa_lockout_until');
                localStorage.removeItem('sa_login_attempts');
                setBlockCountdown(0);
                setLoginAttempts(0);
                if (error.includes('Too many')) setError('');
            }
        };

        checkLockout(); 
        const timer = setInterval(checkLockout, 1000); 
        
        return () => clearInterval(timer);
    }, [error]);

    if (authLoading) {
        return (
            <AuthenticationLayout admin>
                <div className="avg-auth-loading" role="status">
                <div className="w-10 h-10 border-3 border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin"></div>
                <p className="text-sm font-bold text-[#0437cc] uppercase tracking-widest">Loading Portal...</p>
                </div>
            </AuthenticationLayout>
        );
    }

    if (user && user.role === 'superadmin') {
        return <Navigate to="/superadmin" replace />;
    }

    const handleChange = (e) => {
        setCredentials({ ...credentials, [e.target.name]: e.target.value });
        if (error) setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (blockCountdown > 0) return;

        setIsLoading(true);
        setError('');

        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
                identifier: credentials.email.trim(),
                password: credentials.password,
                role: 'superadmin'
            }); 

            localStorage.removeItem('sa_login_attempts');
            localStorage.removeItem('sa_lockout_until');
            setLoginAttempts(0);
            
            login(response.data.user, response.data.token);
            navigate('/superadmin', { replace: true });

        } catch (err) {
            let newAttempts = loginAttempts;

            if (err.response?.status === 429) newAttempts = 3;
            else newAttempts += 1;

            setLoginAttempts(newAttempts);
            localStorage.setItem('sa_login_attempts', newAttempts);
            
            if (newAttempts >= 3) {
                const lockoutTime = Date.now() + 30000;
                localStorage.setItem('sa_lockout_until', lockoutTime.toString());
                setBlockCountdown(30);
                setError('Too many failed attempts. Security lock initiated.');
            } else {
                setError(err.response?.data?.message || 'Authentication failed. Please check your credentials.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthenticationLayout admin back={
            <button
                type="button"
                onClick={() => navigate('/login')}
                className="avg-auth-back"
            >
                <FaArrowLeft className="text-xs" />
                <span>Back to staff sign-in</span>
            </button>
        }>
            <div className="avg-auth-form">
                <div className="avg-auth-section">
                    <h1>Super Admin sign-in</h1>
                    <p>Sign in with your administrator credentials.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">

                    {error && (
                        <div role="alert" className="bg-red-50 text-red-600 p-3.5 rounded-2xl text-xs sm:text-[13px] font-semibold border border-red-100 flex items-start gap-2.5 animate-in fade-in">
                            <span className="w-5 h-5 rounded-full bg-red-100 flex items-center justify-center shrink-0 text-red-600 text-[10px] font-black mt-0.5">!</span>
                            <p className="leading-relaxed">{error}</p>
                        </div>
                    )}

                    <div className="space-y-5">
                        <div className="space-y-1.5">
                            <label htmlFor="email" className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Admin email
                            </label>
                            <Input
                                type="email"
                                name="email"
                                autoComplete="username"
                                placeholder="superadmin@company.com"
                                icon={FaEnvelope}
                                value={credentials.email}
                                onChange={handleChange}
                                required
                                disabled={isLoading || blockCountdown > 0}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="password" className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                                Password
                            </label>
                            <Input
                                type="password"
                                accessiblePasswordToggle
                                name="password"
                                autoComplete="current-password"
                                placeholder="Enter your password"
                                icon={FaLock}
                                value={credentials.password}
                                onChange={handleChange}
                                required
                                disabled={isLoading || blockCountdown > 0}
                            />
                        </div>
                    </div>

                    <div className="pt-2">
                        <Button
                            type="submit"
                            variant={blockCountdown > 0 ? "danger" : "primary"}
                            fullWidth
                            className={`avg-action !py-3.5 !text-sm ${blockCountdown > 0 ? 'bg-red-50 text-red-500 border-red-100 cursor-not-allowed opacity-100' : 'shadow-lg shadow-[#0437cc]/25'}`}
                            disabled={isLoading || blockCountdown > 0}
                        >
                            {isLoading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                                    Authenticating...
                                </span>
                            ) : blockCountdown > 0 ? (
                                <span className="flex items-center justify-center gap-2 font-bold text-red-600 tracking-wider">
                                    <FaLock className="text-sm" /> LOCKED ({blockCountdown}s)
                                </span>
                            ) : (
                                <span className="flex items-center justify-center gap-2">
                                    <FaShieldAlt className="text-sm" /> Sign in as Super Admin
                                </span>
                            )}
                        </Button>
                    </div>
                </form>
            </div>

        </AuthenticationLayout>
    );
};

export default SuperAdminLogin;