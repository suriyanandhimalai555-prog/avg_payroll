import axios from 'axios';

export async function fetchPayrollPdf(path, config) {
    const { data } = await axios.get(import.meta.env.VITE_API_URL + path, { ...config, responseType: 'blob' });
    return data;
}

export function savePayrollPdf(blob, record) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Payslip_' + String(record.employee_id).replace(/[^A-Za-z0-9_-]/g, '_') + '_' + record.period + '.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
