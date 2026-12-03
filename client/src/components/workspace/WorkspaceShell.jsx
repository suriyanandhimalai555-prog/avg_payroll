import { useEffect, useState } from 'react';
import './workspace.css';
import WorkspaceTour from './WorkspaceTour';
import WorkspaceNotificationProvider from './WorkspaceNotificationProvider';
import { useAuth } from '../../context/AuthContext';

import { WorkspaceAppearance, appearanceStorageKey, readAppearance, storeAppearance } from './workspaceAppearance';

const systemQuery = '(prefers-color-scheme: dark)';

const WorkspaceShell = ({ role, children, tourReady = true, coordinatorTeamLevel }) => {
    const { user } = useAuth();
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
                <WorkspaceNotificationProvider key={`${role}:${user?.id ?? ''}`} account={{ id: user?.id, role }}>
                    <WorkspaceTour role={role} ready={tourReady} coordinatorTeamLevel={coordinatorTeamLevel}>{children}</WorkspaceTour>
                </WorkspaceNotificationProvider>
            </WorkspaceAppearance.Provider>
        </div>
    );
};

export default WorkspaceShell;
