import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueShiftReminders } from '../services/shiftReminderService.js';

const regular = { workday: '2026-12-03', startsAt: '2026-12-03T03:30:00Z', endsAt: '2026-12-03T12:30:00Z' };
const overnight = { workday: '2026-12-03', startsAt: '2026-12-03T16:30:00Z', endsAt: '2026-12-04T00:30:00Z' };
const punch = { work_date: regular.workday, punch_in: regular.startsAt, clock_out: null };
const due = (now, overrides = {}) => dueShiftReminders({
    occurrences: [regular], punches: [], holidays: new Set(), leaves: [], joinedOn: '2026-12-01',
    role: 'employee', now: new Date(now), ...overrides
});

test('check-in uses the ten minutes before the shift and suppresses ineligible workdays', () => {
    assert.deepEqual(due('2026-12-03T03:19:59Z'), []);
    const [reminder] = due('2026-12-03T03:20:00Z');
    assert.equal(reminder.type, 'shift_check_in');
    assert.equal(reminder.scheduledAt.toISOString(), '2026-12-03T03:20:00.000Z');
    assert.equal(due('2026-12-03T03:28:00Z').length, 1);
    assert.deepEqual(due('2026-12-03T03:30:00Z'), []);
    const now = '2026-12-03T03:25:00Z';
    for (const context of [
        { punches: [{ ...punch, punch_in: now }] },
        { holidays: new Set([regular.workday]) },
        { leaves: [{ from_date: regular.workday, to_date: regular.workday }] },
        { joinedOn: '2026-12-04' }
    ]) assert.deepEqual(due(now, context), []);
    const saturday = { workday: '2026-12-05', startsAt: '2026-12-05T03:30:00Z', endsAt: '2026-12-05T12:30:00Z' };
    assert.equal(due('2026-12-05T03:20:00Z', { occurrences: [saturday], role: 'employee' }).length, 1);
    assert.deepEqual(due('2026-12-05T03:20:00Z', { occurrences: [saturday], role: 'hr' }), []);
});

test('check-out becomes eligible ten minutes after the shift ends and stops when closed or expired', () => {
    for (const instant of ['2026-12-03T12:20:00Z', '2026-12-03T12:30:00Z', '2026-12-03T12:39:59Z']) {
        assert.deepEqual(due(instant, { punches: [punch] }), []);
    }
    const now = '2026-12-03T12:40:00Z';
    const [reminder] = due(now, { punches: [punch] });
    assert.equal(reminder.type, 'shift_check_out');
    assert.equal(reminder.scheduledAt.toISOString(), '2026-12-03T12:40:00.000Z');
    assert.deepEqual(due(now), []);
    assert.deepEqual(due(now, { punches: [{ ...punch, clock_out: regular.endsAt }] }), []);
    assert.deepEqual(due(now, { punches: [{ ...punch, total_hours: 'Missed Checkout' }] }), []);
    assert.deepEqual(due('2026-12-04T12:30:00Z', { punches: [punch] }), []);
});

test('overnight reminders use the original workday including after-midnight punches', () => {
    const occurrences = [overnight];
    assert.equal(due('2026-12-03T16:20:00Z', { occurrences })[0].workday, overnight.workday);
    const punches = [{ ...punch, work_date: '2026-12-04', punch_in: '2026-12-03T21:00:00Z' }];
    assert.deepEqual(due('2026-12-04T00:39:00Z', { occurrences, punches }), []);
    const [reminder] = due('2026-12-04T00:40:00Z', { occurrences, punches });
    assert.equal(reminder.workday, overnight.workday);
    assert.equal(reminder.type, 'shift_check_out');
});
