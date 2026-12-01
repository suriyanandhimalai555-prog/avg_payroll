import { useEffect } from 'react';
import { TileLayer, useMap } from 'react-leaflet';

export default function TrackingStreetMap() {
    const map = useMap();

    useEffect(() => {
        let frame;
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => map.invalidateSize({ animate: false, debounceMoveend: true }));
        });
        observer.observe(map.getContainer());
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
        };
    }, [map]);

    return (
        <TileLayer
            crossOrigin="anonymous"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
    );
}
