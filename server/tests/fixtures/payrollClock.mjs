import { appendFileSync, readFileSync } from 'node:fs';

const clockFile = process.env.AVG_TEST_PAYROLL_CLOCK_FILE;
const mailFile = process.env.AVG_TEST_PAYROLL_MAIL_FILE;
if (!clockFile || !mailFile || process.env.DB_NAME !== 'avg_payroll_test') {
    throw new Error('The payroll clock and email mock require an isolated payroll test database.');
}

const RealDate = Date;
globalThis.Date = class FixtureDate extends RealDate {
    constructor(...args) {
        super(...(args.length ? args : [readFileSync(clockFile, 'utf8').trim() + 'T06:30:00Z']));
    }
};

const realFetch = globalThis.fetch;
globalThis.fetch = (input, options) => {
    const url = new URL(input);
    if (url.hostname === 'login.microsoftonline.com') {
        return Promise.resolve(Response.json({ access_token: 'isolated-test-mail-token', expires_in: 3600 }));
    }
    if (url.hostname === 'graph.microsoft.com') {
        appendFileSync(mailFile, options.body + '\n');
        return Promise.resolve(new Response(null, { status: 202 }));
    }
    return realFetch(input, options);
};
