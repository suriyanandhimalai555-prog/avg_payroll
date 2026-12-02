import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, useMap } from 'react-leaflet';
import { FaCrosshairs, FaMapMarkerAlt, FaSave } from 'react-icons/fa';
import 'leaflet/dist/leaflet.css';
import Button from '../../common/Button';
import Input from '../../common/Input';
import Select from '../../common/Select';
import TrackingStreetMap from '../../maps/TrackingStreetMap';
import OfficeUserAssignments from './OfficeUserAssignments';
import { officeUserKey } from './officeUserKey';

const api = `${import.meta.env.VITE_API_URL}/api/sa-office-location-settings`;
const defaultOfficeRadiusMeters = 200;
const maximumOfficeRadiusMeters = 5000;
const maxAccuracyMeters = 150;
const emptyFields = { latitude: '', longitude: '', allowed_radius_m: String(defaultOfficeRadiusMeters) };
const radiusError = 'Enter an allowed radius greater than 0 and no more than 5,000 metres.';
const numeric = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value));
const validPoint = ({ latitude, longitude }) => numeric(latitude) && numeric(longitude)
    && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180;

function OfficeMapViewport({ latitude, longitude, radius }) {
    const map = useMap();
    useEffect(() => {
        if (radius === null) return;
        const fit = setTimeout(() => {
            map.fitBounds(L.latLng(latitude, longitude).toBounds(radius * 2), { padding: [24, 24], maxZoom: 18, animate: false });
        }, 120);
        return () => clearTimeout(fit);
    }, [map, latitude, longitude, radius]);
    return null;
}

function OfficeMap({ latitude, longitude, radius }) {
    const center = [latitude, longitude];
    return (
        <div className="space-y-2">
            <div className="relative isolate overflow-hidden rounded-xl border border-slate-200">
                <MapContainer center={center} zoom={16} className="h-[260px] w-full md:h-[320px] lg:h-[380px]">
                    <TrackingStreetMap />
                    <OfficeMapViewport latitude={latitude} longitude={longitude} radius={radius} />
                    {radius !== null && <Circle center={center} radius={radius} pathOptions={{ color: '#0437cc', fillColor: '#1f56d6', fillOpacity: 0.20 }} />}
                    <CircleMarker center={center} radius={7} pathOptions={{ color: '#fff', fillColor: '#0437cc', fillOpacity: 1 }} />
                </MapContainer>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span>{latitude}, {longitude}{radius === null ? '' : ` · ${radius} m`}</span>
                <a className="font-semibold text-[#0437cc] underline" target="_blank" rel="noopener noreferrer"
                    href={`https://www.google.com/maps?q=${encodeURIComponent(center.join(','))}`}>Open in Google Maps</a>
            </div>
        </div>
    );
}

