import { useEffect, useState } from 'react';
import axios from 'axios';

export const reportingAuth = () => ({ headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } });
export const reportingMessage = error => error.response?.data?.message || 'Unable to load payroll data. Please try again.';
const root = import.meta.env.VITE_API_URL + '/api/sa-payroll';
export const reportingGet = (route, params, signal) => axios.get(root + route, { ...reportingAuth(), params, signal });

export function usePayrollQuery(route, params = {}, enabled = true) {
    const [result, setResult] = useState(null);
    const [version, setVersion] = useState(0);
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)).toString();
    const url = route + (query ? '?' + query : '');
    const key = url + '#' + version;

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        reportingGet(url, undefined, controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ key, data });
        }).catch(error => {
            if (!controller.signal.aborted) setResult({ key, error: reportingMessage(error) });
        });
        return () => controller.abort();
    }, [enabled, key, url]);

    const active = enabled && result?.key === key ? result : null;
    return { data: active?.data, error: active?.error, loading: enabled && !active, retry: () => setVersion(value => value + 1) };
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const periodFormatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const dateFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const inr = value => value == null ? '—' : money.format(value);
export const periodName = date => date ? periodFormatter.format(new Date(date.slice(0, 7) + '-01T00:00:00Z')) : '—';
export const when = value => value ? dateFormatter.format(new Date(value)) : '—';
export const months = Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, '0');
    return [month, new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }).format(new Date('2020-' + month + '-01'))];
});
export const statusText = { locked: 'Locked', estimate: 'Live estimate', configuration: 'Configuration required' };
export const orgDefaults = { companyId: '', branchId: '', departmentId: '' };
export const panel = 'avg-panel min-w-0 rounded-2xl border border-slate-100 bg-white shadow-sm';
export const field = 'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-[#010a1f]';
export const moneyCell = 'whitespace-nowrap text-right tabular-nums';

