import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cluster from 'cluster';
import pool from './config/db.js';

dotenv.config();
if (!process.env.JWT_SECRET) {
    console.error('FATAL ERROR: JWT_SECRET is not defined in the .env file. Shutting down to prevent insecure authentication.');
    process.exit(1);
}

import saClientVisitRoutes from './routes/superadmin/saClientVisitRoutes.js';
import initializeCoordClientVisitModel from './models/coordinator/CoordClientVisit.js';
import authRoutes from './routes/authRoutes.js';
import saEmployeeRoutes from './routes/superadmin/saEmployeeRoutes.js';
import saCompanyProfileRoutes from './routes/superadmin/saCompanyProfileRoutes.js';
import saBranchRoutes from './routes/superadmin/saBranchRoutes.js';
import saDepartmentRoutes from './routes/superadmin/saDepartmentRoutes.js';
import saDesignationRoutes from './routes/superadmin/saDesignationRoutes.js';
import saLocationRoutes from './routes/superadmin/saLocationRoutes.js';
import saShiftRoutes from './routes/superadmin/saShiftRoutes.js';
import saHolidayRoutes from './routes/superadmin/saHolidayRoutes.js';
import saLeavePolicyRoutes from './routes/superadmin/saLeavePolicyRoutes.js';
import saOfficeLocationRoutes from './routes/superadmin/saOfficeLocationRoutes.js';
import saAttendanceRoutes from './routes/superadmin/saAttendanceRoutes.js';
import saHrUserRoutes from './routes/superadmin/saHrUserRoutes.js';
import saManagerRoutes from './routes/superadmin/saManagerRoutes.js';
import saCoordinatorRoutes from './routes/superadmin/saCoordinatorRoutes.js';
import saReimbursementRoutes from './routes/superadmin/saReimbursementRoutes.js';
import saSalaryRoutes from './routes/superadmin/saSalaryStructureRoutes.js';
import saPayslipRoutes from './routes/superadmin/saPayslipRoutes.js';
import saPayrollRoutes from './routes/superadmin/saPayrollRoutes.js';
import initializeSAPayrollModel from './models/superadmin/SAPayroll.js';
import initializeSAEmployeeSalaryVersionModel from './models/superadmin/SAEmployeeSalaryVersion.js';

import saAppVersionRoutes from './routes/superadmin/saAppVersionRoutes.js';

import hrProfileRoutes from './routes/hr/hrProfileRoutes.js';
import hrAttendanceRoutes from './routes/hr/hrAttendanceRoutes.js';

import employeeProfileRoutes from './routes/employee/empProfileRoutes.js';
import empAttendanceRoutes from './routes/employee/empAttendanceRoutes.js';
import empLeaveRoutes from './routes/employee/empLeaveRoutes.js';
import empPayrollRoutes from './routes/employee/empPayrollRoutes.js';
import empReimbursementRoutes from './routes/employee/empReimbursementRoutes.js';
import empAssetRoutes from './routes/employee/empAssetRoutes.js';
import empClientVisitRoutes from './routes/employee/empClientVisitRoutes.js';

import coordAttendanceRoutes from './routes/coordinator/coordAttendanceRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import initializeUserNotificationModel from './models/UserNotification.js';
import initializeCoordAttendanceModel from './models/coordinator/CoordAttendance.js';
import coordLiveTrackingRoutes from './routes/coordinator/coordLiveTrackingRoutes.js';
import coordProfileRoutes from './routes/coordinator/coordProfileRoutes.js';
import coordSettingsRoutes from './routes/coordinator/coordSettingsRoutes.js';
import coordClientVisitRoutes from './routes/coordinator/coordClientVisitRoutes.js';

import initializeSASuperAdminModel from './models/superadmin/SASuperAdmin.js';
import initializeSAEmployeeModel from './models/superadmin/SAEmployee.js';
import initializeSACompanyProfileModel from './models/superadmin/SACompanyProfile.js';
import initializeSAOfficeLocationModel from './models/superadmin/SAOfficeLocation.js';
import initializeSABranchModel from './models/superadmin/SABranch.js';
import initializeSADepartmentModel from './models/superadmin/SADepartment.js';
import initializeSADesignationModel from './models/superadmin/SADesignation.js';
import initializeSALocationModel from './models/superadmin/SALocation.js';
import initializeSAShiftModel from './models/superadmin/SAShift.js';
import initializeSAHolidayModel from './models/superadmin/SAHoliday.js';
import initializeSALeavePolicyModel from './models/superadmin/SALeavePolicy.js';
import initializeSAHrUserModel from './models/superadmin/SAHrUser.js';
import initializeSAManagerModel from './models/superadmin/SAManager.js';
import initializeSACoordinatorModel from './models/superadmin/SACoordinator.js';

import initializeHrAttendanceModel from './models/hr/HrAttendance.js';

import initializeAttendanceModel from './models/employee/EmpAttendance.js';
import initializeLeaveModels from './models/employee/EmpLeave.js';
import initializeReimbursementModels from './models/employee/EmpReimbursement.js';
import initializeEmpAssetModel from './models/employee/EmpAsset.js';
import initializeEmpClientVisitModel from './models/employee/EmpClientVisit.js';

