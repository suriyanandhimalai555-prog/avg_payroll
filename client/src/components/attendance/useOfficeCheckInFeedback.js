import { useState } from 'react';

export default function useOfficeCheckInFeedback() {
    const [status, setStatus] = useState(null);

    return {
        status,
        clear: () => setStatus(null),
        complete: verification => setStatus(verification ? { text: 'Within the permitted office check-in area.', ...verification } : null),
        showError: error => {
            const data = error.response?.data;
            if (data?.code?.startsWith('OFFICE_')) {
                setStatus({ ...data, error: true, text: data.message });
                return true;
            }
            setStatus(null);
            return false;
        }
    };
}
