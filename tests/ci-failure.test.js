const test = require('node:test');
const assert = require('node:assert/strict');

test('Intentional failure to verify CI/CD pipeline', () => {
    assert.equal(1, 2);
});