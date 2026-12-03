import * as xlsx from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
export const dateText = (value, zone) =>
    value
        ? new Intl.DateTimeFormat('en-IN', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: zone
          }).format(new Date(value))
        : '—';

export const getClassificationBadge = (classification) => {
    if (classification === 'Coordinator Head') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (classification === 'Coordinator') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-blue-50 text-[#0437cc] border-blue-200';
};

const exportRow = (record, zone) => ({
    'Visit ID': record.key,
    Name: record.user_name,
    'User ID': record.user_code,
    Classification: record.classification,
    Company: record.company,
    Branch: record.branch,
    Department: record.department,
    Designation: record.designation,
    ...(Object.hasOwn(record, 'state_head_name') ? { 'Reporting State Head': record.state_head_name } : { 'Coordinator Head': record.head_name }),
    Client: record.client_name,
    Location: record.location_address,
    Purpose: record.meeting_purpose,
    Remarks: record.remarks,
    Visited: dateText(record.visited_at, zone),
    Created: dateText(record.created_at, zone),
    Photos: record.attachment_count
});

export function writeVisitExport(kind, records, zone) {
    const rows = records.map(record => exportRow(record, zone));
    if (!rows.length) return;
    if (kind === 'Excel') {
        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, xlsx.utils.json_to_sheet(rows), 'Client visits');
        xlsx.writeFile(workbook, 'AVG-Payroll-client-visits.xlsx');
    } else {
        const doc = new jsPDF({ orientation: 'landscape' });
        doc.setTextColor('#010a1f');
        doc.setFontSize(16);
        doc.text('AVG Payroll | Client visit logs', 14, 16);
        const columns = ['Visit ID', 'Name', 'Classification', 'Client', 'Location', 'Purpose', 'Visited'];
        autoTable(doc, {
            startY: 23,
            head: [columns],
            body: rows.map((row) => columns.map((column) => row[column] || '')),
            styles: { fontSize: 8 },
            headStyles: { fillColor: '#0437cc' }
        });
        doc.save('AVG-Payroll-client-visits.pdf');
    }
}

export { exportRow };
