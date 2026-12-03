import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { FaHandshake, FaMapMarkerAlt, FaRegImage, FaTimes } from 'react-icons/fa';
import VisitPhoto from './VisitPhoto';
import { dateText, getClassificationBadge, exportRow } from './visitLogPresentation';

export default function VisitDetails({ record, zone, close, photoPath }) {
    const dialog = useRef(null);

    useEffect(() => {
        const previous = document.activeElement;
        dialog.current?.focus();
        return () => previous?.focus();
    }, []);

    const wrapFocus = (event) => {
        if (event.key === 'Escape') { event.stopPropagation(); close(); return; }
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
                                            src={photoPath(index + 1)}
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
