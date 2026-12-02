import { FaCogs, FaGlobe, FaShieldAlt } from 'react-icons/fa';
import Input from '../../common/Input';
import Select from '../../common/Select';
import OfficeLocationSettings from './OfficeLocationSettings';

function UnavailableSetting({ label, name, description, type }) {
    return (
        <div className="space-y-2">
            {type === 'number' ? (
                <Input label={label} name={name} type={type} value="" placeholder="Unavailable" disabled />
            ) : (
                <Select label={label} name={name} value="" placeholder="Unavailable" disabled />
            )}
            <p className="text-sm text-slate-600">{description}</p>
        </div>
    );
}

const SuperAdminSystemSettingsCom = () => (
    <div className="space-y-6 pb-8">
        <div className="avg-page-header p-6">
            <h1 className="text-2xl font-bold text-[#010a1f] tracking-tight flex items-center gap-2">
                <FaCogs className="text-[#0437cc]" /> System Settings
            </h1>
        </div>

        <section aria-labelledby="system-localization-title" className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <FaGlobe className="text-[#0437cc] text-lg" />
                <h2 id="system-localization-title" className="text-base font-bold text-[#010a1f]">Localization & Display</h2>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                <UnavailableSetting label="Company Timezone" name="timezone"
                    description="Attendance uses the organization timezone configured on the server." />
                <UnavailableSetting label="System Date Format" name="dateFormat"
                    description="Date formats are set by each screen and report." />
                <UnavailableSetting label="Base Currency" name="currency"
                    description="Payroll uses its existing currency formatting on screens and payslips." />
                <UnavailableSetting label="Default Language" name="language"
                    description="The application interface is currently available in English." />
            </div>
        </section>

        <section aria-labelledby="system-security-title" className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <FaShieldAlt className="text-[#f77704] text-lg" />
                <h2 id="system-security-title" className="text-base font-bold text-[#010a1f]">Security & Access Control</h2>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                <UnavailableSetting label="Session Timeout (Minutes)" name="sessionTimeout" type="number"
                    description="Sign-in tokens expire after seven days. Sessions can also be revoked." />
                <UnavailableSetting label="Password Policy Enforcement" name="passwordPolicy"
                    description="Password requirements are defined by the existing activation and password flows." />
                <UnavailableSetting label="Two-Factor Authentication (2FA)" name="twoFactorAuth"
                    description="Verification codes are used for password recovery. Sign-in has no configurable 2FA policy." />
            </div>
        </section>

        <OfficeLocationSettings />
    </div>
);

export default SuperAdminSystemSettingsCom;
