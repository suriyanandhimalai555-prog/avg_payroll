import { createContext } from 'react';

export const WorkspaceTourContext = createContext(null);

export function tourPreferenceKey(type, userId) {
    return `avg-workspace-tour-v1:${type}:${userId}`;
}

export function readTourPreference(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
}

export function saveTourPreference(key, value) {
    try { window.localStorage.setItem(key,value); } catch { /* The tour remains usable without storage. */ }
}
