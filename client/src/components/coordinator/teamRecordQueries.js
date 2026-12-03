export const teamVisitPath = '/api/coordinator-client-visits/team';
export const teamVisitApi = `${import.meta.env.VITE_API_URL}${teamVisitPath}`;
export const teamLeaveApi = `${import.meta.env.VITE_API_URL}/api/leave/team`;

export const teamOptions = (members, head) => {
    const rows = members || [];
    return {
        heads: rows.filter(member => member.classification === 'State Head').map(member => [String(member.id), member.name]),
        coordinators: rows.filter(member => member.classification === 'Coordinator' && (!head || String(member.state_head_id) === head))
            .map(member => [member.code, `${member.name} · ${member.code}`])
    };
};
