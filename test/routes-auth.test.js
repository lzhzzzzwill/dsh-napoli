/**
 * 路由准入测试：/api/dsh-napoli/* 必须显式声明 auth，并按同源规则放行或拒绝。
 *
 * 背景：dsh-market 的商品描述曾把本插件判为「HTTP 路由未做 DSH 权限校验」。
 * 宿主在未声明 auth 时本来就按 required 处理，但那依赖默认值、代码里看不出来；
 * 这里要求每条路由自己声明，并额外挡掉跨站 Origin。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../src/index.js';

function makeCtx() {
  const routes = new Map();
  const ctx = {
    logger: { info() {}, warn() {} },
    effect(run) {
      run();
    },
    get() {
      return undefined;
    },
    on() {
      return () => {};
    },
    tools: { register: () => () => {} },
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => {};
      },
    },
  };
  return { ctx, routes };
}

const setup = async () => {
  const { ctx, routes } = makeCtx();
  await apply(ctx, { seed: 1, storeDir: null });
  return routes;
};

const policy = (routes, path, headers) => routes.get(path).auth({ headers });

test('每条数据路由都显式声明 auth，不再依赖宿主默认值', async () => {
  const routes = await setup();

  const paths = [...routes.keys()];
  assert.ok(paths.includes('/api/dsh-napoli/state'), '缺 state 路由');
  assert.ok(paths.includes('/api/dsh-napoli/act'), '缺 act 路由');
  assert.ok(paths.includes('/api/dsh-napoli/skills'), '缺 skills 路由');
  assert.ok(paths.some((path) => path.startsWith('/api/dsh-napoli/art/')), '缺素材路由');

  for (const path of paths) {
    assert.equal(typeof routes.get(path).auth, 'function', `${path} 没有声明 auth`);
  }
});

test('同源请求放行，仍然交给 DSH 做认证', async () => {
  const routes = await setup();
  for (const [origin, host] of [
    ['http://127.0.0.1:62680', '127.0.0.1:62680'],
    ['http://localhost:62680', 'localhost:62680'],
    ['https://harness.example.com', 'harness.example.com'],
  ]) {
    assert.equal(policy(routes, '/api/dsh-napoli/act', { origin, host }), 'required');
  }
});

test('没有 Origin 的请求放行给 DSH 认证，跨站与畸形 Origin 一律拒绝', async () => {
  const routes = await setup();
  const host = '127.0.0.1:62680';

  assert.equal(policy(routes, '/api/dsh-napoli/act', { host }), 'required');
  assert.equal(policy(routes, '/api/dsh-napoli/state', { host }), 'required');

  for (const origin of [
    'https://evil.example',
    'http://127.0.0.1:62681',
    'null',
    'javascript:alert(1)',
    'not a url',
  ]) {
    assert.equal(policy(routes, '/api/dsh-napoli/act', { origin, host }), 'deny', origin);
  }

  assert.equal(policy(routes, '/api/dsh-napoli/act', { origin: 'http://127.0.0.1:62680' }), 'deny', '缺 Host');
});

test('Headers 实例与普通键对象得到同样的结论', async () => {
  const routes = await setup();
  const path = '/api/dsh-napoli/art/room.png';

  const same = new Headers({ origin: 'http://127.0.0.1:62680', host: '127.0.0.1:62680' });
  const cross = new Headers({ origin: 'https://evil.example', host: '127.0.0.1:62680' });

  assert.equal(routes.get(path).auth({ headers: same }), 'required');
  assert.equal(routes.get(path).auth({ headers: cross }), 'deny');
});
