export function leavePaymentLabel(status, payment) {
    if (status === 'Pending') return 'Awaiting Super Admin decision';
    if (status !== 'Approved') return '—';
    if (payment === 'Paid') return 'Paid Leave';
    if (payment === 'Unpaid') return 'Unpaid Leave';
    return 'Payment type unassigned';
}
