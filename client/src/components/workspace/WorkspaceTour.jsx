import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { workspaceTours } from './workspaceTours';
import { WorkspaceTourContext, readTourPreference, saveTourPreference, tourPreferenceKey } from './workspaceTourContext';
import './workspaceTour.css';

const routePath = path => path.replace(/\/$/, '') || '/';

export default function WorkspaceTour({ role, ready, children, coordinatorTeamLevel }) {
    const auth = useAuth();
    const user = auth?.user;
    const definitions = workspaceTours(role,user,coordinatorTeamLevel);
    if (!user?.id || !definitions) return children;
    const key = tourPreferenceKey(definitions.type,user.id);
    return <TourWorkspace key={key} definitions={definitions} preferenceKey={key} ready={ready}>{children}</TourWorkspace>;
}

function TourWorkspace({ definitions, preferenceKey, ready, children }) {
    const navigate = useNavigate();
    const route = routePath(useLocation().pathname);
    const [preference, setPreference] = useState(() => readTourPreference(preferenceKey));
    const [active, setActive] = useState(null);
    const pendingRoute = useRef(null);
    const welcome = ready && !active && !preference && route === definitions.dashboard.path;

    const acknowledge = value => {
        setPreference(value);
        saveTourPreference(preferenceKey,value);
    };

    function start(tour) {
        if (tour.path !== route) {
            pendingRoute.current = tour.path;
            navigate(tour.path);
        }
        setActive(tour);
    }

    useEffect(() => {
        if (!active) return;
        if (route === active.path) {
            pendingRoute.current = null;
            return;
        }
        if (pendingRoute.current === active.path) return;
        const frame = requestAnimationFrame(() => setActive(null));
        return () => cancelAnimationFrame(frame);
    }, [active,route]);

    function finish(result) {
        if (welcome || active === definitions.dashboard || active?.path === definitions.dashboard.path) acknowledge(result);
        pendingRoute.current = null;
        setActive(null);
    }

    return (
        <WorkspaceTourContext.Provider value={{ ...definitions, route, start }}>
            {children}
            {welcome && <TourDialog key="welcome" onClose={() => finish('dismissed')}
                onStart={() => start(definitions.dashboard)} />}
            {ready && active?.path === route && <TourDialog key={active.path} tour={active} onClose={finish} />}
        </WorkspaceTourContext.Provider>
    );
}

function TourDialog({ tour, onClose, onStart }) {
    const dialog = useRef(null);
    const panel = useRef(null);
    const titleId = useId();
    const contentId = useId();
    const [index, setIndex] = useState(0);
    const [placement, setPlacement] = useState(null);
    const current = tour?.steps[index];
    const targetKey = current?.target;

    useEffect(() => {
        const element = dialog.current;
        const previousFocus = document.activeElement;
        element.showModal();
        element.querySelector('.avg-tour-primary')?.focus({ preventScroll:true });
        return () => {
            element.close();
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll:true });
        };
    }, []);

    useEffect(() => {
        const element = dialog.current;
        const workspace = element.closest('.avg-workspace');
        let frame;
        let target;
        const observer = new ResizeObserver(() => queue());
        if (panel.current) observer.observe(panel.current);

        function update() {
            const candidate = targetKey && (Array.from(workspace.querySelectorAll(`[data-tour="${targetKey}"]`))
                .find(node => node.getBoundingClientRect().width && node.getBoundingClientRect().height)
                || workspace.querySelector('[data-tour="workspace-page"]'));
            if (candidate !== target) {
                if (target) observer.unobserve(target);
                target = candidate;
                if (target) {
                    observer.observe(target);
                    if (target.dataset.tour !== 'workspace-page') target.scrollIntoView({ block:'nearest', inline:'nearest', behavior:'instant' });
                }
            }
            const box = target?.getBoundingClientRect();
            const width = document.documentElement.clientWidth;
            const height = document.documentElement.clientHeight;
            if (!box || box.bottom <= 0 || box.top >= height) {
                setPlacement(null);
                return;
            }
            const pad = 8;
            const left = Math.max(pad,box.left-pad);
            const top = Math.max(pad,box.top-pad);
            const right = Math.min(width-pad,box.right+pad);
            const bottom = Math.min(height-pad,box.bottom+pad);
            const panelWidth = panel.current.offsetWidth;
            const panelHeight = panel.current.offsetHeight;
            const below = bottom+12;
            const above = top-panelHeight-12;
            const x = Math.max(12,Math.min(left,width-panelWidth-12));
            const y = below+panelHeight <= height-12 ? below : above >= 12 ? above : height-panelHeight-12;
            setPlacement(previous => {
                const next = { left,top,right,bottom,x,y:Math.max(12,y) };
                return previous && Object.keys(next).every(key => previous[key] === next[key]) ? previous : next;
            });
        }

        function queue() {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(update);
        }

        const mutations = new MutationObserver(entries => {
            if (entries.some(entry => !element.contains(entry.target))) queue();
        });
        mutations.observe(workspace,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']});
        window.addEventListener('resize',queue);
        workspace.addEventListener('scroll',queue,true);
        queue();
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            mutations.disconnect();
            window.removeEventListener('resize',queue);
            workspace.removeEventListener('scroll',queue,true);
        };
    }, [targetKey]);

    const last = tour && index === tour.steps.length-1;
    const next = () => last ? onClose('completed') : setIndex(index+1);
    const previous = () => setIndex(Math.max(0,index-1));

    return (
        <dialog ref={dialog} className="avg-tour-dialog" aria-labelledby={titleId} aria-describedby={contentId}
            onCancel={event => { event.preventDefault(); onClose('dismissed'); }}
            onKeyDown={event => {
                if (!tour || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
                event.preventDefault();
                if (event.key === 'ArrowLeft') previous();
                else if (!last) next();
            }}>
            {placement ? <div aria-hidden="true" className="avg-tour-highlight"
                style={{ left:placement.left,top:placement.top,width:placement.right-placement.left,height:placement.bottom-placement.top }} />
                : <div aria-hidden="true" className="avg-tour-shade" />}
            <section ref={panel} className="avg-tour-panel" data-positioned={Boolean(placement)}
                style={placement ? {left:placement.x,top:placement.y} : undefined}>
                <button className="avg-tour-close" type="button" aria-label="Close tour" onClick={() => onClose('dismissed')}>×</button>
                <div aria-live="polite">
                    {tour && <p className="avg-tour-progress">{tour.title} · Step {index+1} of {tour.steps.length}</p>}
                    <h2 id={titleId}>{current?.title || 'Welcome to AVG Payroll'}</h2>
                    <p id={contentId}>{current?.text || 'Take a quick tour of your workspace. You can replay it any time from Guided Tours.'}</p>
                </div>
                <div className="avg-tour-actions">
                    {tour ? <>
                        <button type="button" onClick={() => onClose('dismissed')}>Skip</button>
                        <button type="button" onClick={previous} disabled={index === 0}>Previous</button>
                        <button type="button" className="avg-tour-primary" onClick={next}>{last ? 'Finish' : 'Next'}</button>
                    </> : <>
                        <button type="button" onClick={() => onClose('dismissed')}>Maybe Later</button>
                        <button type="button" className="avg-tour-primary" onClick={onStart}>Start Tour</button>
                    </>}
                </div>
            </section>
        </dialog>
    );
}
