import TeamLeaveRequests from '../components/leave/TeamLeaveRequests';
import CoordinatorTeamLeaveRequests from '../components/coordinator/CoordinatorTeamLeaveRequests';
import CoordinatorTeamVisitLogs from '../components/coordinator/CoordinatorTeamVisitLogs';
import { Routes, Route } from 'react-router-dom';

// Website & Auth
import Index from '../pages/website/Index';
import CommonLogin from '../pages/auth/CommonLogin';
import SuperAdminLogin from '../pages/auth/SuperAdminLogin';
import ActivateAccount from '../pages/auth/ActivateAccount';
import ProtectedRoute from './ProtectedRoute';

// Super Admin
import SuperAdminLayout from '../layouts/SuperAdminLayout';
import SuperAdminDashboard from '../pages/superadmin/SuperAdminDashboard';
// Superadmin Organization
import SuperAdminOrganizationOverview from '../pages/superadmin/organization/SuperAdminOrganizationOverview';
import SuperAdminCompanyProfile from '../pages/superadmin/organization/SuperAdminCompanyProfile';
import SuperAdminBranches from '../pages/superadmin/organization/SuperAdminBranches';
import SuperAdminDepartments from '../pages/superadmin/organization/SuperAdminDepartments';
import SuperAdminDesignations from '../pages/superadmin/organization/SuperAdminDesignations';
import SuperAdminLocations from '../pages/superadmin/organization/SuperAdminLocations';
// Superadmin Users
import SuperAdminHR from '../pages/superadmin/users/SuperAdminHR';
import SuperAdminManagers from '../pages/superadmin/users/SuperAdminManagers';
import SuperAdminCoordinator from '../pages/superadmin/users/SuperAdminCoordinator';
import SuperAdminEmployee from '../pages/superadmin/users/SuperAdminEmployee';
import SuperAdminEmployeeManagement from '../pages/superadmin/SuperAdminEmployeeManagement';
// Super Admin Payroll
import SuperAdminPayrollDashboard from '../pages/superadmin/payroll/SuperAdminPayrollDashboard';
import SuperAdminSalaryStructure from '../pages/superadmin/payroll/SuperAdminSalaryStructure';
import SuperAdminGeneratePayroll from '../pages/superadmin/payroll/SuperAdminGeneratePayroll';
import SuperAdminPayrollHistory from '../pages/superadmin/payroll/SuperAdminPayrollHistory';
import SuperAdminPayslips from '../pages/superadmin/payroll/SuperAdminPayslips';
// Super Admin Attendance
import SuperAdminAttendanceOverview from '../pages/superadmin/attendance/SuperAdminAttendanceOverview';
import SuperAdminWorkShifts from '../pages/superadmin/attendance/SuperAdminWorkShifts';
import SuperAdminAttendanceLogs from '../pages/superadmin/attendance/SuperAdminAttendanceLogs';
import SuperAdminLeaveManagement from '../pages/superadmin/attendance/SuperAdminLeaveManagement';
import SuperAdminLiveTracking from '../pages/superadmin/attendance/SuperAdminLiveTracking';
import SuperAdminClientVisitLogs from '../pages/superadmin/attendance/SuperAdminClientVisitLogs';
// Super Admin Leave Policies
import SuperAdminLeaveOverview from '../pages/superadmin/leave/SuperAdminLeaveOverview';
import SuperAdminLeavePolicies from '../pages/superadmin/leave/SuperAdminLeavePolicies';
import SuperAdminLeaveRequest from '../pages/superadmin/leave/SuperAdminLeaveRequest';
import SuperAdminAssignLeave from '../pages/superadmin/leave/SuperAdminAssignLeave';
import SuperAdminHolidays from '../pages/superadmin/leave/SuperAdminHolidays';
// Super Admin Expenses & Reimbursements
import SuperAdminExpensesReimbursements from '../pages/superadmin/SuperAdminExpensesReimbursements';
import SuperAdminLoansAdvances from '../pages/superadmin/SuperAdminLoansAdvances';
// Super Admin Reports
import SuperAdminPayrollReports from '../pages/superadmin/reports/SuperAdminPayrollReports';
import SuperAdminAttendanceReports from '../pages/superadmin/reports/SuperAdminAttendanceReports';
import SuperAdminEmployeeReports from '../pages/superadmin/reports/SuperAdminEmployeeReports';
import SuperAdminTaxReports from '../pages/superadmin/reports/SuperAdminTaxReports';
import SuperAdminFinancialReports from '../pages/superadmin/reports/SuperAdminFinancialReports';
// Super Admin Settings
import SuperAdminPayrollSettings from '../pages/superadmin/settings/SuperAdminPayrollSettings';
import SuperAdminTaxSettings from '../pages/superadmin/settings/SuperAdminTaxSettings';
import SuperAdminNotificationSettings from '../pages/superadmin/settings/SuperAdminNotificationSettings';
import SuperAdminSystemSettings from '../pages/superadmin/settings/SuperAdminSystemSettings';
import SuperAdminAppSettings from '../pages/superadmin/settings/SuperAdminAppSettings';

