import { useEffect, useState } from 'react';
import './workspace.css';
import WorkspaceTour from './WorkspaceTour';

import { WorkspaceAppearance, appearanceStorageKey, readAppearance, storeAppearance } from './workspaceAppearance';

const systemQuery = '(prefers-color-scheme: dark)';

const WorkspaceShell = ({ role, children, tourReady = true }) => {
    const [appearance, setPreference] = useState(readAppearance);
    const [systemDark, setSystemDark] = useState(() => window.matchMedia(systemQuery).matches);

    useEffect(() => {
        const media = window.matchMedia(systemQuery);
        const onMediaChange = (event) => setSystemDark(event.matches);
        const onStorageChange = (event) => {
            if (event.key === appearanceStorageKey || event.key === null) setPreference(readAppearance());
        };
        media.addEventListener('change', onMediaChange);
        window.addEventListener('storage', onStorageChange);
        return () => {
            media.removeEventListener('change', onMediaChange);
            window.removeEventListener('storage', onStorageChange);
        };
    }, []);

    const chooseAppearance = (choice) => {
        setPreference(choice);
        storeAppearance(choice);
    };

    const theme = appearance === 'system' ? (systemDark ? 'dark' : 'light') : appearance;

    return (
        <div className="avg-workspace" data-workspace-role={role} data-theme={theme} data-appearance={appearance}>
            <WorkspaceAppearance.Provider value={{ appearance, chooseAppearance }}>
                <WorkspaceTour role={role} ready={tourReady}>{children}</WorkspaceTour>
            </WorkspaceAppearance.Provider>
        </div>
    );
};

export default WorkspaceShell;
