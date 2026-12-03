const step = (target, title, text) => ({ target, title, text });
const page = (path, title, ...steps) => ({ path, title, steps });
const overview = (title, text) => step('workspace-page', title, text);
const attendance = path => page(path, 'Attendance',
    step('attendance-clock', 'Review your current shift', 'The current shift clock shows your worked time and progress.'),
    step('attendance-check-in', 'Start your current shift', 'Use Clock In in Current shift on Today’s Logs. Assigned office check-ins verify your location against the saved office radius.'),
    step('attendance-check-out', 'Finish your current shift', 'Use Clock Out in Current shift to submit your EOD update. Calendar date selection only changes the day you are reviewing.'),
    step('attendance-calendar', 'Browse your attendance', 'Use Previous, Next, or Today to move between months.'),
    step('attendance-detail', 'Review one workday', 'Select a date to see its punches, duration, sessions, and recorded EOD notes.'),
    step('attendance-legend', 'Read attendance codes', 'The legend explains each status code. The monthly summary counts the recorded statuses through today.'),
    step('attendance-tabs', 'Reports and EOD', 'Open Last 10 Days or Monthly Report for a wider view. Timesheet & EOD is where recorded shift summaries and EOD entries are reviewed.'));

const leave = path => page(path, 'Personal leave',
    step('personal-leave', 'Apply for leave', 'Use Apply Leave to select the type, dates, and reason. Check the dates and balance before submitting.'),
    step('leave-navigation', 'Track a request', 'Open the request history to see the decision and the approved payment classification, including paid and unpaid leave.'));

const employee = [
    attendance('/employee/attendance'), leave('/employee/leave'),
    page('/employee/payroll', 'Payroll and payslips',
        step('employee-payroll', 'Your payroll', 'Review the current pay period, earnings, deductions, and net pay. Open the payslip history to download an available PDF.')),
    page('/employee/client-visit', 'Client visits', overview('Log a visit', 'Add the client and meeting details using the visit form, and review saved entries in the visit history.')),
    page('/employee/profile', 'Employee self-service', overview('Your profile', 'Review your profile and use the workspace navigation to open Virtual ID, Reimbursements, or Settings.'))
];

const hr = [
    attendance('/hr/my-attendance'), leave('/hr/leave/my-leave'),
    page('/hr/employees', 'Employee management', overview('Employee directory', 'Use search and filters to find employees and open their records. Your Virtual ID and profile are separate items in the navigation.')),
    page('/hr/attendance/employees', 'Attendance administration', overview('Employee attendance', 'Review employee attendance for the selected date. Use Attendance Corrections and Overtime in the sidebar to open their respective review queues.')),
    page('/hr/leave/employee-requests', 'Employee leave requests', overview('Review leave requests', 'Use the status filters to view requests within your scope and check their approval and payment details.'))
];

const coordinator = [
    attendance('/coordinator/attendance/my-attendance'), leave('/coordinator/leave'),
    page('/coordinator/client-visit','Client visits',overview('Visit logs','Record a client visit and review saved visits in your history.')),
    page('/coordinator/profile','Profile and settings',overview('Your account','Review your profile and use Settings for available account preferences.'))
];
const head = [
    ...coordinator,
    page('/coordinator/my-coordinators','My coordinators',overview('Your team','Review coordinators assigned to your reporting hierarchy.')),
    page('/coordinator/attendance/coordinator-attendance','Team attendance',overview('Attendance by date','Review attendance for your assigned team. State Heads Overview is available separately in Attendance.')),
    page('/coordinator/attendance/live-tracking','Live tracking and route history',overview('Live tracking','Review available team locations on the street map, or switch to route history for a recorded date.')),
];

