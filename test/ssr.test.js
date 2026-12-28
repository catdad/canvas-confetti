import vm from 'vm';
import path from 'path';
import fs from 'fs';
import { promisify } from 'util';

import test from 'ava';
import root from 'rootrequire';

import pkg from '../package.json';

test('can be evaluated in a node vm', async t => {
  const file = await promisify(fs.readFile)(path.resolve(root, pkg.main), 'utf8');
  t.is(typeof file, 'string');

  const context = vm.createContext({ module: {} });
  vm.runInContext(file, context);

  t.is(typeof context.module.exports, 'function');
  t.is(typeof context.module.exports.create, 'function');
  t.is(typeof context.module.exports.reset, 'function');
});

test('elapsed time keeps motion and lifetime independent of dropped frames', t => {
  const file = fs.readFileSync(path.resolve(root, pkg.main), 'utf8');

  function simulate(times, options) {
    let next;
    const points = [];
    const context = vm.createContext({
      module: {},
      requestAnimationFrame(cb) { next = cb; return 1; },
      cancelAnimationFrame() {}
    });
    vm.runInContext(file, context);
    const ctx = {
      clearRect() {}, beginPath() {}, lineTo() {}, closePath() {}, fill() {},
      moveTo(x, y) { points.push([x, y, this.fillStyle]); }
    };
    const fire = context.module.exports.create({
      width: 100, height: 100, getContext() { return ctx; }
    });
    fire(Object.assign({
      particleCount: 1, shapes: ['square'], flat: true,
      colors: ['#ffffff'], ticks: 61, drift: 1, gravity: 1, startVelocity: 0
    }, options));
    for (const time of times) {
      const callback = next;
      next = null;
      callback(time);
    }
    return { last: points.pop(), running: !!next };
  }

  const normal = Array.from({ length: 61 }, (_, i) => i * 1000 / 60);
  const slow = normal.filter((_, i) => i % 2 === 0);
  const timed = { useElapsedTime: true };
  const reference = simulate(normal, {});
  t.false(reference.running);
  t.true(simulate(slow, {}).running);
  t.deepEqual(simulate(normal, timed), reference);
  t.deepEqual(simulate(slow, timed), reference);
  t.deepEqual(simulate([0, 37, 140, 953, 1000], timed), reference);
  t.false(simulate([0, 60000], timed).running);
});