function Status({ office }) {
    const label = office?.is_enabled ? 'Enabled' : office?.latitude != null ? 'Disabled' : 'Not Configured';
    const style = office?.is_enabled ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600';
    return <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${style}`}>{label}</span>;
}

export default function OfficeLocationSettings() {
    const scopeHeading = useRef(null);
    const [directory, setDirectory] = useState(null);
    const [companyId, setCompanyId] = useState('');
    const [branchId, setBranchId] = useState('');
    const [selected, setSelected] = useState(null);
    const [selectedKeys, setSelectedKeys] = useState(() => new Set());
    const [form, setForm] = useState(emptyFields);
    const [message, setMessage] = useState(null);
    const [gpsAccuracy, setGpsAccuracy] = useState(null);
    const [locating, setLocating] = useState(false);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const options = { signal: controller.signal };
        Promise.all([
            axios.get(`${import.meta.env.VITE_API_URL}/api/sa-company-profile`, options),
            axios.get(api, options)
        ]).then(([companies, branches]) => {
            if (!controller.signal.aborted) setDirectory({ companies: companies.data, branches: branches.data });
        }).catch(error => {
            if (!controller.signal.aborted) setDirectory({ error: error.response?.data?.message || 'Unable to load companies and branches. Reload to try again.' });
        });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (!branchId) return;
        const controller = new AbortController();
        axios.get(`${api}/${branchId}`, { params: { companyId }, signal: controller.signal }).then(({ data }) => {
            if (controller.signal.aborted) return;
            setSelected({ branchId, office: data });
            setSelectedKeys(new Set(data.assigned_users.map(officeUserKey)));
            setForm({
                latitude: data.latitude == null ? '' : String(data.latitude),
                longitude: data.longitude == null ? '' : String(data.longitude),
                allowed_radius_m: String(data.allowed_radius_m ?? defaultOfficeRadiusMeters)
            });
        }).catch(error => {
            if (!controller.signal.aborted) setSelected({ branchId, error: error.response?.data?.message || 'Unable to load this branch.' });
        });
        return () => controller.abort();
    }, [companyId, branchId]);

    const choose = (company, branch = '') => {
        if (company === companyId && branch === branchId) return;
        setCompanyId(company);
        setBranchId(branch);
        setSelected(null);
        setSelectedKeys(new Set());
        setForm(emptyFields);
        setGpsAccuracy(null);
        setPreview(false);
        setMessage(null);
    };
    const current = selected?.branchId === branchId ? selected : null;
    const office = current?.office;
    const ready = Boolean(office) && !saving && !locating;
    const branches = (directory?.branches || []).filter(branch => !companyId || String(branch.company_id) === companyId);
    const hasPoint = validPoint(form);
    const radius = Number(form.allowed_radius_m);
    const hasRadius = numeric(form.allowed_radius_m) && radius > 0 && radius <= maximumOfficeRadiusMeters;
    const weakGps = gpsAccuracy > maxAccuracyMeters;

    const changeField = ({ target: { name, value } }) => {
        setForm(prev => ({ ...prev, [name]: value }));
        setMessage(null);
        if (name !== 'allowed_radius_m') setGpsAccuracy(null);
    };
    const errorMessage = (text, location = false) => setMessage({ error: true, text, location });

    const locate = () => {
        setMessage(null);
        setGpsAccuracy(null);
        if (!navigator.geolocation) return errorMessage('This browser does not support location access.', true);
        setLocating(true);
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            setLocating(false);
            if (!validPoint(coords)) return errorMessage('GPS returned invalid coordinates. Try again.', true);
            setForm(value => ({ ...value, latitude: String(coords.latitude), longitude: String(coords.longitude) }));
            setGpsAccuracy(Number.isFinite(coords.accuracy) ? coords.accuracy : null);
        }, error => {
            setLocating(false);
            errorMessage(error.code === 1 ? 'Location permission was denied. Allow location access in your browser and try again.'
                : error.code === 3 ? 'Location capture timed out. Try again near a window or outdoors.'
                    : 'Current location is unavailable. Turn on GPS and try again.', true);
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    };

    const save = async (disable = false) => {
        if (!ready) return;
        if (disable && !window.confirm('Turn off office check-in restriction for this branch? Its saved location and user assignments will be kept.')) return;
        if (!disable && !hasRadius) return;
        if (!disable && !hasPoint) return errorMessage('Enter a valid latitude and longitude.');
        setSaving(true);
        setMessage(null);
        try {
            const url = `${api}/${branchId}`;
            const assignments = office.eligible_users.filter(user => selectedKeys.has(officeUserKey(user)))
                .map(({ user_role, user_id }) => ({ user_role, user_id }));
            const { data } = disable
                ? await axios.patch(`${url}/disable`, { companyId })
                : await axios.put(url, { companyId, ...form, assignments });
            if (!disable) setSelectedKeys(new Set(data.assigned_users.map(officeUserKey)));
            setSelected({ branchId, office: { ...office, ...data } });
            setDirectory(prev => ({
                ...prev, branches: prev.branches.map(branch => branch.branch_id === data.branch_id ? { ...branch, latitude: data.latitude, longitude: data.longitude, allowed_radius_m: data.allowed_radius_m, is_enabled: data.is_enabled, updated_at: data.updated_at } : branch)
            }));
            setMessage({ text: disable ? 'Office check-in restriction turned off for this branch.' : 'Office location and user assignments saved.' });
        } catch (error) {
            errorMessage(error.response?.data?.message || 'Unable to save the office location. Try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <section aria-labelledby="office-check-in-title" className="avg-panel space-y-5 border bg-white p-4 sm:p-6">
            <h2 id="office-check-in-title" className="flex items-center gap-2 font-bold"><FaMapMarkerAlt className="text-[#0437cc]" /> Office Location for Check-in</h2>
            {!directory && <p role="status" className="text-slate-600">Loading companies and branches…</p>}
            {directory?.error && <p role="alert" className="text-red-700">{directory.error}</p>}
            {directory?.companies && (
                <>
                    <div data-tour="office-target" className="space-y-3">
                        <h3 ref={scopeHeading} className="scroll-mt-16 font-semibold">Organizational Target Scope</h3>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Select label="Target Company" name="officeCompany" required value={companyId} onChange={e => choose(e.target.value)}
                                disabled={saving || locating} options={directory.companies.map(c => ({ value: String(c.id), label: c.company_name }))} />
                            <Select label="Target Branch" name="officeBranch" required value={branchId} onChange={e => choose(companyId, e.target.value)}
                                disabled={!companyId || saving || locating} options={companyId ? branches.map(b => ({ value: String(b.branch_id), label: b.branch_name })) : []}
                                placeholder={companyId && !branches.length ? 'No branches for this company' : 'Select a branch'} />
                        </div>
                    </div>
                    {branchId && !current && <p role="status" className="text-slate-600">Loading branch office settings…</p>}
                    {current?.error && <p role="alert" className="text-red-700">{current.error}</p>}
                    <div className="space-y-3">
                        <div data-tour="office-coordinates" className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold">Office Location Configuration</h3>
                            {office && <Status office={office} />}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input label="Latitude" name="latitude" type="number" step="any" required disabled={!ready} value={form.latitude} onChange={changeField} />
                            <Input label="Longitude" name="longitude" type="number" step="any" required disabled={!ready} value={form.longitude} onChange={changeField} />
                            <Input label="Allowed Radius (m)" name="allowed_radius_m" type="number" step="any" required disabled={!ready}
                                value={form.allowed_radius_m} onChange={changeField} error={office && !hasRadius ? radiusError : undefined} />
                        </div>
                        <p className="text-sm text-slate-600">Selected users can check in only within the configured office radius. Phone GPS accuracy may vary indoors.</p>
                        {hasRadius && radius < maxAccuracyMeters && <p className="text-sm text-amber-700">
                            GPS uncertainty can affect check-in with an office radius below 150 metres.
                        </p>}
                        {gpsAccuracy !== null && <p role="status" className={weakGps ? 'text-amber-700' : 'text-slate-600'}>
                            {weakGps ? 'GPS accuracy is low at about ' : 'GPS accuracy is about '}{Math.round(gpsAccuracy)} m. Review the pin before saving.
                        </p>}
                        {message?.location && <p role="alert" className="text-red-700">{message.text}</p>}
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" icon={FaCrosshairs} className="avg-action" disabled={!ready} onClick={locate}>{locating ? 'Getting location…' : 'Use my current location'}</Button>
                            <Button variant="outline" className="avg-action" disabled={!ready || (!preview && (!hasPoint || !hasRadius))} onClick={() => setPreview(value => !value)}>{preview ? 'Hide map' : 'Check on map'}</Button>
                        </div>
                        {preview && hasPoint && <OfficeMap latitude={Number(form.latitude)} longitude={Number(form.longitude)} radius={hasRadius ? radius : null} />}
                        {office && <OfficeUserAssignments key={branchId} users={office.eligible_users} selectedKeys={selectedKeys}
                            setSelectedKeys={setSelectedKeys} enabled={office.is_enabled} disabled={!ready} />}
                        <div className="flex flex-wrap gap-2">
                            <Button icon={FaSave} className="avg-action" disabled={!ready || !hasRadius} onClick={() => void save()}>{saving ? 'Saving…' : 'Save location and user assignments'}</Button>
                            <Button variant="outline" className="avg-action text-red-700" disabled={!ready || !office?.is_enabled} onClick={() => void save(true)}>Turn off</Button>
                        </div>
                        {message && !message.location && <p role={message.error ? 'alert' : 'status'}
                            className={message.error ? 'text-red-700' : 'text-green-700'}>{message.text}</p>}
                    </div>
                    <h3 className="font-semibold">Branch Locations Overview</h3>
                    {branches.length ? (
                        <div className="avg-table-wrap max-h-80" tabIndex={0} aria-label="Branch office location settings">
                            <table className="min-w-[680px] text-left">
                                <thead><tr>{['Company', 'Branch', 'Latitude', 'Longitude', 'Radius', 'Status', 'Last updated', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead>
                                <tbody>{branches.map(branch => (
                                    <tr key={branch.branch_id}>
                                        <td>{branch.company_name}</td><td>{branch.branch_name}</td>
                                        <td>{branch.latitude ?? '—'}</td><td>{branch.longitude ?? '—'}</td>
                                        <td>{branch.allowed_radius_m == null ? '—' : `${branch.allowed_radius_m} m`}</td>
                                        <td><Status office={branch} /></td>
                                        <td>{branch.updated_at ? new Date(branch.updated_at).toLocaleDateString() : '—'}</td>
                                        <td><Button size="sm" variant="outline" className="avg-action" disabled={locating || saving}
                                            onClick={() => {
                                                choose(String(branch.company_id), String(branch.branch_id));
                                                scopeHeading.current?.scrollIntoView({ block: 'start' });
                                            }}>Edit configuration</Button></td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    ) : <p className="text-slate-600">No branches are available.</p>}
                </>
            )}
        </section>
    );
}
