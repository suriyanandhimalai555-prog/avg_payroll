import axios from 'axios';
import { createContext } from 'react';

export const WorkspaceNotifications = createContext(null);

export const attendanceRoutes = {
    employee: '/employee/attendance',
    hr: '/hr/my-attendance',
    coordinator: '/coordinator/attendance/my-attendance'
};

export const notificationsApi = axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}/api/notifications`,
    timeout: 12000
});

// AuthContext updates Axios's default token when the active account changes.
notificationsApi.interceptors.request.use(config => {
    config.headers.Authorization = axios.defaults.headers.common.Authorization;
    return config;
}, undefined, { synchronous: true });
