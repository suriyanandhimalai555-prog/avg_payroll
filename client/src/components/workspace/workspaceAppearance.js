import { createContext } from 'react';

export const WorkspaceAppearance = createContext(null);
export const appearanceStorageKey = 'avg-workspace-appearance';
export const appearanceOptions = ['system', 'light', 'dark'];

export const readAppearance = () => {
    try {
        const stored = window.localStorage.getItem(appearanceStorageKey);
        return appearanceOptions.includes(stored) ? stored : 'system';
    } catch {
        return 'system';
    }
};

export const storeAppearance = (appearance) => {
    try {
        window.localStorage.setItem(appearanceStorageKey, appearance);
    } catch {
        // The workspace still applies the selection for the current visit.
    }
};
