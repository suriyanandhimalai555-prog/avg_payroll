export class RequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export function sendRequestError(res, error, message) {
    if (error instanceof RequestError) return res.status(error.status).json({ message: error.message });
    console.error(message, error.code || error.name);
    return res.status(500).json({ message });
}

export function positiveId(value) {
    const parsed = Number(value);
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > 2147483647) {
        throw new RequestError(400, 'Invalid record identifier.');
    }
    return parsed;
}
