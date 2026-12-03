import WorkspaceShell from '../components/workspace/WorkspaceShell';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { Outlet } from 'react-router-dom';
import CoordinatorsSidebar from '../components/coordinator/CoordinatorsSidebar';
import CoordinatorsNavbar from '../components/coordinator/CoordinatorsNavbar';
import { useAuth } from '../context/AuthContext';
import { teamVisitApi } from '../components/coordinator/teamRecordQueries';

const CoordinatorsLayout = () => {
    const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false);
    const [scope, setScope] = useState(null);
    const { user } = useAuth();
    const accountId = user?.id;
    const team = scope?.accountId === accountId ? scope?.data : null;
    useEffect(() => {
        if (!accountId) return;
        const controller = new AbortController();
        axios.get(`${teamVisitApi}/scope`, { signal: controller.signal })
            .then(({data}) => { if (!controller.signal.aborted) setScope({accountId,data}); })
            .catch(() => {});
        return () => controller.abort();
    }, [accountId]);

    return (
        <WorkspaceShell role="coordinator" coordinatorTeamLevel={team?.level}>
            <CoordinatorsSidebar isDesktopCollapsed={isDesktopCollapsed} coordinatorTeamLevel={team?.level} />

            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
                <CoordinatorsNavbar
                    isDesktopCollapsed={isDesktopCollapsed}
                    toggleDesktopSidebar={() => setIsDesktopCollapsed((prev) => !prev)}
                />

                <main data-tour="workspace-page" id="workspace-content" className="avg-content">
                    <div className="avg-column">
                        <Outlet context={{team}} />
                    </div>
                </main>
            </div>
        </WorkspaceShell>
    );
};

export default CoordinatorsLayout;

