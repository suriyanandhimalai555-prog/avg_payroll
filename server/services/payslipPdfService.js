import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { workTimeZone } from '../utils/workDate.js';

const assets = new URL('../assets/payslip/', import.meta.url);
const logo = new Uint8Array(readFileSync(new URL('avg-logo.jpg', assets)));
const fonts = [
    ['DM-Sans-Regular.ttf', 'DMSans', 'normal'],
    ['DM-Sans-Semibold.ttf', 'DMSans', 'bold'],
    ['TASA-Orbiter-Semibold.ttf', 'TASAOrbiter', 'bold']
].map(([name, family, style]) => ({ name, family, style, data: readFileSync(new URL(name, assets), 'base64') }));
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const decimal = new Intl.NumberFormat('en-US', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 });

const numberToWordsIndian = (num) => {
    if (num === undefined || num === null || isNaN(num)) return '(Rupees Zero Only)';
    const n = Number(num);
    const isNegative = n < 0;
    const absNum = Math.abs(n);

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const two = (x) => (x === 0 ? '' : x < 20 ? ones[x] : tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : ''));
    const three = (x) => {
        if (x === 0) return '';
        const h = Math.floor(x / 100);
        const r = x % 100;
        return (h ? ones[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? two(r) : '');
    };

    const [rupees, paise] = decimal.format(absNum).split('.').map(Number);

    function rupeeWords(amount) {
        const crore = Math.floor(amount / 10000000);
        const lakh = Math.floor((amount % 10000000) / 100000);
        const thousand = Math.floor((amount % 100000) / 1000);
        return [
            crore && rupeeWords(crore) + ' Crore',
            lakh && three(lakh) + ' Lakh',
            thousand && three(thousand) + ' Thousand',
            three(amount % 1000)
        ].filter(Boolean).join(' ') || 'Zero';
    }

    const result = rupeeWords(rupees);
    let words = `(Rupees ${isNegative ? 'Minus ' : ''}${result}`;
    if (paise) words += ` and ${two(paise)} Paise`;
    words += ' Only)';
    return words;
};

const colors = {
    navy: '#010a1f',
    blue: '#0437cc',
    slate: '#475569',
    line: '#cbd5e1',
    tint: '#f1f5ff'
};
const earnings = [
    ['Basic Salary', 'basic'], ['House Rent Allowance', 'hra'], ['Conveyance Allowance', 'conveyance'],
    ['Medical Allowance', 'medical'], ['Special Allowance', 'specialAllowance'], ['Other Allowances', 'otherAllowances']
];
const deductions = [
    ['Absence Deduction', 'absenceDeduction'], ['Unpaid Leave Deduction', 'unpaidLeaveDeduction'],
    ['Configured Leave Deduction', 'leaves'], ['EPF Deduction', 'epf'], ['ESI Deduction', 'esi'],
    ['Professional Tax', 'pt'], ['TDS Deduction', 'tds'], ['Health Insurance', 'healthInsurance']
];
const cash = value => value == null ? '—' : money.format(value);
const formatDate = (value, timeZone = 'UTC') => value
    ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone })
    : '—';
const valuesFor = (labels, values) => labels.filter(([, key]) => Number(values?.[key]) !== 0 && values?.[key] != null)
    .map(([label, key]) => [label, cash(values[key])]);

