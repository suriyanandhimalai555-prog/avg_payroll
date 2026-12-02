export default function OfficeCheckInFeedback({ status }) {
    if (!status) return null;
    const style = status.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-100 bg-blue-50 text-[#0437cc]';
    return (
        <div role={status.error ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${style}`}>
            <p>{status.text}</p>
            {status.allowedRadiusM != null && <p className="mt-1 text-xs">
                Allowed radius {status.allowedRadiusM} m
                {status.distanceM != null && ` · Approximate distance ${status.distanceM} m`}
                {status.maximumAccuracyM != null && ` · GPS accuracy must be within ${status.maximumAccuracyM} m`}
            </p>}
        </div>
    );
}
