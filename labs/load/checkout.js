// k6 load test for GET /checkout. Two rates are tracked on purpose:
// http_req_failed counts every attempt, while checkout_failed counts what the shopper finally sees.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:3200';
const RETRIES = Number(__ENV.RETRIES || 0);

const checkoutFailed = new Rate('checkout_failed');

export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || '20s',
  thresholds: {
    http_req_duration: ['p(95)<250'],
    checkout_failed: ['rate<0.01'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  let res;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    res = http.get(`${BASE}/checkout`);
    if (res.status < 500) break;
    sleep(0.05 * (attempt + 1)); // small linear back-off between attempts
  }
  const ok = check(res, { 'status is 200': (r) => r.status === 200 });
  checkoutFailed.add(!ok);
  sleep(0.1);
}