const admin = [
    page('/superadmin/org/profile','Organization management',overview('Company structure','Manage the company profile and open Branches, Departments, Designations, or Locations from Organization.')),
    page('/superadmin/users/employees','Users and employees',overview('Employee accounts','Review employee records and onboarding. Separate lists in Users cover HR, Managers, and Coordinators, including Coordinator Heads.')),
    page('/superadmin/attendance/overview','Attendance management',overview('Attendance overview','Review attendance by date, then use Work Shifts, Live Tracking, or Client Visit Logs for the corresponding workflow.')),
    page('/superadmin/attendance/logs','Historical attendance',overview('First In and Last Out','Choose a date range and scope. First In and Last Out show the recorded workday punches when available.')),
    page('/superadmin/leave/requests','Leave management',overview('Review requests','Open a request to review its details and choose the applicable payment classification when approving. Use Leave Overview for summaries.')),
    page('/superadmin/leave/policies','Leave policies',overview('Policy scope','Select the company and, where applicable, the branch or work shift for a policy.')),
    page('/superadmin/payroll/dashboard','Payroll management',overview('Payroll workspace','Use the dashboard for overview, Salary Structures for setup, Generate Payroll for processing, and Payroll History or Payslips for completed periods.')),
    page('/superadmin/settings/system','Office check-in settings',
        step('office-target','Select a company and branch','The selected branch determines whose accounts are eligible for assignment.'),
        step('office-coordinates','Set the office location','Enter coordinates or use your device’s location. Enter the allowed radius in metres and use Check on map to preview it.'),
        step('office-assign-users','Choose users','Select the accounts that must check in within the configured radius. Save location and user assignments to apply the rule, or Turn off to preserve the roster while pausing enforcement.'))
];

const portalTours = {
    employee, hr, coordinator, 'coordinator-head':head, superadmin:admin,
    manager:[leave('/manager/leave')]
};

const introductions = {
    employee:['Employee dashboard','Review your workday, then use Attendance, Leave, and Payroll for your own records.'],
    hr:['HR dashboard','Use the workspace to reach the employee directory, attendance queues, and your own attendance and leave.'],
    coordinator:['Coordinator dashboard','Check your workday and open personal attendance, visits, and leave from the workspace.'],
    'coordinator-head':['Coordinator Head dashboard','Review your workday and open the team views available for your reporting hierarchy.'],
    manager:['Manager dashboard','Review the available team summary and open personal leave or the approval queues enabled for your account.'],
    superadmin:['Super Admin dashboard','Use the workspace to manage organization, people, attendance, leave, and payroll.']
};

export function workspaceTours(role, user, coordinatorTeamLevel) {
    const type = role === 'coordinator' && user?.coordinator_level === 'Coordinator Head' ? 'coordinator-head' : role;
    const sections = portalTours[type];
    if (!sections) return null;
    const available = [...sections];
    if (role === 'coordinator' && (type === 'coordinator-head' || coordinatorTeamLevel === 'State Head')) {
        available.push(
            page('/coordinator/leave/team','Team leave',
                step('team-leave-filters','Filter team leave','Find requests by team member, dates, approval status, or payment type.'),
                step('team-leave-results','Review a request','Use View to review the request and its recorded decision.')),
            page('/coordinator/client-visit-logs','Client Visit Logs',
                step('team-visit-filters','Filter team visits','Search and filter visits recorded by your assigned team.'),
                step('team-visit-results','Open a visit','Use View to review the recorded location and available visit photos.'))
        );
    }
    if (role === 'manager') {
        let permissions = user?.permissions;
        if (typeof permissions === 'string') {
            try { permissions = JSON.parse(permissions); } catch { permissions = null; }
        }
        for (const [key, title] of [['pending','Pending leave requests'],['approved','Approved leave requests'],['calendar','Team leave calendar']]) {
            if (permissions?.leaveApprovals?.[key]) available.push(page(`/manager/leave/${key}`,title,
                overview(title,'Use the available filters to review requests within your team scope.')));
        }
    }
    return {
        type,
        dashboard:page(`/${role}`, 'Workspace introduction',
            overview(...introductions[type]),
            step('workspace-navigation','Find a workspace page','Use the navigation menu or the mobile shortcuts to open a module.'),
            step('workspace-appearance','Choose an appearance','Switch between Light, Dark, or System mode using Appearance.'),
            step('workspace-notifications','View notifications','View shift reminders and other available notifications here.'),
            step('workspace-help','Replay a tour','Open Guided Tours any time to revisit this introduction or a specific workflow.')),
        sections:available
    };
}
