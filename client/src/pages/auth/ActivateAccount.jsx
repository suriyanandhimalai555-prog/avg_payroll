import AuthenticationLayout from './AuthenticationLayout';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useParams } from 'react-router-dom';
import axios from 'axios';
import { FaLock, FaCheckCircle, FaExclamationCircle, FaEye, FaEyeSlash, FaArrowRight } from 'react-icons/fa';
import Button from '../../components/common/Button';

const ActivateAccount = () => {
    const [searchParams] = useSearchParams();
    const params = useParams();
    const rawToken = searchParams.get('token') || params.token || '';
    const token = rawToken ? rawToken.replace(/^["']|["']$/g, '').trim() : '';

    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        password: '',
        confirmPassword: ''
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [focusedField, setFocusedField] = useState(null);

    const [status, setStatus] = useState({
        loading: false,
        error: '',
        success: false
    });

    useEffect(() => {
        if (!token) {
            setStatus(prev => ({
                ...prev,
                error: 'Invalid activation link. No activation token provided.'
            }));
        }
    }, [token]);

    const handleInputChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        setStatus(prev => ({ ...prev, error: '' }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!token) {
            return setStatus({ ...status, error: 'Invalid activation link. No activation token provided.' });
        }

        if (formData.password !== formData.confirmPassword) {
            return setStatus({ ...status, error: 'Passwords do not match.' });
        }

        if (formData.password.length < 8) {
            return setStatus({ ...status, error: 'Password must be at least 8 characters long.' });
        }

        setStatus({ ...status, loading: true, error: '' });

        try {
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL}/api/auth/activate`,
                {
                    token,
                    password: formData.password
                },
                {
                    headers: { 'Content-Type': 'application/json' }
                }
            );

            if (response.status === 200) {
                setStatus({ loading: false, error: '', success: true });
                setTimeout(() => {
                    navigate('/login');
                }, 3000);
            }
        } catch (error) {
            const errorMsg = error.response?.data?.message || 'Failed to activate account. Please try again.';
            setStatus({ loading: false, error: errorMsg, success: false });
        }
    };

    const getRoleTitle = () => 'Account';

    const getPasswordStrength = () => {
        const pwd = formData.password;
        if (!pwd) return { level: 0, text: '', color: '' };
        let score = 0;
        if (pwd.length >= 8) score++;
        if (/[A-Z]/.test(pwd)) score++;
        if (/[0-9]/.test(pwd)) score++;
        if (/[^A-Za-z0-9]/.test(pwd)) score++;

        if (score <= 1) return { level: 1, text: 'Weak', color: 'bg-red-500', textColor: 'text-red-600' };
        if (score === 2) return { level: 2, text: 'Fair', color: 'bg-orange-500', textColor: 'text-orange-600' };
        if (score === 3) return { level: 3, text: 'Good', color: 'bg-[#0437cc]', textColor: 'text-[#0437cc]' };
        return { level: 4, text: 'Strong', color: 'bg-green-500', textColor: 'text-green-600' };
    };

    const strength = getPasswordStrength();

    if (status.success) {
        return (
            <AuthenticationLayout>
                <div className="avg-auth-form avg-auth-success" role="status">
                    <FaCheckCircle className="text-green-600" aria-hidden="true" />
                    <h2 className="text-2xl font-bold text-[#010a1f] mb-2">Account Activated!</h2>
                    <p className="text-sm text-slate-500 mb-6 leading-relaxed">
                        Your password has been set successfully. You will be redirected to the login page momentarily.
                    </p>

                    <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mb-6">
                        <div className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full" style={{ width: '100%', animation: 'progress 3s linear' }}></div>
                    </div>

                    <Button variant="primary" fullWidth onClick={() => navigate('/login')} className="avg-action !py-3 shadow-lg shadow-[#0437cc]/25">
                        <span className="flex items-center justify-center gap-2">
                            Go to Login Now <FaArrowRight />
                        </span>
                    </Button>
                </div>

                <style>{`
                    @keyframes progress {
                        from { width: 0%; }
                        to { width: 100%; }
                    }
                `}</style>
            </AuthenticationLayout>
        );
    }

    return (
        <AuthenticationLayout>
            <div className="avg-auth-form">
                <div className="text-center mb-7">
                    <h1 className="text-lg sm:text-xl font-bold text-[#010a1f]">
                        Activate {getRoleTitle()}
                    </h1>
                    <p className="text-xs sm:text-[13px] text-slate-500 mt-2 leading-relaxed">
                        Set your password to activate portal access for
                        <br />
                        <strong className="text-[#0437cc] break-all">{formData.email || 'your account'}</strong>
                    </p>
                </div>

                {status.error && (
                    <div role="alert" className="mb-5 p-3.5 flex gap-2.5 items-start text-xs sm:text-[13px] font-semibold text-red-600 bg-red-50 border border-red-100 rounded-2xl animate-in fade-in slide-in-from-top-2">
                        <FaExclamationCircle className="mt-0.5 shrink-0 text-sm" />
                        <p className="leading-relaxed">{status.error}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <label htmlFor="activation-password" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">
                            New Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative group">
                            <div className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors ${focusedField === 'password' ? 'text-[#0437cc]' : 'text-slate-400'}`}>
                                <FaLock className="text-sm" />
                            </div>
                            <input id="activation-password"
                                type={showPassword ? 'text' : 'password'}
                                name="password"
                                value={formData.password}
                                onChange={handleInputChange}
                                onFocus={() => setFocusedField('password')}
                                onBlur={() => setFocusedField(null)}
                                disabled={status.loading}
                                required
                                placeholder="Minimum 8 characters"
                                className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] disabled:opacity-60 placeholder:text-slate-400 placeholder:font-normal"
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

                        {formData.password && (
                            <div className="space-y-1.5 pt-1.5 animate-in fade-in">
                                <div className="flex gap-1">
                                    {[1, 2, 3, 4].map((level) => (
                                        <div
                                            key={level}
                                            className={`h-1 flex-1 rounded-full transition-all duration-300 ${level <= strength.level ? strength.color : 'bg-slate-200'
                                                }`}
                                        ></div>
                                    ))}
                                </div>
                                <p className={`text-[10px] font-bold uppercase tracking-wider ${strength.textColor}`}>
                                    {strength.text} Password
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="activation-confirm-password" className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider">
                            Confirm Password <span className="text-red-500">*</span>
                        </label>
                        <div className="relative group">
                            <div className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors ${focusedField === 'confirmPassword' ? 'text-[#0437cc]' : 'text-slate-400'}`}>
                                <FaLock className="text-sm" />
                            </div>
                            <input id="activation-confirm-password"
                                type={showConfirmPassword ? 'text' : 'password'}
                                name="confirmPassword"
                                value={formData.confirmPassword}
                                onChange={handleInputChange}
                                onFocus={() => setFocusedField('confirmPassword')}
                                onBlur={() => setFocusedField(null)}
                                disabled={status.loading}
                                required
                                placeholder="Re-enter your password"
                                className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-[#0437cc]/10 focus:border-[#0437cc] focus:bg-white transition-all outline-none text-[#010a1f] disabled:opacity-60 placeholder:text-slate-400 placeholder:font-normal"
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-[#0437cc] transition-colors"
                            >
                                {showConfirmPassword ? <FaEyeSlash className="text-sm" /> : <FaEye className="text-sm" />}
                            </button>
                        </div>

                        {formData.confirmPassword && formData.password && (
                            <p className={`text-[10px] font-bold flex items-center gap-1.5 pt-1 ${formData.password === formData.confirmPassword ? 'text-green-600' : 'text-red-500'}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${formData.password === formData.confirmPassword ? 'bg-green-500' : 'bg-red-500'}`}></span>
                                {formData.password === formData.confirmPassword ? 'Passwords match' : 'Passwords do not match'}
                            </p>
                        )}
                    </div>

                    <div className="pt-3">
                        <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            fullWidth
                            disabled={status.loading}
                            className="avg-action shadow-lg shadow-[#0437cc]/25"
                        >
                            {status.loading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                                    Activating...
                                </span>
                            ) : (
                                <span className="flex items-center justify-center gap-2">
                                    Activate Account <FaArrowRight className="text-sm" />
                                </span>
                            )}
                        </Button>
                    </div>
                </form>
            </div>

            <div className="flex flex-col items-center gap-2 mt-6 sm:mt-8">
                <p className="text-center text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-widest">
                    © {new Date().getFullYear()} AVG Prime Tech
                </p>
            </div>
        </AuthenticationLayout>
    );
};

export default ActivateAccount;