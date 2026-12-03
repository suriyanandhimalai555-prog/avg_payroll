import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import {
    FaHandshake, FaFileExcel, FaFilePdf, FaCalendarDay,
    FaCrown, FaUserTie, FaUsers, FaMapMarkerAlt, FaClock,
    FaEye, FaTimes, FaShieldAlt
} from 'react-icons/fa';
import Button from '../common/Button';
import VisitDetails from '../visits/VisitDetails';
import { dateText, writeVisitExport } from '../visits/visitLogPresentation';
import { TeamFilter, TeamPagination, TeamRecordFilters, TeamRecordStats } from './CoordinatorTeamRecords';
import { teamOptions, teamVisitApi, teamVisitPath } from './teamRecordQueries';

const empty = { q: '', head: '', user: '', classification: '', from: '', to: '' };

const getClassificationBadge = (classification) => {
    if (classification === 'State Head' || classification === 'Coordinator Head') {
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    if (classification === 'Coordinator') {
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    }
    return 'bg-blue-50 text-[#0437cc] border-blue-200';
};

export default function CoordinatorTeamVisitLogs() {
    const { team } = useOutletContext();
    const [draft, setDraft] = useState(empty);
    const [filters, setFilters] = useState(empty);
    const [page, setPage] = useState(1);
    const [request, setRequest] = useState(null);
    const [notice, setNotice] = useState('');
    const [detail, setDetail] = useState(null);
    const [busy, setBusy] = useState('');
    const [retry, setRetry] = useState(0);
    const hasHeads = team?.level === 'Coordinator Head';
    const denied = team?.level === 'Coordinator';

    useEffect(() => {
        if (denied) return;
        const controller = new AbortController();
        axios.get(`${teamVisitApi}/logs`, { params: { ...filters, page }, signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setRequest({ data }); })
            .catch((error) => {
                if (!controller.signal.aborted) setRequest({ error: error.response?.data?.message || 'Unable to load client visits.' });
            });
        return () => controller.abort();
    }, [filters, page, denied, retry]);

    const result = request?.data;
    const counts = result?.summary;
    const { heads, coordinators } = teamOptions(team?.members, draft.head);
    const options = (name, rows) => [['', name], ...rows];
    const change = ({ target: { name, value } }) =>
        setDraft((previous) => ({
            ...previous,
            [name]: value,
            ...(name === 'head' || (name === 'classification' && value === 'State Head') ? { user: '' } : {})
        }));

    function apply(next) {
        setFilters({ ...next });
        setPage(1);
        setRequest(null);
        setNotice('');
    }

    async function openVisit(id) {
        setBusy('details');
        setNotice('');
        try { setDetail((await axios.get(`${teamVisitApi}/${id}`)).data); }
        catch (error) { setNotice(error.response?.data?.message || 'Unable to load visit details.'); }
        finally { setBusy(''); }
    }

    async function exportVisits(kind) {
        setBusy('export');
        setNotice('');
        try {
            const { data } = await axios.get(`${teamVisitApi}/logs`, { params: { ...filters, export: 1 } });
            writeVisitExport(kind, data.records, data.timezone);
        } catch (error) {
            setNotice(error.response?.data?.message || 'Unable to export client visits.');
        } finally {
            setBusy('');
        }
    }

    const totalPages = result ? Math.max(1, Math.ceil((counts?.total || 0) / (result.pageSize || 25))) : 1;

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 min-w-0 relative w-full overflow-hidden">
            {/* ==================== PAGE HEADER ==================== */}
            <header className="avg-panel avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaHandshake className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Team Field Activity</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">
                                Client Visit Logs
                            </h1>
                            <p className="avg-team-muted text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Review visits recorded by your assigned team.
                            </p>
                        </div>
                    </div>

                    {!denied && (
                        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                            <Button
                                variant="outline"
                                icon={FaFileExcel}
                                disabled={!counts?.total || !!busy}
                                onClick={() => exportVisits('Excel')}
                                className="avg-action w-full sm:w-auto border-green-200 text-green-700 hover:bg-green-50 rounded-xl text-xs sm:text-sm py-2"
                            >
                                Export Excel
                            </Button>
                            <Button
                                variant="primary"
                                icon={FaFilePdf}
                                disabled={!counts?.total || !!busy}
                                onClick={() => exportVisits('PDF')}
                                className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                            >
                                Export PDF
                            </Button>
                        </div>
                    )}
                </div>
            </header>

            {denied ? (
                <div role="alert" className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 p-8 sm:p-12 text-center max-w-lg mx-auto">
                    <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 text-[#f77704] flex items-center justify-center mx-auto mb-4">
                        <FaShieldAlt className="text-xl" />
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-[#010a1f]">Reporting Lead Access Only</h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                        Team visits are available to assigned reporting leads.
                    </p>
                </div>
            ) : (
                <>
                    {/* ==================== STAT CARDS ==================== */}
                    <TeamRecordStats
                        loading={!counts}
                        items={[
                            ['Total Visits', counts?.total, FaHandshake],
                            ['Today’s Visits', counts?.today, FaCalendarDay],
                            ...(hasHeads ? [['State Head Visits', counts?.stateHead, FaCrown]] : []),
                            ['Coordinator Visits', counts?.coordinator, FaUserTie],
                            ['Members With Visits', counts?.members, FaUsers]
                        ]}
                    />

                    {/* ==================== FILTERS ==================== */}
                    <TeamRecordFilters
                        tour="team-visit-filters"
                        title="Filter Team Visits"
                        subtitle="Search by client, member, state head, coordinator, or date range"
                        onSubmit={() => apply(draft)}
                        onReset={() => { setDraft(empty); apply(empty); }}
                    >
                        <TeamFilter name="q" label="Search Visits" placeholder="Client, name, or ID" value={draft.q} onChange={change} />
                        {hasHeads && (
                            <>
                                <TeamFilter
                                    name="classification"
                                    label="Visit Group"
                                    options={options('All Team Visits', [
                                        ['State Head', 'State Head Visits'],
                                        ['Coordinator', 'Coordinator Visits']
                                    ])}
                                    value={draft.classification}
                                    onChange={change}
                                />
                                <TeamFilter name="head" label="State Head" options={options('All State Heads', heads)} value={draft.head} onChange={change} />
                            </>
                        )}
                        {draft.classification !== 'State Head' && (
                            <TeamFilter name="user" label="Coordinator" options={options('All Coordinators', coordinators)} value={draft.user} onChange={change} />
                        )}
                        <TeamFilter type="date" name="from" label="From Date" value={draft.from} onChange={change} />
                        <TeamFilter type="date" name="to" label="To Date" value={draft.to} onChange={change} />
                    </TeamRecordFilters>

                    {/* ==================== NOTICE ==================== */}
                    {notice && (
                        <div role="alert" className="avg-team-error bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                                <FaTimes className="text-red-600 text-xs" />
                            </span>
                            {notice}
                        </div>
                    )}

                    {/* ==================== RESULTS TABLE ==================== */}
                    <section className="avg-panel avg-team-surface relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden" data-tour="team-visit-results">
                        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40">
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f]">Team Client Visits</h2>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    {!result ? 'Fetching client visits…' : `${counts?.total ?? 0} total visits recorded`}
                                </p>
                            </div>
                            {result && (
                                <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full w-max">
                                    Page {page} of {totalPages}
                                </span>
                            )}
                        </div>

                        {request?.error ? (
                            <div className="p-8 text-center space-y-3" role="alert">
                                <p className="avg-team-error text-sm font-semibold text-red-600">{request.error}</p>
                                <Button variant="outline" className="avg-action rounded-xl text-xs" onClick={() => { setRequest(null); setRetry((value) => value + 1); }}>
                                    Retry
                                </Button>
                            </div>
                        ) : !result ? (
                            <div className="p-16 text-center flex flex-col items-center justify-center" role="status">
                                <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                                <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading client visits…</p>
                            </div>
                        ) : !result.records.length ? (
                            <div className="p-16 text-center flex flex-col items-center justify-center">
                                <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                                    <FaHandshake className="text-xl text-slate-300" />
                                </div>
                                <p className="avg-team-muted text-xs sm:text-sm font-semibold text-slate-500">No matching team visits.</p>
                            </div>
                        ) : (
                            <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar" tabIndex={0} aria-label="Team client visit results">
                                <table className="w-full min-w-[820px] text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                            {['Team Member', 'Reporting State Head', 'Client', 'Purpose', 'Visited', 'Location', 'Actions'].map((label) => (
                                                <th key={label} scope="col" className={`px-5 py-3.5 font-bold whitespace-nowrap ${label === 'Actions' ? 'text-right' : ''}`}>
                                                    {label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {result.records.map((record) => (
                                            <tr key={record.id} className="hover:bg-slate-50/60 transition-colors group">
                                                <td className="px-5 py-3.5">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                                                            {(record.user_name || 'U').charAt(0)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{record.user_name}</p>
                                                                {record.classification && (
                                                                    <span className={`text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${getClassificationBadge(record.classification)}`}>
                                                                        {record.classification}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="avg-team-muted text-[10px] font-mono font-semibold text-slate-500 mt-0.5">
                                                                {record.user_code}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5 text-xs sm:text-sm font-medium text-slate-700">
                                                    {record.state_head_name || '—'}
                                                </td>
                                                <td className="px-5 py-3.5 text-xs sm:text-sm font-bold text-[#010a1f]">
                                                    {record.client_name}
                                                </td>
                                                <td className="px-5 py-3.5">
                                                    <p className="text-xs text-slate-600 line-clamp-2 max-w-64">{record.meeting_purpose}</p>
                                                </td>
                                                <td className="px-5 py-3.5 whitespace-nowrap">
                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                                        <FaClock className="text-slate-400 text-[10px]" />
                                                        {dateText(record.visited_at, result.timezone)}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5">
                                                    <span className="inline-flex items-start gap-1.5 text-xs text-slate-600 max-w-48">
                                                        <FaMapMarkerAlt className="text-[#f77704] text-[11px] shrink-0 mt-0.5" aria-hidden="true" />
                                                        <span className="line-clamp-2">
                                                            {record.location_address || (record.latitude != null ? 'Coordinates recorded' : '—')}
                                                        </span>
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-right">
                                                    <button
                                                        type="button"
                                                        disabled={!!busy}
                                                        onClick={() => openVisit(record.id)}
                                                        className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all disabled:opacity-50"
                                                    >
                                                        <FaEye className="text-[11px]" /> View
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {result && (
                            <TeamPagination
                                page={page}
                                pages={totalPages}
                                onChange={(next) => { setRequest(null); setPage(next); }}
                            />
                        )}
                    </section>
                </>
            )}

            {detail && (
                <VisitDetails
                    record={detail}
                    zone={result?.timezone}
                    close={() => setDetail(null)}
                    photoPath={(index) => `${teamVisitPath}/${detail.id}/attachments/${index}`}
                />
            )}
        </div>
    );
}