import SuperAdminAuditLogs from '../pages/superadmin/SuperAdminAuditLogs';
import SuperAdminProfile from '../pages/superadmin/SuperAdminProfile';

import SuperAdminNotification from '../pages/superadmin/SuperAdminNotification';

// HR 
import HRLayout from '../layouts/HRLayout';
import HRDashboard from '../pages/hr/HRDashboard';
import HRProfile from '../pages/hr/HRProfile';
import HRVirtualID from '../pages/hr/HRVirtualID';
import HREmployee from '../pages/hr/HREmployee';
import HRMyAttendance from '../pages/hr/HRMyAttendance';

// HR Employees Attendance
import HREmployeesAttendance from '../pages/hr/attendance/HREmployeesAttendance';
import HRAttendanceCorrections from '../pages/hr/attendance/HRAttendanceCorrections';
import HROvertimeRequests from '../pages/hr/attendance/HROvertimeRequests';

// HR Leave Management
import HRMyLeave from '../pages/hr/leave/HRMyLeave';
import HREmployeeLeaveRequests from '../pages/hr/leave/HREmployeeLeaveRequests';

import HRPayroll from '../pages/hr/HRPayroll';
import HRReports from '../pages/hr/HRReports';
import HRNotifications from '../pages/hr/HRNotifications';

// Coordinators
import CoordinatorsLayout from '../layouts/CoordinatorsLayout';
import CoordinatorsDashboard from '../pages/coordinator/CoordinatorsDashboard';
import CoordinatorsAttendance from '../pages/coordinator/CoordinatorsAttendance';
import CoordinatorMyCoordinators from '../pages/coordinator/CoordinatorMyCoordinators';
import CoordinatorCoordinatorsAttendance from '../pages/coordinator/CoordinatorCoordinatorsAttendance';
import CoordinatorsStateHeadsOverviews from '../pages/coordinator/CoordinatorsStateHeadsOverviews';
import CoordinatorLiveTracking from '../pages/coordinator/CoordinatorLiveTracking';
import CoordinatorClientVisit from '../pages/coordinator/CoordinatorClientVisit';
import CoordinatorMyProfile from '../pages/coordinator/CoordinatorMyProfile';
import CoordinatorSettings from '../pages/coordinator/CoordinatorSettings';

// Manager
import ManagerLayout from '../layouts/ManagerLayout';
import ManagerDashboard from '../pages/manager/ManagerDashboard';

// Employee
import EmployeeLayout from '../layouts/EmployeeLayout';
import EmployeeDashboard from '../pages/employee/EmployeeDashboard';
import EmployeeMyProfile from '../pages/employee/EmployeeMyProfile';
import EmployeeVirtualIDCom from '../pages/employee/EmployeeVirtualID';
import EmployeeAssets from '../pages/employee/EmployeeAssets';
import EmployeeAttendance from '../pages/employee/EmployeeAttendance';
import EmployeeLeaveManagement from '../pages/employee/EmployeeLeaveManagement';
import EmployeePayroll from '../pages/employee/EmployeePayroll';
import EmployeeReimbursements from '../pages/employee/EmployeeReimbursements';
import EmployeeLoansAdvances from '../pages/employee/EmployeeLoansAdvances';
import EmployeeDocuments from '../pages/employee/EmployeeDocuments';
import EmployeeNotifications from '../pages/employee/EmployeeNotifications';
import EmployeeSettings from '../pages/employee/EmployeeSettings';
import EmployeeClientVisit from '../pages/employee/EmployeeClientVisit';

