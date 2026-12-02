import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coordinates, distanceMeters, officeConfiguration, validateOfficeLocation } from '../services/officeCheckInService.js';

const office = { latitude: 0, longitude: 0, allowed_radius_m: 200, is_enabled: true };
const position = meters => ({ latitude: meters * 180 / (6371000 * Math.PI), longitude: 0, accuracy: 8 });

test('each saved radius includes its boundary and is independent of reported GPS accuracy', () => {
    for (const radius of [100, 150.5, 200, 300, 5000]) {
        const settings = { ...office, allowed_radius_m: radius };
        for (const meters of [0, radius * 0.8, radius]) {
            assert.ok(Math.abs(distanceMeters(settings, position(meters)) - meters) < 1e-6);
            assert.deepEqual(validateOfficeLocation(settings, { ...position(meters), accuracy: 150 }), { allowedRadiusM: radius });
        }
        assert.throws(() => validateOfficeLocation(settings, position(radius + 1)),
            error => error.payload.code === 'OFFICE_OUTSIDE_RADIUS'
                && error.payload.allowedRadiusM === radius
                && error.payload.distanceM === Math.round(radius + 1)
                && error.payload.message.includes(`within ${radius} metres`));
    }
});

test('coordinates retain precision and configuration accepts only positive radii through 5,000 metres', () => {
    for (const invalid of [null, '', '  ', true, '0x10', [], Infinity, 91]) assert.equal(coordinates(invalid, 0), null);
    assert.equal(coordinates(0, 181), null);
    assert.deepEqual(coordinates('-90', '180'), { latitude: -90, longitude: 180 });
    assert.equal(coordinates('13.123456789', '80.234567891').latitude, 13.123456789);
    assert.throws(() => officeConfiguration({ ...office, latitude: ' ' }), { status: 400 });
    for (const invalid of [undefined, null, '', ' ', 0, -5, 5000.01, true, [], Infinity, '0x10', 'abc']) {
        assert.throws(() => officeConfiguration({ ...office, allowed_radius_m: invalid }), { status: 400 });
    }
    assert.equal(officeConfiguration({ ...office, allowed_radius_m: '100.75' }).allowed_radius_m, 100.75);
    assert.equal(officeConfiguration({ ...office, allowed_radius_m: 5000 }).allowed_radius_m, 5000);
});

test('enabled offices require GPS and acceptable accuracy and reject invalid stored configuration', () => {
    const smallOffice = { ...office, allowed_radius_m: 100 };
    assert.throws(() => validateOfficeLocation(smallOffice, {}), error => error.payload.code === 'OFFICE_LOCATION_REQUIRED');
    assert.throws(() => validateOfficeLocation(smallOffice, { ...position(1), accuracy: 151 }),
        error => error.payload.code === 'OFFICE_LOW_ACCURACY'
            && error.payload.allowedRadiusM === 100 && error.payload.maximumAccuracyM === 150);
    for (const invalidOffice of [{ ...office, latitude: null }, { ...office, allowed_radius_m: null }]) {
        assert.throws(() => validateOfficeLocation(invalidOffice, position(1)),
            error => error.payload.code === 'OFFICE_CONFIGURATION');
    }
    assert.equal(validateOfficeLocation({ ...office, is_enabled: false }, {}), null);
    assert.equal(validateOfficeLocation(undefined, {}), null);
});
