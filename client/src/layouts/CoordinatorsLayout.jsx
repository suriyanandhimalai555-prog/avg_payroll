import WorkspaceShell from '../components/workspace/WorkspaceShell';
import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import CoordinatorsSidebar from '../components/coordinator/CoordinatorsSidebar';
import CoordinatorsNavbar from '../components/coordinator/CoordinatorsNavbar';

const CoordinatorsLayout = () => {
    const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false);

    return (
        <WorkspaceShell role="coordinator">
            <CoordinatorsSidebar isDesktopCollapsed={isDesktopCollapsed} />

            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
                <CoordinatorsNavbar
                    isDesktopCollapsed={isDesktopCollapsed}
                    toggleDesktopSidebar={() => setIsDesktopCollapsed((prev) => !prev)}
                />

                <main data-tour="workspace-page" id="workspace-content" className="avg-content">
                    <div className="avg-column">
                        <Outlet />
                    </div>
                </main>
            </div>
        </WorkspaceShell>
    );
};

export default CoordinatorsLayout;

