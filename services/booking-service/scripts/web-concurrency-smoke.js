import assert from 'node:assert/strict';
const base = process.env.BASE_URL ?? 'http://gateway:8080';
if (process.env.ALLOW_WEB_SMOKE !== '1' || !process.env.WEB_DEMO_PASSWORD) throw new Error('Isolated test opt-in required');
const login = async (email) => {
  const response = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: process.env.WEB_DEMO_PASSWORD }) });
  assert.equal(response.status, 201); return (await response.json()).accessToken;
};
const tokens = await Promise.all(['customer@sportground.test', 'customer2@sportground.test'].map(login));
const date = new Date(Date.now() + (600 + Math.floor(Math.random() * 300)) * 86400000).toISOString().slice(0, 10);
const input = { fieldId: 'a0000000-0000-4000-8000-000000000007', startAt: `${date}T10:00:00+07:00`, endAt: `${date}T11:00:00+07:00` };
const results = await Promise.all(tokens.map(async (token) => {
  const response = await fetch(`${base}/api/v1/bookings/holds`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  return { status: response.status, body: await response.json(), token };
}));
assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
const winner = results.find((r) => r.status === 201);
const released = await fetch(`${base}/api/v1/bookings/holds/${winner.body.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${winner.token}` } });
assert.equal(released.status, 204);
console.log(JSON.stringify({ result: 'passed', scenario: 'two concurrent customers, one winner, one HTTP 409, winner released' }));
