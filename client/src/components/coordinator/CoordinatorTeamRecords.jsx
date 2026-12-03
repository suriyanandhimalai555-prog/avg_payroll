import { useEffect, useRef } from 'react';
import {
    FaFilter, FaSearch, FaTimes, FaChevronLeft, FaChevronRight,
    FaChartBar, FaClipboardList
} from 'react-icons/fa';
import Button from '../common/Button';
import './coordinatorTeamRecords.css';

const STAT_PALETTES = [
    { gradient: 'from-[#0437cc] to-[#1f56d6]', glow: 'shadow-[#0437cc]/25' },
    { gradient: 'from-[#f77704] to-orange-500', glow: 'shadow-orange-500/25' },
    { gradient: 'from-teal-500 to-emerald-500', glow: 'shadow-teal-500/25' },
    { gradient: 'from-red-500 to-rose-500', glow: 'shadow-red-500/25' },
    { gradient: 'from-indigo-500 to-purple-600', glow: 'shadow-indigo-500/25' }
];

const fieldBaseClass =
    'w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-[#010a1f] bg-slate-50/70 focus:bg-white focus:outline-none focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 hover:border-slate-300 transition-all';

export function TeamRecordStats({ items, loading }) {
    return (
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {items.map((item, idx) => {
                const [label, value, CustomIcon] = item;
                const palette = STAT_PALETTES[idx % STAT_PALETTES.length];
                const Icon = CustomIcon || FaChartBar;
                return (
                    <div
                        key={label}
                        className="avg-panel avg-team-surface group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md hover:-translate-y-0.5"
                    >
                        <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl opacity-10 bg-gradient-to-br ${palette.gradient} pointer-events-none`}></div>
                        <div className="relative min-w-0 pr-2">
                            <dt className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 truncate">
                                {label}
                            </dt>
                            <dd className="text-xl sm:text-2xl font-black text-[#010a1f] tracking-tight tabular-nums">
                                {loading ? '—' : value}
                            </dd>
                        </div>
                        <div className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${palette.gradient} flex items-center justify-center text-white shadow-md ${palette.glow} group-hover:scale-105 transition-transform duration-300`}>
                            <Icon className="text-sm sm:text-base" />
                        </div>
                    </div>
                );
            })}
        </dl>
    );
}

export function TeamRecordFilters({
    children,
    onSubmit,
    onReset,
    tour,
    title = 'Filter Records',
    subtitle = 'Narrow down results by team member, status, or date range'
}) {
    return (
        <form
            className="avg-panel avg-team-surface relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden"
            data-tour={tour}
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
            }}
        >
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                        <FaFilter className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">{title}</h2>
                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        variant="outline"
                        icon={FaTimes}
                        onClick={onReset}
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
                {children}
            </div>
        </form>
    );
}

export function TeamFilter({ label, name, value, onChange, options, type = 'search', placeholder }) {
    return (
        <label className="avg-team-filter flex flex-col gap-1.5 min-w-0">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</span>
            {options ? (
                <select name={name} value={value} onChange={onChange} className={`${fieldBaseClass} cursor-pointer`}>
                    {options.map(([id, text]) => (
                        <option key={id} value={id}>{text}</option>
                    ))}
                </select>
            ) : (
                <input
                    name={name}
                    type={type}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    maxLength={255}
                    className={fieldBaseClass}
                />
            )}
        </label>
    );
}

export function TeamPagination({ page, pages, onChange }) {
    if (pages < 2 && page < 2) return null;
    return (
        <nav
            aria-label="Results pagination"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/40 px-5 py-3.5 text-xs sm:text-sm"
        >
            <span className="font-semibold text-slate-500">
                Page {page} of {pages}
            </span>
            <div className="flex gap-2">
                <Button
                    variant="outline"
                    icon={FaChevronLeft}
                    className="avg-action rounded-xl text-xs py-1.5 border-slate-200"
                    disabled={page <= 1}
                    onClick={() => onChange(page - 1)}
                >
                    Previous
                </Button>
                <Button
                    variant="outline"
                    className="avg-action rounded-xl text-xs py-1.5 border-slate-200 inline-flex items-center gap-1.5"
                    disabled={page >= pages}
                    onClick={() => onChange(page + 1)}
                >
                    Next <FaChevronRight className="text-[10px]" />
                </Button>
            </div>
        </nav>
    );
}

export function TeamRecordDialog({ title, subtitle, children, onClose }) {
    const dialog = useRef(null);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    return (
        <dialog
            ref={dialog}
            className="avg-panel avg-dialog avg-team-dialog p-0 rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden bg-white backdrop:bg-[#010a1f]/70 backdrop:backdrop-blur-md"
            aria-label={title}
            onCancel={onClose}
        >
            <div className="h-1 w-full bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
            <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 px-5 sm:px-6 py-4 bg-gradient-to-r from-blue-50 to-indigo-50/40">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white border border-blue-100 flex items-center justify-center text-[#0437cc] shadow-sm shrink-0">
                        <FaClipboardList className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">{title}</h2>
                        {subtitle && <p className="text-[10px] text-slate-500 font-medium truncate">{subtitle}</p>}
                    </div>
                </div>
                <button
                    type="button"
                    aria-label="Close"
                    onClick={onClose}
                    className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                >
                    <FaTimes className="text-sm" />
                </button>
            </header>
            <div className="p-5 sm:p-6 max-h-[75vh] overflow-y-auto custom-scrollbar">{children}</div>
        </dialog>
    );
}