import * as xlsx from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import {
    FaHandshake, FaMapMarkerAlt, FaRegImage, FaSearch, FaFilter,
    FaFileExcel, FaFilePdf, FaTimes, FaEye, FaUsers, FaUserTie,
    FaCrown, FaCalendarDay, FaCalendarAlt, FaBuilding, FaClock,
    FaChevronLeft, FaChevronRight, FaPhoneAlt, FaTasks
} from 'react-icons/fa';
import Button from '../../common/Button';
import VisitPhoto from '../../visits/VisitPhoto';

const endpoint = '/api/sa-client-visits';
const api = `${import.meta.env.VITE_API_URL}${endpoint}`;
const emptyFilters = {
    q: '',
    classification: '',
    user: '',
    company: '',
    branch: '',
    department: '',
    head: '',
    client: '',
    period: '',
    from: '',
    to: ''
};
const classifications = ['Employee', 'Coordinator Head', 'Coordinator'];

const inputStyle =
    'w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-[#010a1f] bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 hover:border-slate-300 transition-all';

const dateText = (value, zone) =>
    value
        ? new Intl.DateTimeFormat('en-IN', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: zone
          }).format(new Date(value))
        : '—';

const getClassificationBadge = (classification) => {
    if (classification === 'Coordinator Head') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (classification === 'Coordinator') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-blue-50 text-[#0437cc] border-blue-200';
};

const getAvatarGradient = (classification) => {
    if (classification === 'Coordinator Head') return 'from-[#f77704] to-amber-500';
    if (classification === 'Coordinator') return 'from-indigo-500 to-purple-600';
    return 'from-[#0437cc] to-[#1f56d6]';
};

const exportRow = (record, zone) => ({
    'Visit ID': record.key,
    Name: record.user_name,
    'User ID': record.user_code,
    Classification: record.classification,
    Company: record.company,
    Branch: record.branch,
    Department: record.department,
    Designation: record.designation,
    'Coordinator Head': record.head_name,
    Client: record.client_name,
    Location: record.location_address,
    Purpose: record.meeting_purpose,
    Remarks: record.remarks,
    Visited: dateText(record.visited_at, zone),
    Created: dateText(record.created_at, zone),
    Photos: record.attachment_count
});

function VisitDetails({ record, zone, close }) {
    const dialog = useRef(null);

    useEffect(() => {
        const previous = document.activeElement;
        dialog.current?.focus();
        return () => previous?.focus();
    }, []);

    const wrapFocus = (event) => {
        if (event.key !== 'Tab') return;
        const controls = [...dialog.current.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]')];
        const edge = event.shiftKey ? controls[0] : controls.at(-1);
        if (document.activeElement !== edge && document.activeElement !== dialog.current) return;
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    };

    const available =
        record.latitude != null &&
        record.longitude != null &&
        Math.abs(Number(record.latitude)) <= 90 &&
        Math.abs(Number(record.longitude)) <= 180;
    const geo = [Number(record.latitude), Number(record.longitude)];

    const detail = {
        ...exportRow(record, zone),
        Contact: [record.contact_person, record.contact_phone].filter(Boolean).join(' · '),
        Coordinates: available ? geo.join(', ') : 'Unavailable'
    };

    return (
        <div
            className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto animate-in fade-in zoom-in-95 duration-200"
            onClick={close}
        >
            <section
                ref={dialog}
                tabIndex={-1}
                onKeyDown={wrapFocus}
                role="dialog"
                aria-modal="true"
                aria-labelledby="visit-detail-title"
                className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col my-auto max-h-[90vh]"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>

                <header className="sticky top-0 z-20 px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 backdrop-blur-sm">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                            <FaHandshake className="text-[#0437cc] text-sm" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 id="visit-detail-title" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                    {record.client_name}
                                </h2>
                                {record.classification && (
                                    <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded border ${getClassificationBadge(record.classification)}`}>
                                        {record.classification}
                                    </span>
                                )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium truncate">
                                {record.user_name || record.user_code} • {dateText(record.visited_at, zone)}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={close}
                        className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                    >
                        <FaTimes className="text-sm" />
                    </button>
                </header>

                <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {Object.entries(detail).map(([label, value]) => (
                            <div key={label} className="bg-slate-50/80 border border-slate-100 rounded-xl p-3 min-w-0">
                                <dt className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{label}</dt>
                                <dd className="text-xs sm:text-sm font-semibold text-[#010a1f] break-words">{value || '—'}</dd>
                            </div>
                        ))}
                    </dl>

                    <section aria-label="Recorded location" className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4">
                        <h3 className="text-xs font-bold text-[#010a1f] uppercase tracking-wider mb-3 flex items-center gap-2">
                            <FaMapMarkerAlt className="text-[#0437cc]" /> Recorded Location
                        </h3>
                        {available ? (
                            <MapContainer center={geo} zoom={15} className="h-60 rounded-xl relative z-0 border border-slate-200">
                                <TileLayer
                                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                    attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                                />
                                <CircleMarker center={geo} radius={8} color="#0437cc" />
                            </MapContainer>
                        ) : (
                            <p className="text-xs text-slate-500 font-medium">No valid coordinates were recorded.</p>
                        )}
                    </section>

                    {record.attachment_count > 0 && (
                        <section aria-label="Visit photos" className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4">
                            <h3 className="text-xs font-bold text-[#010a1f] uppercase tracking-wider mb-3 flex items-center gap-2">
                                <FaRegImage className="text-[#0437cc]" /> Visit Photos ({record.attachment_count})
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {Array.from({ length: record.attachment_count }, (_, index) => (
                                    <div key={index} className="min-h-24 bg-white rounded-xl overflow-hidden border border-slate-200 shadow-xs">
                                        <VisitPhoto
                                            src={`${endpoint}/${record.source}/${record.id}/attachments/${index + 1}`}
                                            alt={`Visit photo ${index + 1}`}
                                            className="w-full h-36 object-contain"
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            </section>
        </div>
    );
}

export default function SuperAdminClientVisitLogsCom() {
    const [draft, setDraft] = useState(emptyFilters);
    const [filters, setFilters] = useState(emptyFilters);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [details, setDetails] = useState(null);
    const [exporting, setExporting] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        axios
            .get(api, { params: { ...filters, page }, signal: controller.signal })
            .then(({ data }) => {
                setResult(data);
                setError('');
            })
            .catch((err) => {
                if (!controller.signal.aborted) {
                    setResult(null);
                    setError(err.response?.data?.message || 'Unable to load client visits.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [filters, page]);

    useEffect(() => {
        if (!details) return;
        const handleKey = (event) => {
            if (event.key === 'Escape') setDetails(null);
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [details]);

    const apply = (next) => {
        setLoading(true);
        setPage(1);
        setFilters({ ...next });
    };

    const change = ({ target }) =>
        setDraft((prev) => ({
            ...prev,
            [target.name]: target.value,
            ...(target.name === 'period' && target.value !== 'custom' ? { from: '', to: '' } : {}),
            ...(['from', 'to'].includes(target.name) ? { period: 'custom' } : {})
        }));

    const view = async (record) => {
        try {
            const { data } = await axios.get(`${api}/${record.source}/${record.id}`);
            setDetails(data);
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load visit details.');
        }
    };

    const exportVisits = async (kind) => {
        setExporting(true);
        try {
            const { data } = await axios.get(api, { params: { ...filters, export: 1 } });
            const rows = data.records.map((record) => exportRow(record, data.timezone));
            if (!rows.length) return;
            if (kind === 'Excel') {
                const workbook = xlsx.utils.book_new();
                xlsx.utils.book_append_sheet(workbook, xlsx.utils.json_to_sheet(rows), 'Client visits');
                xlsx.writeFile(workbook, 'AVG-Payroll-client-visits.xlsx');
            } else {
                const doc = new jsPDF({ orientation: 'landscape' });
                doc.setTextColor('#010a1f');
                doc.setFontSize(16);
                doc.text('AVG Payroll | Client visit logs', 14, 16);
                const columns = ['Visit ID', 'Name', 'Classification', 'Client', 'Location', 'Purpose', 'Visited'];
                autoTable(doc, {
                    startY: 23,
                    head: [columns],
                    body: rows.map((row) => columns.map((column) => row[column] || '')),
                    styles: { fontSize: 8 },
                    headStyles: { fillColor: '#0437cc' }
                });
                doc.save('AVG-Payroll-client-visits.pdf');
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to export client visits.');
        } finally {
            setExporting(false);
        }
    };

    const pages = Math.max(1, Math.ceil((result?.summary.total || 0) / (result?.pageSize || 25)));
    const hasActiveFilters = Object.values(filters).some((v) => String(v || '').trim() !== '');

    const statCards = [
        { key: 'total', label: 'Total Visits', icon: FaHandshake, gradient: 'from-[#0437cc] to-[#1f56d6]', glow: 'shadow-[#0437cc]/25' },
        { key: 'employee', label: 'Employee', icon: FaUsers, gradient: 'from-teal-500 to-emerald-500', glow: 'shadow-teal-500/25' },
        { key: 'head', label: 'Coord. Head', icon: FaCrown, gradient: 'from-[#f77704] to-amber-500', glow: 'shadow-orange-500/25' },
        { key: 'coordinator', label: 'Coordinator', icon: FaUserTie, gradient: 'from-indigo-500 to-purple-600', glow: 'shadow-indigo-500/25' },
        { key: 'today', label: 'Today', icon: FaCalendarDay, gradient: 'from-sky-500 to-blue-600', glow: 'shadow-sky-500/25' },
        { key: 'month', label: 'This Month', icon: FaCalendarAlt, gradient: 'from-slate-600 to-slate-700', glow: 'shadow-slate-500/25' }
    ];

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 relative w-full overflow-hidden">
            {/* ==================== PAGE HEADER ==================== */}
            <div className="avg-panel avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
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
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Field Activity Logs</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">
                                Client Visit Logs
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Review visits recorded by employees, coordinator heads, and coordinators.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="outline"
                            icon={FaFileExcel}
                            disabled={loading || exporting || !result?.summary.total}
                            onClick={() => exportVisits('Excel')}
                            className="avg-action w-full sm:w-auto border-green-200 text-green-700 hover:bg-green-50 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Export Excel
                        </Button>
                        <Button
                            variant="primary"
                            icon={FaFilePdf}
                            disabled={loading || exporting || !result?.summary.total}
                            onClick={() => exportVisits('PDF')}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Export PDF
                        </Button>
                    </div>
                </div>
            </div>

            {/* ==================== STAT CARDS ==================== */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                {statCards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <div
                            key={card.key}
                            className="avg-panel group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md hover:-translate-y-0.5"
                        >
                            <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl opacity-10 bg-gradient-to-br ${card.gradient} pointer-events-none`}></div>
                            <div className="relative min-w-0 pr-2">
                                <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 truncate">
                                    {card.label}
                                </p>
                                <p className="text-xl sm:text-2xl lg:text-[28px] font-black text-[#010a1f] tracking-tight tabular-nums">
                                    {loading ? '—' : (result?.summary[card.key] ?? '—')}
                                </p>
                            </div>
                            <div className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${card.gradient} flex items-center justify-center text-white shadow-md ${card.glow} group-hover:scale-105 transition-transform duration-300`}>
                                <Icon className="text-sm sm:text-base" />
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* ==================== FILTER PANEL ==================== */}
            <form
                className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden"
                onSubmit={(event) => {
                    event.preventDefault();
                    apply(draft);
                }}
            >
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                            <FaFilter className="text-sm" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Filter Visit Logs</h2>
                            <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                                Narrow down by role, organization, coordinator head, client, or date range
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            icon={FaTimes}
                            disabled={!hasActiveFilters && !Object.values(draft).some(Boolean)}
                            onClick={() => {
                                setDraft(emptyFilters);
                                apply(emptyFilters);
                            }}
                            className="avg-action border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50 rounded-xl text-xs py-2"
                        >
                            Reset
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            icon={FaSearch}
                            className="avg-action shadow-md shadow-[#0437cc]/20 rounded-xl text-xs py-2"
                        >
                            Apply Filters
                        </Button>
                    </div>
                </div>

                <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[
                        ['q', 'Search Visits', 'Search notes, location, client…'],
                        ['user', 'User ID', 'e.g., EMP001 / CRD001'],
                        ['company', 'Company', 'Company name'],
                        ['branch', 'Branch', 'Branch name'],
                        ['department', 'Department', 'Department name'],
                        ['client', 'Client Name', 'Client or company'],
                        ['head', 'Coordinator Head', 'Head name or ID']
                    ].map(([key, label, placeholder]) => (
                        <div key={key} className="space-y-1">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</label>
                            <input
                                className={inputStyle}
                                name={key}
                                type="search"
                                placeholder={placeholder}
                                value={draft[key]}
                                onChange={change}
                            />
                        </div>
                    ))}

                    <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Classification</label>
                        <select className={inputStyle} name="classification" value={draft.classification} onChange={change}>
                            <option value="">All Users</option>
                            {classifications.map((value) => (
                                <option key={value} value={value}>{value}</option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Visit Period</label>
                        <select className={inputStyle} name="period" value={draft.period} onChange={change}>
                            <option value="">Any Date</option>
                            <option value="today">Today</option>
                            <option value="week">This Week</option>
                            <option value="month">This Month</option>
                            <option value="custom">Custom Dates</option>
                        </select>
                    </div>

                    {draft.period === 'custom' &&
                        [
                            ['from', 'Start Date'],
                            ['to', 'End Date']
                        ].map(([key, label]) => (
                            <div key={key} className="space-y-1">
                                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</label>
                                <input className={inputStyle} type="date" name={key} value={draft[key]} onChange={change} />
                            </div>
                        ))}
                </div>
            </form>

            {/* ==================== ERROR BANNER ==================== */}
            {error && (
                <div role="alert" className="bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                        <FaTimes className="text-red-600 text-xs" />
                    </span>
                    {error}
                </div>
            )}

            {/* ==================== RESULTS TABLE ==================== */}
            <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40">
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f]">Recorded Client Visits</h2>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {loading ? 'Fetching visit records…' : `${result?.summary.total ?? 0} total visits found`}
                        </p>
                    </div>
                    {result && (
                        <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full w-max">
                            Page {page} of {pages}
                        </span>
                    )}
                </div>

                {loading ? (
                    <div role="status" className="p-16 text-center flex flex-col items-center justify-center">
                        <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                        <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading visits…</p>
                    </div>
                ) : !result?.records.length ? (
                    <div className="p-16 text-center flex flex-col items-center justify-center">
                        <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                            <FaHandshake className="text-xl text-slate-300" />
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-500">No visits match the selected filters.</p>
                    </div>
                ) : (
                    <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar" tabIndex={0} aria-label="Client visit results">
                        <table className="w-full text-left border-collapse min-w-[960px]">
                            <thead>
                                <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Visit ID</th>
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Member</th>
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Client</th>
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Location</th>
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Purpose</th>
                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Visited</th>
                                    <th className="px-5 py-3.5 font-bold text-center whitespace-nowrap">Photos</th>
                                    <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {result.records.map((record) => (
                                    <tr key={record.key} className="hover:bg-slate-50/60 transition-colors group">
                                        <td className="px-5 py-3.5">
                                            <span className="text-[10px] font-mono font-bold text-[#0437cc] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md whitespace-nowrap">
                                                {record.key}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${getAvatarGradient(record.classification)} flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm`}>
                                                    {(record.user_name || record.user_code || 'U').charAt(0)}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                                            {record.user_name || record.user_code}
                                                        </p>
                                                        {record.classification && (
                                                            <span className={`text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${getClassificationBadge(record.classification)}`}>
                                                                {record.classification}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                                                        {[record.user_code, record.department].filter(Boolean).join(' · ')}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate max-w-[180px]">
                                                {record.client_name}
                                            </p>
                                            {record.company && (
                                                <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1 truncate max-w-[180px]">
                                                    <FaBuilding className="text-[9px] shrink-0" /> {record.company}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span className="inline-flex items-start gap-1.5 text-xs text-slate-600 max-w-[220px]">
                                                <FaMapMarkerAlt className="text-[#f77704] text-[11px] shrink-0 mt-0.5" aria-hidden="true" />
                                                <span className="line-clamp-2">{record.location_address || '—'}</span>
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <p className="text-xs text-slate-600 truncate max-w-[200px]" title={record.meeting_purpose}>
                                                {record.meeting_purpose || '—'}
                                            </p>
                                        </td>
                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                                <FaClock className="text-slate-400 text-[10px]" />
                                                {dateText(record.visited_at, result.timezone)}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-center">
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                                <FaRegImage className="text-[10px] text-[#0437cc]" aria-hidden="true" />
                                                {record.attachment_count}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <button
                                                type="button"
                                                onClick={() => view(record)}
                                                className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all"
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
                    <footer className="flex flex-wrap justify-between gap-3 px-5 py-3.5 border-t border-slate-100 bg-slate-50/40 text-xs sm:text-sm items-center">
                        <p className="font-semibold text-slate-500">
                            {result.summary.total} visits • Page {page} of {pages}
                        </p>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                icon={FaChevronLeft}
                                className="avg-action rounded-xl text-xs py-1.5 border-slate-200"
                                disabled={loading || page <= 1}
                                onClick={() => {
                                    setLoading(true);
                                    setPage(page - 1);
                                }}
                            >
                                Previous
                            </Button>
                            <Button
                                variant="outline"
                                className="avg-action rounded-xl text-xs py-1.5 border-slate-200 inline-flex items-center gap-1.5"
                                disabled={loading || page >= pages}
                                onClick={() => {
                                    setLoading(true);
                                    setPage(page + 1);
                                }}
                            >
                                Next <FaChevronRight className="text-[10px]" />
                            </Button>
                        </div>
                    </footer>
                )}
            </section>

            {details && (
                <VisitDetails
                    record={details}
                    zone={result?.timezone || 'Asia/Kolkata'}
                    close={() => setDetails(null)}
                />
            )}
        </div>
    );
}