const AppRoutes = () => {
    return (
        <Routes>
            <Route path="/" element={<Index />} />

            {/* Standard User Login */}
            <Route path="/login" element={<CommonLogin />} />

            {/* Super Admin Secret Portal */}
            <Route path="/portal/superadmin-secure-auth" element={<SuperAdminLogin />} />

            <Route path="/activate-account" element={<ActivateAccount />} />

            {/* SUPER ADMIN PROTECTED ROUTES */}
            <Route
                path="/superadmin"
                element={
                    <ProtectedRoute allowedRoles={['superadmin']}>
                        <SuperAdminLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<SuperAdminDashboard />} />
                <Route path='*' element={<SuperAdminDashboard />} />
                {/* Org */}
                <Route path="org/overview" element={<SuperAdminOrganizationOverview />} />
                <Route path="org/profile" element={<SuperAdminCompanyProfile />} />
                <Route path="org/branches" element={<SuperAdminBranches />} />
                <Route path="org/departments" element={<SuperAdminDepartments />} />
                <Route path="org/designations" element={<SuperAdminDesignations />} />
                <Route path="org/locations" element={<SuperAdminLocations />} />
                {/* Users */}
                <Route path="users/hr" element={<SuperAdminHR />} />
                <Route path="users/managers" element={<SuperAdminManagers />} />
                <Route path="users/coordinators" element={<SuperAdminCoordinator />} />
                <Route path="users/employees" element={<SuperAdminEmployee />} />

                <Route path="employee-management" element={<SuperAdminEmployeeManagement />} />

                {/* Payroll */}
                <Route path="payroll/dashboard" element={<SuperAdminPayrollDashboard />} />
                <Route path="payroll/structure" element={<SuperAdminSalaryStructure />} />
                <Route path="payroll/generate" element={<SuperAdminGeneratePayroll />} />
                <Route path="payroll/history" element={<SuperAdminPayrollHistory />} />
                <Route path="payroll/payslips" element={<SuperAdminPayslips />} />

                {/* Attendance */}
                <Route path="attendance/overview" element={<SuperAdminAttendanceOverview />} />
                <Route path="attendance/shifts" element={<SuperAdminWorkShifts />} />
                <Route path="attendance/logs" element={<SuperAdminAttendanceLogs />} />
                <Route path="attendance/leave" element={<SuperAdminLeaveManagement />} />
                <Route path="attendance/live-tracking" element={<SuperAdminLiveTracking />} />
                <Route path="attendance/client-visit-logs" element={<SuperAdminClientVisitLogs />} />

                {/* Leave Policies */}
                <Route path="leave/overview" element={<SuperAdminLeaveOverview />} />
                <Route path="leave/policies" element={<SuperAdminLeavePolicies />} />
                <Route path="leave/requests" element={<SuperAdminLeaveRequest />} />
                <Route path="leave/assign" element={<SuperAdminAssignLeave />} />
                <Route path="leave/holidays" element={<SuperAdminHolidays />} />

                {/* Expenses & Reimbursements */}
                <Route path="expenses" element={<SuperAdminExpensesReimbursements />} />
                <Route path="loans" element={<SuperAdminLoansAdvances />} />

                {/* Reports */}
                <Route path="reports/payroll" element={<SuperAdminPayrollReports />} />
                <Route path="reports/attendance" element={<SuperAdminAttendanceReports />} />
                <Route path="reports/employee" element={<SuperAdminEmployeeReports />} />
                <Route path="reports/tax" element={<SuperAdminTaxReports />} />
                <Route path="reports/financial" element={<SuperAdminFinancialReports />} />

                {/* Settings */}
                <Route path="settings/payroll" element={<SuperAdminPayrollSettings />} />
                <Route path="settings/tax" element={<SuperAdminTaxSettings />} />
                <Route path="settings/notifications" element={<SuperAdminNotificationSettings />} />
                <Route path="settings/system" element={<SuperAdminSystemSettings />} />
                <Route path="settings/app-version" element={<SuperAdminAppSettings />} />

                <Route path="audit-logs" element={<SuperAdminAuditLogs />} />
                <Route path="profile" element={<SuperAdminProfile />} />
                
                <Route path="notifications" element={<SuperAdminNotification />} />
            </Route>

            {/* HR Protected Routes */}
            <Route
                path="/hr"
                element={
                    <ProtectedRoute allowedRoles={['hr']}>
                        <HRLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<HRDashboard />} />
                <Route path='*' element={<HRDashboard />} />
                <Route path="profile" element={<HRProfile />} />
                <Route path="virtual-id" element={<HRVirtualID />} />
                <Route path="employees" element={<HREmployee />} />
                <Route path="my-attendance" element={<HRMyAttendance />} />
                {/* HR Attendance Management */}
                <Route path="attendance/employees" element={<HREmployeesAttendance />} />
                <Route path="attendance/corrections" element={<HRAttendanceCorrections />} />
                <Route path="attendance/overtime" element={<HROvertimeRequests />} />
                {/* HR Leave Management */}
                <Route path="leave/my-leave" element={<HRMyLeave />} />
                <Route path="leave/employee-requests" element={<HREmployeeLeaveRequests />} />

                <Route path="payroll" element={<HRPayroll />} />
                <Route path="reports" element={<HRReports />} />
                <Route path="notifications" element={<HRNotifications />} />
            </Route>

            <Route
                path="/coordinator"
                element={
                    <ProtectedRoute allowedRoles={['coordinator']}>
                        <CoordinatorsLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<CoordinatorsDashboard />} />
                <Route path="*" element={<CoordinatorsDashboard />} />
                <Route path='my-coordinators' element={<CoordinatorMyCoordinators />} />
                <Route path='attendance/my-attendance' element={<CoordinatorsAttendance />} />
                <Route path='attendance/coordinator-attendance' element={<CoordinatorCoordinatorsAttendance />} />
                <Route path='attendance/state-heads-overview' element={<CoordinatorsStateHeadsOverviews />} />
                <Route path='attendance/live-tracking' element={<CoordinatorLiveTracking />} />
                <Route path='client-visit' element={<CoordinatorClientVisit />} />
                <Route path="client-visit-logs" element={<CoordinatorTeamVisitLogs />} />
                <Route path="leave" element={<EmployeeLeaveManagement />} />
                <Route path="leave/team" element={<CoordinatorTeamLeaveRequests />} />
                <Route path='profile' element={<CoordinatorMyProfile />} />
                <Route path='settings' element={<CoordinatorSettings />} />
                
            </Route>

            {/* Manager Protected Routes */}
            <Route
                path="/manager"
                element={
                    <ProtectedRoute allowedRoles={['manager']}>
                        <ManagerLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<ManagerDashboard />} />
                <Route path='*' element={<ManagerDashboard />} />
                <Route path="leave" element={<EmployeeLeaveManagement />} />
                <Route path="leave/pending" element={<TeamLeaveRequests key="pending" initialStatus="Pending" />} />
                <Route path="leave/approved" element={<TeamLeaveRequests key="approved" initialStatus="Approved" />} />
                <Route path="leave/calendar" element={<TeamLeaveRequests key="calendar" initialStatus="Approved" />} />
            </Route>

            {/* Employee Protected Routes */}
            <Route
                path="/employee"
                element={
                    <ProtectedRoute allowedRoles={['employee']}>
                        <EmployeeLayout />
                    </ProtectedRoute>
                }
            >
                <Route index element={<EmployeeDashboard />} />
                <Route path='*' element={<EmployeeDashboard />} />
                <Route path="profile" element={<EmployeeMyProfile />} />
                <Route path="virtual-id" element={<EmployeeVirtualIDCom />} />
                <Route path="assets" element={<EmployeeAssets />} />
                <Route path="attendance" element={<EmployeeAttendance />} />
                <Route path="client-visit" element={<EmployeeClientVisit />} />
                <Route path="leave" element={<EmployeeLeaveManagement />} />
                <Route path="payroll" element={<EmployeePayroll />} />
                <Route path="reimbursements" element={<EmployeeReimbursements />} />
                <Route path="loans" element={<EmployeeLoansAdvances />} />
                <Route path="documents" element={<EmployeeDocuments />} />
                <Route path="notifications" element={<EmployeeNotifications />} />
                <Route path="settings" element={<EmployeeSettings />} />
            </Route>
        </Routes>
    );
};

export default AppRoutes;
