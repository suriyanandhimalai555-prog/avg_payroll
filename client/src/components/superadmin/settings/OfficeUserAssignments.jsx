import { useState } from 'react';
import Button from '../../common/Button';
import Input from '../../common/Input';
import { officeUserKey } from './officeUserKey';
import Select from '../../common/Select';

const roleLabel = user => ({
    employee: 'Employee',
    hr: 'HR',
    manager: 'Manager',
    coordinator: user.coordinator_level === 'Coordinator Head' ? 'Coordinator Head' : 'Coordinator'
})[user.user_role];

const name = user => [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email;
const roles = ['Employee', 'HR', 'Manager', 'Coordinator Head', 'Coordinator'];
const options = labels => labels.map(label => ({ value: label, label }));
const departmentLabel = user => user.department?.trim() || '—';

export default function OfficeUserAssignments({ users, selectedKeys, setSelectedKeys, enabled, disabled }) {
    const [search, setSearch] = useState('');
    const [role, setRole] = useState('All roles');
    const [department, setDepartment] = useState('All departments');
    const [assignment, setAssignment] = useState('All assignment states');
    const departments = [...new Set(users.map(departmentLabel).filter(value => value !== '—'))].sort();
    const selected = users.filter(user => selectedKeys.has(officeUserKey(user)));
    const query = search.trim().toLowerCase();
    const filtered = users.filter(user => {
        const isSelected = selectedKeys.has(officeUserKey(user));
        return (role === 'All roles' || roleLabel(user) === role)
            && (department === 'All departments' || departmentLabel(user) === department)
            && (assignment === 'All assignment states' || isSelected === (assignment === 'Selected'))
            && [name(user), user.code, user.email].some(value => value?.toLowerCase().includes(query));
    });

    const toggle = (user, checked) => setSelectedKeys(previous => {
        const updated = new Set(previous);
        const key = officeUserKey(user);
        if (checked) updated.add(key);
        else updated.delete(key);
        return updated;
    });

    return (
        <div className="space-y-5">
            <section data-tour="office-assign-users" aria-labelledby="office-assign-users" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 id="office-assign-users" className="font-semibold">Assign Users</h3>
                    <p aria-live="polite" className="text-sm font-semibold">{selected.length} selected</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Input label="Search users" name="officeUserSearch" type="search" value={search}
                        placeholder="Name, user ID or email" onChange={e => setSearch(e.target.value)} />
                    <Select label="User role" name="officeUserRole" value={role}
                        options={options(['All roles', ...roles])} onChange={e => setRole(e.target.value)} />
                    <Select label="Department" name="officeUserDepartment" value={department}
                        options={options(['All departments', ...departments])} onChange={e => setDepartment(e.target.value)} />
                    <Select label="Assignment status" name="officeUserAssignment" value={assignment}
                        options={options(['All assignment states', 'Selected', 'Unselected'])}
                        onChange={e => setAssignment(e.target.value)} />
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" className="avg-action"
                        disabled={disabled || !filtered.some(user => !selectedKeys.has(officeUserKey(user)))}
                        onClick={() => setSelectedKeys(previous => new Set([...previous, ...filtered.map(officeUserKey)]))}>
                        Select all filtered users
                    </Button>
                    <Button size="sm" variant="outline" className="avg-action" disabled={disabled || !selected.length}
                        onClick={() => setSelectedKeys(new Set())}>Deselect all</Button>
                </div>
                {filtered.length > 0 ? (
                    <div className="avg-table-wrap max-h-80" tabIndex={0} aria-label="Eligible users">
                        <table className="min-w-[740px] text-left">
                            <thead><tr>{['Select', 'User', 'User ID', 'Role', 'Department', 'Designation', 'Work mode', 'Assignment'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                            <tbody>{filtered.map(user => (
                                <tr key={officeUserKey(user)}>
                                    <td><input type="checkbox" className="h-4 w-4 accent-[#0437cc]" disabled={disabled}
                                        aria-label={`Select ${name(user)} (${user.code})`} checked={selectedKeys.has(officeUserKey(user))}
                                        onChange={event => toggle(user, event.target.checked)} /></td>
                                    <td><span className="block font-semibold">{name(user)}</span><span className="text-xs text-slate-600">{user.email}</span></td>
                                    <td>{user.code}</td><td>{roleLabel(user)}</td><td>{departmentLabel(user)}</td>
                                    <td>{user.designation || '—'}</td><td>{user.work_location || '—'}</td>
                                    <td>{user.attendance_supported ? (selectedKeys.has(officeUserKey(user)) ? 'Selected' : 'Unselected') : 'No check-in workflow'}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <p className="text-sm text-slate-600">{users.length ? 'No users match these filters.' : 'No active users are assigned to this branch.'}</p>}
            </section>
            <section aria-labelledby="office-assigned-users" className="space-y-3">
                <h3 id="office-assigned-users" className="font-semibold">Assigned Users</h3>
                {selected.length > 0 ? (
                    <div className="avg-table-wrap max-h-72" tabIndex={0} aria-label="Assigned users">
                        <table className="min-w-[820px] text-left">
                            <thead><tr>{['User', 'User ID', 'Role', 'Department', 'Company', 'Branch', 'Status', 'Assigned date', 'Action'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                            <tbody>{selected.map(user => (
                                <tr key={officeUserKey(user)}>
                                    <td>{name(user)}</td><td>{user.code}</td><td>{roleLabel(user)}</td>
                                    <td>{departmentLabel(user)}</td><td>{user.company}</td><td>{user.branch}</td>
                                    <td>{!user.attendance_supported ? 'No check-in workflow' : user.assigned_at ? (enabled ? 'Enforced' : 'Enforcement off') : 'Pending save'}</td>
                                    <td>{user.assigned_at ? new Date(user.assigned_at).toLocaleDateString() : '—'}</td>
                                    <td><Button size="sm" variant="outline" className="avg-action" disabled={disabled}
                                        onClick={() => toggle(user, false)}>Remove</Button></td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>
                ) : <p className="text-sm text-slate-600">No users selected.</p>}
            </section>
        </div>
    );
}