const initializeDatabase = async () => {
    try {
        await initializeSASuperAdminModel();
        
        // Organizational Data Hierarchy
        await initializeSACompanyProfileModel();
        await initializeSABranchModel();
        await initializeSAOfficeLocationModel();
        await initializeSADepartmentModel();
        await initializeSADesignationModel();
        await initializeSALocationModel();
        await initializeSAShiftModel();
        
        // User & Employee Data
        await initializeSAHrUserModel();
        await initializeSAManagerModel();
        await initializeSAEmployeeModel();
        await initializeSAPayrollModel();
        await initializeSAEmployeeSalaryVersionModel();
        await initializeSACoordinatorModel();

        // Policies & Operations
        await initializeSAHolidayModel();
        await initializeSALeavePolicyModel();
        await initializeHrAttendanceModel();
        await initializeAttendanceModel();
        await initializeCoordAttendanceModel();
        await initializeUserNotificationModel();
        await initializeLeaveModels();
        await initializeReimbursementModels();
        await initializeEmpAssetModel();
        await initializeEmpClientVisitModel();
        await initializeCoordClientVisitModel();

        console.log('All database models initialized and patched sequentially.');
    } catch (error) {
        throw error;
    }
};

const numCPUs = Math.max(
    1,
    Number.parseInt(process.env.WORKERS || '1', 10)
);
const PORT = process.env.PORT || 5000;

if (cluster.isPrimary) {
    console.log(`Primary Master Process ${process.pid} is running.`);

    const startWorkers = () => {
        console.log(`Starting traffic workers across ${numCPUs} CPU cores...`);
        for (let i = 0; i < numCPUs; i++) cluster.fork();
        cluster.on('exit', (worker) => {
            console.warn(`Worker ${worker.process.pid} died. Restarting automatically...`);
            cluster.fork();
        });
    };

    console.log('Executing database schema initializers...');
    initializeDatabase().then(startWorkers).catch(async (error) => {
        console.error('Database initialization failed:', error);
        process.exitCode = 1;
        await pool.end();
    });

} else {
    const app = express();

    app.use(cors({
        origin: (origin, callback) => {
            const allowedOrigins = [
                'http://localhost:5173',
                'http://127.0.0.1:5173',
                'https://avgpayroll.com',
                'https://www.avgpayroll.com',
                'https://api.avgpayroll.com'
            ];
            
            // Dynamically allow any subdomain
            if (!origin || allowedOrigins.includes(origin) || /\.avgpayroll\.com$/.test(origin)) {
                callback(null, true);
            } else {
                callback(new Error('Not allowed by CORS'));
            }
        },
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With', 'Origin'],
        credentials: true, 
        optionsSuccessStatus: 200
    }));

    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));

    app.get('/', (_req, res) => {
        res.status(200).type('text/plain').send('AVG Payroll Backend running');
    });

    app.get('/health', (_req, res) => {
        res.status(200).json({ status: 'ok' });
    });

    app.get('/health/live', (_req, res) => {
        res.status(200).json({ status: 'ok' });
    });

    app.get('/health/ready', async (_req, res) => {
        try {
            await pool.query({ text: 'SELECT 1', query_timeout: 2000 });
            res.status(200).json({ status: 'ready' });
        } catch {
            res.status(503).json({ status: 'not_ready' });
        }
    });

    app.use('/api/auth', authRoutes);
    app.use('/api/sa-client-visits', saClientVisitRoutes);
    app.use('/api/sa-company-profile', saCompanyProfileRoutes);
    app.use('/api/sa-branches', saBranchRoutes);
    app.use('/api/sa-departments', saDepartmentRoutes);
    app.use('/api/sa-designations', saDesignationRoutes);
    app.use('/api/sa-locations', saLocationRoutes);
    app.use('/api/sa-shifts', saShiftRoutes);
    app.use('/api/sa-holidays', saHolidayRoutes);
    app.use('/api/sa-leave-policies', saLeavePolicyRoutes);
    app.use('/api/sa-hr-users', saHrUserRoutes);
    app.use('/api/sa-managers', saManagerRoutes);
    app.use('/api/sa-coordinators', saCoordinatorRoutes);
    app.use('/api/sa-employees', saEmployeeRoutes);
    app.use('/api/sa-attendance', saAttendanceRoutes);
    app.use('/api/sa-office-location-settings', saOfficeLocationRoutes);
    app.use('/api/sa-reimbursements', saReimbursementRoutes);
    app.use('/api/sa-salary-structure', saSalaryRoutes);
    app.use('/api/sa-payslips', saPayslipRoutes);
    app.use('/api/sa-payroll', saPayrollRoutes);
    app.use('/api/notifications', notificationRoutes);

    app.use('/api/sa-app-version', saAppVersionRoutes);

    app.use('/api/hr-profile', hrProfileRoutes);
    app.use('/api/hr-attendance', hrAttendanceRoutes);

    app.use('/api/employee-profile', employeeProfileRoutes);
    app.use('/api/attendance', empAttendanceRoutes);
    app.use('/api/leave', empLeaveRoutes);
    app.use('/api/hr-leave', empLeaveRoutes);
    app.use('/api/payroll', empPayrollRoutes);
    app.use('/api/reimbursements', empReimbursementRoutes);
    app.use('/api/assets', empAssetRoutes);
    app.use('/api/client-visits', empClientVisitRoutes);

    app.use('/api/coordinator-attendance', coordAttendanceRoutes);
    app.use('/api/coordinator-live-tracking', coordLiveTrackingRoutes);
    app.use('/api/coordinator-profile', coordProfileRoutes);
    app.use('/api/coordinator-settings', coordSettingsRoutes);
    app.use('/api/coordinator-client-visits', coordClientVisitRoutes);

    app.listen(PORT, () => {
        console.log(`Worker ${process.pid} running and listening on port ${PORT}`);
    });
}
