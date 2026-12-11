import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentPath, onRoute, routePath } from '../src/runtime/route.ts';

const at = (pathname: string, hash = '') => ({ pathname, hash });

test('paths match ignoring trailing slashes and queries', () => {
  assert.equal(onRoute('/orders', at('/orders')), true);
  assert.equal(onRoute('/orders', at('/orders/')), true);
  assert.equal(onRoute('/orders?status=awaiting-dispatch', at('/orders')), true);
  assert.equal(onRoute('/orders', at('/stock')), false);
  assert.equal(onRoute('/customers/c-1042', at('/customers/c-1043')), false);
});

test('hash routes compare against the hash', () => {
  assert.equal(onRoute('#/orders', at('/', '#/orders?status=x')), true);
  assert.equal(onRoute('#/orders', at('/orders', '#/stock')), false);
  assert.equal(currentPath('#/orders', at('/', '')), '/');
});

test('a step without a route is on every page', () => {
  assert.equal(onRoute(undefined, at('/anything')), true);
});

test('routePath strips the query and the hash marker', () => {
  assert.equal(routePath('/orders?status=x'), '/orders');
  assert.equal(routePath('#/settings/checkout/'), '/settings/checkout');
  assert.equal(routePath('/'), '/');
});
