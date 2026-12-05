import { useEffect, useId, useRef, useState } from 'react';
import { FaDownload, FaPrint, FaTimes } from 'react-icons/fa';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url';
import rendererUrl from 'pdfjs-dist/legacy/build/pdf.renderer.min.mjs?worker&url';
import Button from './Button';
import { fetchPayrollPdf, savePayrollPdf } from './payrollPdf';

function PdfPage({ pdf, number }) {
    const canvas = useRef(null);
    const [content, setContent] = useState(null);

    useEffect(() => {
        let cancelled = false;
        let render;
        const element = canvas.current;
        async function paint() {
            const page = await pdf.getPage(number);
            if (cancelled) return;
            const viewport = page.getViewport({ scale: 2 });
            element.width = Math.ceil(viewport.width);
            element.height = Math.ceil(viewport.height);
            render = page.render({ canvas: element, viewport, background: '#ffffff' });
            const [, text] = await Promise.all([render.promise, page.getTextContent()]);
            if (!cancelled) setContent(text.items.map(item => item.str).join(' '));
        }
        paint().catch(() => {
            if (!cancelled) setContent(false);
        });
        return () => {
            cancelled = true;
            render?.cancel();
        };
    }, [pdf, number]);

    return <section aria-label={'Payslip page ' + number} className="mx-auto w-full overflow-hidden bg-white shadow-sm">
        <canvas ref={canvas} aria-hidden="true" className={content !== false ? 'block h-auto w-full bg-white' : 'hidden'} />
        {content === false && <p role="alert" className="p-4 text-sm text-[#010a1f]">This page could not be displayed. Use Download or Print PDF to open the document.</p>}
        {content === null && <span role="status" className="sr-only">Rendering page {number}…</span>}
        {content && <div className="sr-only" data-payslip-text>{content}</div>}
    </section>;
}

export default function PayslipPreview({ record, path, getAuthConfig, onClose }) {
    const dialog = useRef(null);
    const title = useId();
    const [result, setResult] = useState(null);
    const [retry, setRetry] = useState(0);
    const [zoom, setZoom] = useState(false);
    const loaded = result?.retry === retry ? result : null;

    useEffect(() => {
        const element = dialog.current;
        const previous = document.activeElement;
        element.showModal();
        return () => {
            element.close();
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        const request = new AbortController();
        let task;
        async function load() {
            const blob = await fetchPayrollPdf(path, { ...getAuthConfig(), signal: request.signal });
            if (request.signal.aborted) return;
            setResult({ retry, blob });
            const [library, bytes] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), blob.arrayBuffer()]);
            if (request.signal.aborted) return;
            library.GlobalWorkerOptions.workerSrc = workerUrl;
            library.GlobalWorkerOptions.rendererSrc = rendererUrl;
            task = library.getDocument({ data: new Uint8Array(bytes), useWasm: false });
            const pdf = await task.promise;
            if (!request.signal.aborted) setResult({ retry, blob, pdf });
        }
        load().catch(() => {
            if (!request.signal.aborted) setResult(current => ({
                retry, blob: current?.retry === retry ? current.blob : null, error: 'Unable to display the payslip.'
            }));
        });
        return () => {
            request.abort();
            if (task) void task.destroy().catch(() => { });
        };
    }, [path, getAuthConfig, retry]);

    function openPrintView() {
        const url = URL.createObjectURL(loaded.blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    }

    return <dialog ref={dialog} aria-labelledby={title} onCancel={event => { event.preventDefault(); onClose(); }}
        className="avg-panel avg-dialog fixed inset-0 m-auto h-[94dvh] w-[calc(100%-16px)] max-w-[860px] overflow-hidden p-0 text-[var(--avg-text)] backdrop:bg-[var(--avg-overlay)]">
        <div className="flex h-full min-h-0 flex-col">
            <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-100 px-3 py-2.5 sm:px-4">
                <div className="min-w-0">
                    <h2 id={title} className="text-sm font-bold text-[#010a1f] sm:text-base">Payslip Preview</h2>
                    <p className="text-xs text-slate-500">{record.monthLabel}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="ghost" disabled={!loaded?.pdf} onClick={() => setZoom(value => !value)}>{zoom ? 'Fit page' : 'Zoom in'}</Button>
                    <Button size="sm" variant="outline" icon={FaPrint} disabled={!loaded?.blob} onClick={openPrintView}>Print PDF</Button>
                    <Button size="sm" icon={FaDownload} disabled={!loaded?.blob} onClick={() => savePayrollPdf(loaded.blob, record)}>Download</Button>
                    <button type="button" aria-label="Close" className="avg-action rounded-lg p-2 text-slate-600" onClick={onClose}><FaTimes /></button>
                </div>
            </header>
            <div role="region" aria-label="Payslip document" tabIndex={0} className="min-h-0 flex-1 overflow-auto bg-[var(--avg-bg)] p-2 sm:p-4">
                {loaded?.pdf ? <div className={'mx-auto space-y-3 ' + (zoom ? 'w-[850px]' : 'w-full max-w-[650px]')}>
                    {Array.from({ length: loaded.pdf.numPages }, (_, index) =>
                        <PdfPage key={index + 1} pdf={loaded.pdf} number={index + 1} />)}
                </div> : loaded?.error ? <div role="alert" className="space-y-2 p-4 text-sm">
                    <p>{loaded.error} {loaded.blob ? 'The original PDF is available to download or print.' : ''}</p>
                    <Button variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>Retry preview</Button>
                </div> : <p role="status" className="p-4 text-sm text-slate-600">Loading official payslip…</p>}
            </div>
        </div>
    </dialog>;
}
