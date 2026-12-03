import { useEffect, useState } from 'react';
import axios from 'axios';

const visitPath = /^\/api\/(?:client-visits|coordinator-client-visits(?:\/team)?|sa-client-visits\/(?:employee|coordinator))\/\d+\/attachments\/\d+$/;

export default function VisitPhoto({ src, alt, ...props }) {
    const [loaded, setLoaded] = useState(null);
    const [failed, setFailed] = useState(null);
    const protectedPhoto = visitPath.test(src || '');

    useEffect(() => {
        if (!protectedPhoto) return;
        const controller = new AbortController();
        let objectUrl;
        axios.get(`${import.meta.env.VITE_API_URL}${src}`, { responseType: 'blob', signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                objectUrl = URL.createObjectURL(data);
                setLoaded({ src, objectUrl });
            }).catch(() => {
                if (!controller.signal.aborted) setFailed(src);
            });
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [protectedPhoto, src]);

    if (failed === src) return <span className="text-xs text-slate-500 p-2">Photo unavailable</span>;
    if (protectedPhoto && loaded?.src !== src) return <span role="status" className="text-xs text-slate-500 p-2">Loading photo…</span>;
    if (!src) return null;
    return <img {...props} src={protectedPhoto ? loaded.objectUrl : src} alt={alt} onError={() => setFailed(src)} />;
}
