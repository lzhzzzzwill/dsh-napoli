import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { apply } from '../src/index.js';

test('办公室的天气色取当前快照的工作区，全部或未知仍用默认蓝色', async () => {
  let spec;
  globalThis.window = { __ModuleLoader__: { load: value => { spec = value; } } };
  try {
    await import('../client.js');
    const React = {
      createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
      useState: x => [typeof x === 'function' ? x() : x, () => {}],
      useEffect() {},
      useRef: current => ({ current }),
    };
    let panel;
    spec.factory(() => React).apply({ slots: {
      inject: (_target, fn) => fn(),
      register: (slot, component) => { if (slot.name === 'main') panel = component; },
    } });
    const routes = new Map();
    await apply({
      logger: { info() {}, warn() {} },
      effect: run => run(),
      on() {},
      tools: { register() {} },
      webServer: { register: route => routes.set(route.path, route) },
    }, { storeDir: null });
    const snapshot = await new Promise(resolve => {
      routes.get('/api/dsh-napoli/state').handler({ method: 'GET', url: '/api/dsh-napoli/state' }, {
        writeHead() {},
        end: body => resolve(JSON.parse(body)),
      });
    });
    function find(node, cls) {
      if (!node || typeof node !== 'object') return undefined;
      if (Array.isArray(node)) {
        for (const child of node) {
          const match = find(child, cls);
          if (match) return match;
        }
        return undefined;
      }
      if (typeof node.type === 'function') return find(node.type(node.props), cls);
      if (node.props?.className === cls) return node;
      return find(node.props?.children, cls);
    }
    function rendered(scope, initialScope) {
      return panel({ initialSnap: { ...snapshot, live: { ...snapshot.live, scope } }, initialScope });
    }
    const view = (scope, initialScope) => find(rendered(scope, initialScope), 'npl-map-viewport').props.style;
    const a = view('/projects/dsh-napoli');
    const b = view('/projects/mofh6');
    assert.match(a['--npl-water-color'], /^hsl\(/);
    assert.equal(a['--npl-water-blend'], 'luminosity');
    assert.notEqual(a['--npl-water-color'], b['--npl-water-color']);
    assert.equal(a['--npl-water-color'], view('/projects/dsh-napoli/', '/projects/dsh-napoli')['--npl-water-color']);
    assert.equal(b['--npl-water-color'], view('/projects/mofh6', '/projects/mofh6')['--npl-water-color']);
    assert.equal(view(null, 'ALL')['--npl-water-color'], undefined);
    assert.equal(view(null)['--npl-water-blend'], undefined);
    assert.equal(view('unresolved')['--npl-water-color'], undefined);
    assert.equal(find(rendered('/projects/dsh-napoli'), 'npl-floor').props.style, undefined);
  } finally {
    delete globalThis.window;
  }
});

test('办公室素材保留独立透明前景和波纹背景', async () => {
  const foreground = await readFile(new URL('../src/art/napoli-office.png', import.meta.url));
  const waves = await readFile(new URL('../src/art/napoli-water.png', import.meta.url));
  assert.equal(foreground[25], 6, 'PNG foreground encodes RGBA');
  assert.equal(foreground.readUInt32BE(16), waves.readUInt32BE(16));
  assert.equal(foreground.readUInt32BE(20), waves.readUInt32BE(20));
});