export function buildPayslipPDF(record) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (const { name, family, style, data } of fonts) {
        doc.addFileToVFS(name, data);
        doc.addFont(name, family, style);
    }
    const stamp = record.lockedAt ? new Date(record.lockedAt) : new Date(record.period + '-01T00:00:00Z');
    const utcStamp = stamp.toISOString().replace(/[-:T]/g, '').slice(0, 14);
    doc.setCreationDate('D:' + utcStamp + "+00'00'");
    doc.setFileId(createHash('sha256').update(String(record.id)).digest('hex').slice(0, 32));
    doc.setProperties({ title: 'Payslip for ' + record.monthLabel });

    const left = 11;
    const width = 188;
    const right = left + width;
    const center = 105;
    const bottom = 286;
    let y = 11;

    function font(size, face = 'body', color = colors.navy) {
        doc.setFont(face === 'title' ? 'TASAOrbiter' : 'DMSans', face === 'body' ? 'normal' : 'bold');
        doc.setFontSize(size);
        doc.setTextColor(color);
    }

    function reserve(height) {
        if (y + height <= bottom) return;
        doc.addPage();
        y = 11;
    }

    function rule() {
        doc.setDrawColor(colors.line);
        doc.setLineWidth(0.22);
        doc.line(left, y, right, y);
    }

    function paragraph(value, x, maxWidth, { size = 9, leading = 4.35, face = 'body', color = colors.navy, align = 'left' } = {}) {
        font(size, face, color);
        const lines = doc.splitTextToSize(String(value), maxWidth);
        for (const line of lines) {
            reserve(leading);
            font(size, face, color);
            doc.text(line, x, y + leading * 0.76, { align });
            y += leading;
        }
    }

    // TASA Orbiter covers the figures. DM Sans provides the rupee glyph on the same baseline.
    function amountSegments(value, size) {
        const formatted = cash(value);
        const index = formatted.indexOf('₹');
        const parts = index === -1 ? [[formatted, 'title']]
            : [[formatted.slice(0, index), 'title'], ['₹', 'strong'], [formatted.slice(index + 1), 'title']];
        return parts.map(([text, face]) => {
            font(size, face, colors.blue);
            return { text, face, width: doc.getTextWidth(text) };
        });
    }

    function prominentAmount(segments, x, baseline, size) {
        let start = x - segments.reduce((total, part) => total + part.width, 0);
        for (const { text, face, width } of segments) {
            font(size, face, colors.blue);
            if (text) doc.text(text, start, baseline);
            start += width;
        }
    }

    const logoSize = 13;
    const { width: imageWidth, height: imageHeight } = doc.getImageProperties(logo);
    const logoScale = logoSize / Math.max(imageWidth, imageHeight);
    doc.addImage(logo, 'JPEG', right - imageWidth * logoScale, y, imageWidth * logoScale, imageHeight * logoScale);
    paragraph(record.company || '—', left, width - 21, { size: 13, face: 'title', leading: 5.6 });
    paragraph(record.company_address || 'No - D4, JR Green Park, 60 Feet Main Road, 2nd Cross, Chandapura to Anekal Main Road, Marasur, Anekal Taluk, Near Spurthy Collage, Bangalore, Karnataka - 562106.', left, width - 21, { size: 8.75, color: colors.slate });
    y = Math.max(y, 11 + logoSize) + 2.5;
    rule();
    y += 3;
    paragraph('Payslip for the month of ' + record.monthLabel.replace(/ (?=\d{4}$)/, ', '), left, width,
        { size: 11, face: 'title', leading: 5.4 });
    y += 3;

    reserve(24);
    const profileTop = y;
    const profilePage = doc.getNumberOfPages();
    const employeeName = [record.employee_name, record.employee_id].filter(Boolean).join(', ');
    paragraph(employeeName || '—', left, 121, { size: 11, face: 'title', leading: 5 });
    const [year, month] = record.period.split('-').map(Number);
    const employeeDetails = [
        record.designation, record.department, record.branch,
        record.doj && 'Date of joining ' + formatDate(record.doj)
    ].filter(Boolean);
    if (employeeDetails.length) paragraph(employeeDetails.join('  |  '), left, 121, { size: 8.75, color: colors.slate });
    paragraph('Pay period ' + formatDate(new Date(Date.UTC(year, month, 0))) +
        '  |  Locked ' + formatDate(stamp, workTimeZone), left, 121, { size: 8.5, color: colors.slate });

    const profileEnd = y;
    const endPage = doc.getNumberOfPages();
    doc.setPage(profilePage);
    font(9, 'strong');
    doc.text('Employee Net Pay', right, profileTop + 4, { align: 'right' });
    prominentAmount(amountSegments(record.netSalary, 19), right, profileTop + 11, 19);
    font(8.5, 'body', colors.slate);
    doc.text('Paid Days: ' + (record.totalPaidDays ?? '—') + '  |  LOP Days: ' + (record.deductibleMissingDays ?? '—'),
        right, profileTop + 16, { align: 'right' });
    doc.setPage(endPage);
    y = (profilePage === endPage ? Math.max(profileEnd, profileTop + 17) : profileEnd) + 4;

    const account = record.account_number;
    const masked = account && (/[*xX]/.test(account) ? account : '****' + String(account).slice(-4));
    const bankFields = [['Bank account number', masked], ['IFSC code', record.ifsc_code], ['Bank name', record.bank_name]]
        .filter(([, value]) => value);
    if (bankFields.length) {
        reserve(12);
        const startY = y;
        const startPage = doc.getNumberOfPages();
        let last = { page: startPage, y };
        bankFields.forEach(([label, value], index) => {
            doc.setPage(startPage);
            y = startY;
            const columnWidth = width / bankFields.length;
            const x = left + index * columnWidth;
            paragraph(label, x, columnWidth - 4, { size: 8, color: colors.slate });
            paragraph(value, x, columnWidth - 4, { size: 9, face: 'strong' });
            const page = doc.internal.getCurrentPageInfo().pageNumber;
            if (page > last.page || (page === last.page && y > last.y)) last = { page, y };
        });
        doc.setPage(last.page);
        y = last.y + 4;
    }

    reserve(19);
    const leftRows = valuesFor(earnings, record.earnings);
    const rightRows = valuesFor(deductions, record.deductions);
    const rows = Array.from({ length: Math.max(leftRows.length, rightRows.length) }, (_, index) =>
        [...(leftRows[index] ?? ['', '']), ...(rightRows[index] ?? ['', ''])]);
    autoTable(doc, {
        startY: y,
        theme: 'plain',
        showHead: 'everyPage',
        showFoot: 'lastPage',
        rowPageBreak: 'avoid',
        margin: { left, right: left, top: left, bottom: left },
        styles: {
            font: 'DMSans', fontSize: 9, textColor: colors.navy, lineWidth: 0,
            cellPadding: { top: 2.1, bottom: 2.1, left: 2.3, right: 2.3 }
        },
        headStyles: { font: 'TASAOrbiter', fontStyle: 'bold', fontSize: 9 },
        footStyles: { fontStyle: 'bold' },
        columnStyles: {
            0: { cellWidth: 56 }, 1: { cellWidth: 38, halign: 'right' },
            2: { cellWidth: 56 }, 3: { cellWidth: 38, halign: 'right' }
        },
        head: [['EARNINGS', 'AMOUNT', 'DEDUCTIONS', 'AMOUNT']],
        body: rows,
        foot: [['Gross Earnings', cash(record.grossSalary), 'Total Deductions', cash(record.totalDeductions)]],
        didParseCell({ cell, column }) {
            if (column.index === 1 || column.index === 3) {
                cell.styles.halign = 'right';
                cell.styles.font = 'DMSans';
            }
        },
        didDrawCell({ cell, section }) {
            if (section === 'body') return;
            doc.setDrawColor(colors.line);
            doc.setLineWidth(0.22);
            doc.line(cell.x, cell.y, cell.x + cell.width, cell.y);
            if (section === 'head') doc.line(cell.x, cell.y + cell.height, cell.x + cell.width, cell.y + cell.height);
        }
    });
    y = doc.lastAutoTable.finalY + 4;

    if ([record.countableDays, record.presentDays, record.absentDays, record.paidLeaveDays, record.unpaidLeaveDays].every(Number.isFinite)) {
        reserve(14);
        rule();
        y += 2;
        paragraph('Working days: ' + record.countableDays + '  |  Present: ' + record.presentDays +
            '  |  Absent: ' + record.absentDays + '  |  Per-day salary: ' + cash(record.dailyRate), left, width, { size: 8.5, color: colors.slate });
        paragraph('Paid leave: ' + record.paidLeaveDays + '  |  Unpaid leave: ' + record.unpaidLeaveDays +
            '  |  Loss of pay: ' + cash(record.deductions.totalAttendanceDeduction), left, width, { size: 8.5, color: colors.slate });
        y += 4;
    }

    const label = 'Total Net Payable';
    const words = numberToWordsIndian(record.netSalary);
    const amount = amountSegments(record.netSalary, 15);
    const amountWidth = amount.reduce((total, segment) => total + segment.width, 0);
    font(11, 'title');
    const labelWidth = doc.getTextWidth(label);
    const headingWidth = labelWidth + 3 + amountWidth;
    font(8.5);
    const wordsWidth = doc.getTextWidth(words);
    const inline = headingWidth + 4 + wordsWidth <= width - 10;
    const wordLines = inline ? [] : doc.splitTextToSize(words, width - 10);
    const highlightHeight = 13 + wordLines.length * 4;

    reserve(highlightHeight + 9);
    doc.setFillColor(colors.tint);
    doc.rect(left, y, width, highlightHeight, 'F');
    const contentStart = center - (inline ? headingWidth + 4 + wordsWidth : headingWidth) / 2;
    font(11, 'title');
    doc.text(label, contentStart, y + 8);
    prominentAmount(amount, contentStart + headingWidth, y + 8, 15);
    if (inline) {
        font(8.5, 'body', colors.slate);
        doc.text(words, contentStart + headingWidth + 4, y + 8);
        y += highlightHeight;
    } else {
        y += 10;
        paragraph(words, center, width - 10, { align: 'center', size: 8.5, leading: 4, color: colors.slate });
        y += 3;
    }
    y += 4;
    paragraph('This is a computer-generated payslip and does not require a signature.', center, width,
        { align: 'center', size: 8, color: colors.slate });
    return doc;
}

export const payslipFileName = record => 'Payslip_' +
    (record.employee_id || 'Employee').replace(/[^A-Za-z0-9_-]/g, '_') + '_' + record.period + '.pdf';

export const officialPayslipBytes = record => Buffer.from(buildPayslipPDF(record).output('arraybuffer'));

export function sendOfficialPayslipPDF(res, record) {
    res.set('Cache-Control', 'private, no-store').attachment(payslipFileName(record)).send(officialPayslipBytes(record));
}
