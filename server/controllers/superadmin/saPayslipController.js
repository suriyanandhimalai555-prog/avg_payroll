import { payrollEmployeeQuery, payrollPeriods } from '../../services/employeePayrollService.js';
import { workDate } from '../../utils/workDate.js';
import pool from '../../config/db.js';
import { sendMicrosoftEmail, isMicrosoftGraphConfigured } from '../../services/microsoftGraphService.js';
import { liveEmployeePayroll } from '../../services/livePayrollService.js';
import { officialPayslipScopes, oneLockedPayslip, recordPayslipDelivery, searchLockedPayslips } from '../../services/lockedPayrollService.js';
import { officialPayslipBytes, payslipFileName, sendOfficialPayslipPDF } from '../../services/payslipPdfService.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';

const formatCurrency = (amount) => {
    return Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export async function getAllPayslips(req, res) {
    try { res.set('Cache-Control', 'no-store').json(await searchLockedPayslips(req.query)); }
    catch (error) { sendRequestError(res, error, 'Unable to load official payslips.'); }
}

export async function getPayslipScopes(req, res) {
    try { res.set('Cache-Control', 'no-store').json(await officialPayslipScopes()); }
    catch (error) { sendRequestError(res, error, 'Unable to load payslip filters.'); }
}

export async function getPayrollEstimates(req, res) {
    try {
        const { rows } = await pool.query(payrollEmployeeQuery + " WHERE e.status='Active' ORDER BY e.company,e.branch,e.first_name");
        const today = workDate();
        const [period] = payrollPeriods(1, today);
        const estimates = await liveEmployeePayroll(rows, period, today);
        res.set('Cache-Control', 'no-store').json(estimates.map((record, index) => ({
            ...record, employee_id: rows[index].employee_id, department: rows[index].department
        })));
    } catch (error) {
        sendRequestError(res, error, 'Unable to load live payroll estimates.');
    }
}

export async function downloadPayslip(req, res) {
    try {
        const { record } = await oneLockedPayslip(req.params.id);
        sendOfficialPayslipPDF(res, record);
    } catch (error) {
        sendRequestError(res, error, 'Unable to download the official payslip.');
    }
}

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const generatePayslipEmailHtml = (record) => {
    const loginUrl = escapeHtml(process.env.FRONTEND_URL || 'https://avgpayroll.com');
    
    return `
    <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "[http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd](http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd)">
    <html xmlns="[http://www.w3.org/1999/xhtml](http://www.w3.org/1999/xhtml)">
    <head>
        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
        <title>Your Payslip for ${escapeHtml(record.monthLabel)}</title>
        <style type="text/css">
            body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
            table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
            img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
            body { margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: #f4f7f6; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
        </style>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f4f7f6;">
        <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f4f7f6; padding: 40px 10px;">
            <tr>
                <td align="center">
                    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">
                        <!-- Top Border -->
                        <tr>
                            <td height="6" style="background-color: #0437cc; border-top-left-radius: 8px; border-top-right-radius: 8px;"></td>
                        </tr>
                        
                        <!-- Header Row -->
                        <tr>
                            <td style="padding: 20px 30px; border-bottom: 1px solid #e2e8f0;">
                                <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                    <tr>
                                        <td align="left" valign="middle">
                                            <table border="0" cellpadding="0" cellspacing="0">
                                                <tr>
                                                    <td valign="middle" style="padding-right: 10px;">
                                                        <img src="[https://avgpayroll.com/logo.jpg](https://avgpayroll.com/logo.jpg)" alt="AVG" width="40" height="40" style="display: block; border-radius: 4px;">
                                                    </td>
                                                    <td valign="middle" style="font-size: 20px; font-weight: bold; color: #010a1f; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                                        AVG <span style="color: #f77704;">Payroll</span>
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                        <td align="right" valign="middle" style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase;">
                                            <span style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 5px 10px; border-radius: 12px;">Official Document</span>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Banner Section -->
                        <tr>
                            <td align="center" style="background-color: #0437cc; padding: 40px 20px;">
                                <h1 style="color: #ffffff; font-size: 22px; font-weight: bold; margin: 0; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    Payslip for ${escapeHtml(record.monthLabel)}
                                </h1>
                                <p style="color: #bfdbfe; font-size: 14px; margin: 8px 0 0 0; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    ${escapeHtml(record.company)}
                                </p>
                            </td>
                        </tr>

                        <!-- Main Content -->
                        <tr>
                            <td style="padding: 40px 30px;">
                                <h2 style="color: #010a1f; font-size: 18px; font-weight: bold; margin: 0 0 15px 0; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    Dear ${escapeHtml(record.employee_name)},
                                </h2>
                                <p style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 25px 0; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    Your salary for the month of <strong>${escapeHtml(record.monthLabel)}</strong> has been processed. Below is a brief summary of your compensation.
                                </p>

                                <!-- Summary Grid -->
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 30px;">
                                    <tr>
                                        <!-- Gross Box -->
                                        <td width="48%" align="center" valign="top" style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 20px 10px; border-radius: 6px;">
                                            <p style="margin: 0; color: #64748b; font-size: 11px; font-weight: bold; text-transform: uppercase; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">Gross Salary</p>
                                            <p style="margin: 8px 0 0 0; color: #010a1f; font-size: 18px; font-weight: bold; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">₹${formatCurrency(record.grossSalary)}</p>
                                        </td>
                                        <td width="4%"></td>
                                        <!-- Net Box -->
                                        <td width="48%" align="center" valign="top" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 20px 10px; border-radius: 6px;">
                                            <p style="margin: 0; color: #166534; font-size: 11px; font-weight: bold; text-transform: uppercase; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">Net Pay</p>
                                            <p style="margin: 8px 0 0 0; color: #15803d; font-size: 22px; font-weight: bold; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">₹${formatCurrency(record.netSalary)}</p>
                                        </td>
                                    </tr>
                                </table>

                                <!-- Employee Details Grid -->
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 30px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px;">
                                    <tr>
                                        <td colspan="3" style="padding: 15px 20px; border-bottom: 1px solid #e2e8f0; background-color: #f8fafc; border-top-left-radius: 6px; border-top-right-radius: 6px;">
                                            <h3 style="margin: 0; font-size: 13px; color: #010a1f; font-weight: bold; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">Employee Details</h3>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td width="48%" valign="top" style="padding: 15px 20px;">
                                            <table border="0" cellpadding="4" cellspacing="0" width="100%" style="font-size: 13px; color: #475569; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                                <tr><td style="color: #64748b;">ID:</td><td align="right" style="font-weight: bold; color: #010a1f;">${escapeHtml(record.employee_id)}</td></tr>
                                                <tr><td style="color: #64748b;">Desig:</td><td align="right" style="font-weight: bold; color: #010a1f;">${escapeHtml(record.designation)}</td></tr>
                                            </table>
                                        </td>
                                        <td width="4%" style="background-color: #f8fafc; border-left: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0;"></td>
                                        <td width="48%" valign="top" style="padding: 15px 20px;">
                                            <table border="0" cellpadding="4" cellspacing="0" width="100%" style="font-size: 13px; color: #475569; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                                <tr><td style="color: #64748b;">Bank:</td><td align="right" style="font-weight: bold; color: #010a1f;">${escapeHtml(record.bank_name || 'N/A')}</td></tr>
                                                <tr><td style="color: #64748b;">A/C:</td><td align="right" style="font-weight: bold; color: #010a1f;">${escapeHtml(record.account_number ? 'XXXX' + String(record.account_number).slice(-4) : 'N/A')}</td></tr>
                                            </table>
                                        </td>
                                    </tr>
                                </table>

                                ${record.unpaidLeaveDays !== undefined ? `
                                <p style="color: #475569; font-size: 13px; text-align: center;">
                                    Approved paid leave: ${Number(record.paidLeaveDays) || 0} day(s) &nbsp;·&nbsp;
                                    Approved unpaid leave: ${Number(record.unpaidLeaveDays) || 0} day(s)
                                    <br />Unpaid leave deduction: ₹${formatCurrency(record.deductions?.unpaidLeaveDeduction)}
                                </p>` : ''}
                                <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 25px 0; text-align: center; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    Please find your official payslip attached to this email. For a full breakdown of your earnings and deductions, you can also log in to your employee portal.
                                </p>

                                <!-- Call to Action Button -->
                                <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                    <tr>
                                        <td align="center">
                                            <a href="${loginUrl}/login" style="display: inline-block; padding: 14px 35px; background-color: #f77704; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: bold; border-radius: 6px; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                                Log In to Portal
                                            </a>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                            <td align="center" style="background-color: #f8fafc; padding: 20px; border-top: 1px solid #e2e8f0;">
                                <p style="margin: 0 0 5px 0; color: #64748b; font-size: 12px; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    This is an automated payroll notification. Please do not reply to this email.
                                </p>
                                <p style="margin: 0; color: #94a3b8; font-size: 11px; font-family: 'Segoe UI', Tahoma, Verdana, sans-serif;">
                                    &copy; ${new Date().getFullYear()} AVG Prime Tech. All rights reserved.
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    </body>
    </html>
    `;
};

async function deliverPayslip({ record, recipient }) {
    if (!recipient) throw new RequestError(409, 'The employee does not have a registered email.');
    if (!isMicrosoftGraphConfigured()) throw new RequestError(503, 'Microsoft Graph email service is not configured.');
    await sendMicrosoftEmail({
        to: recipient,
        subject: 'Your Payslip for ' + record.monthLabel + ' is Ready',
        html: generatePayslipEmailHtml(record),
        attachments: [{
            name: payslipFileName(record),
            contentType: 'application/pdf',
            contentBytes: officialPayslipBytes(record).toString('base64')
        }]
    });
    await recordPayslipDelivery(record.id);
}

export async function sendPayslipEmail(req, res) {
    try {
        const payslip = await oneLockedPayslip(req.body?.id);
        await deliverPayslip(payslip);
        res.json({ message: 'Payslip emailed successfully.', sentIds: [payslip.record.id] });
    } catch (error) {
        sendRequestError(res, error, 'Failed to send the official payslip email.');
    }
}

export async function sendBulkPayslipEmails(req, res) {
    try {
        const ids = req.body?.ids;
        if (!Array.isArray(ids) || !ids.length || ids.length > 500) {
            throw new RequestError(400, 'Select between 1 and 500 locked payslips.');
        }
        const unique = [...new Set(ids.map(positiveId))];
        if (!isMicrosoftGraphConfigured()) throw new RequestError(503, 'Microsoft Graph email service is not configured.');
        const sentIds = [];
        const failedIds = [];
        for (const id of unique) {
            try {
                await deliverPayslip(await oneLockedPayslip(id));
                sentIds.push(id);
            } catch {
                failedIds.push(id);
            }
        }
        res.json({
            message: 'Sent ' + sentIds.length + ' payslips. Failed: ' + failedIds.length + '.',
            successCount: sentIds.length, sentIds, failedIds
        });
    } catch (error) {
        sendRequestError(res, error, 'Failed to execute bulk email dispatch.');
    }
}
