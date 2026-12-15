import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PocketConquestSession as Session} from '../model.mjs';
import {mount} from '../index.mjs';

test('the final placement is a valid checkpoint before advancing', () => {
  const game = new Session('before');
  game.placeReinforcement(0, game.reinforcements);
  const saved = game.encodeSave();
  // Digest of the same native checkpoint written by the previous public bundle.
  assert.equal(createHash('sha256').update(saved).digest('hex'), '97870acb431fc51feeee351426f3965ad01307867444caae605c65ea4606c16c');
  const restored = Session.fromSave(saved);
  assert.deepEqual(restored.state, game.state);
  assert.equal(restored.phase, 'reinforce');
  assert.equal(restored.reinforcements, 0);
  assert.throws(() => restored.placeReinforcement(0, 1));
  restored.finishReinforcement();
  game.finishReinforcement();
  assert.equal(restored.phase, 'attack');
  assert.deepEqual(restored.state, game.state);
  for (const [phase, count] of [['reinforce', -1], ['reinforce', 0.5], ['reinforce', 1000], ['attack', 1], ['fortify', 1]]) {
    const invalid = JSON.parse(saved);
    invalid.payload.phase = phase;
    invalid.payload.reinforcements = count;
    assert.throws(() => Session.fromSave(JSON.stringify(invalid)));
  }
});

test('the board fits below the Desktop caption and phone controls can wrap', async () => {
  const css = await readFile(new URL('../index.css', import.meta.url), 'utf8');
  const roots = [...css.matchAll(/^\.pocket-conquest-app\s*\{([^}]+)\}/gm)];
  assert.ok(roots.length);
  for (const [, rules] of roots) assert.doesNotMatch(rules, /(?:^|;)\s*height\s*:\s*100%/);
  assert.match(css, /\.conquest-controls\s*\{[^}]*flex-wrap:\s*wrap/);
});

class Element {
  children = [];
  constructor(tag, className = '', textContent = '') {
    Object.assign(this, {tag, className, textContent});
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(key, value) { this[key] = value; }
  addEventListener(event, handler) { this['on' + event] = handler; }
  find(name) {
    if (this.className?.split(' ').includes(name)) return this;
    for (const node of this.children) {
      const child = node.find(name);
      if (child) return child;
    }
  }
}

async function open(t, game) {
  const previous = globalThis.document;
  globalThis.document = {createElement: tag => new Element(tag)};
  t.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const owner = 'player', path = 'Games/Previous.pocket-conquest.json', sha256 = 'a'.repeat(64);
  const session = {}, writes = [], confirmations = [];
  let writer, discard = false, name;
  const contents = game.encodeSave();
  const context = {
    owner, valid: () => true,
    registerFileWriter(fn) { writer = fn; return () => { writer = undefined; }; },
    files: {
      read: async () => ({data: contents, sha256}),
      write: async (target, blob, expected) => {
        writes.push([target, expected]);
        if (target === path && expected !== sha256) throw Error('File already exists.');
        return {sha256:'b'.repeat(64)};
      },
    },
  };
  const host = {
    session: () => session,
    w:{launchContext:{owner, path, storage:'account', sha256}},
    storage:{workspaceOwner: () => owner, workspaceFileContext: async () => context, pickWorkspaceFile: async () => '/Games'},
    ui:{
      make: (...args) => new Element(...args),
      confirm: async message => { confirmations.push(message); return discard; },
      prompt: async () => name,
    },
    desktop:{updateAccountFileBinding(w, resource) {
      assert.equal(resource.owner, owner);
      if (resource.path === null) {
        assert.equal(resource.sha256, null);
        delete w.launchContext;
      } else w.launchContext = {...resource, storage:'account'};
    }},
  };
  const view = mount(host);
  t.after(() => view.dispose());
  await view.ready;
  const find = key => view.element.find(key);
  const [, actions, status] = find('learning-game-files').children;
  return {view, find, path, status, writes, confirmations, allow: () => { discard = true; },
    bound: () => host.w.launchContext?.path, transfer: () => writer(),
    async save(value) {
      name = value;
      actions.children[1].onclick();
      await new Promise(resolve => setImmediate(resolve));
    }};
}

test('cancel keeps the old board, restart cannot write over it via Save or transfer', async t => {
  const f = await open(t, new Session('existing', 2, 1));
  const restart = f.find('conquest-btn-outline');
  const advance = f.find('conquest-btn-primary');
  assert.equal(advance.disabled, true);
  while (f.view.session.reinforcements) f.find('conquest-cell').onclick();
  assert.equal(advance.disabled, false);
  const checkpoint = f.view.session.encodeSave();
  assert.equal(await restart.onclick(), false);
  assert.equal(f.bound(), f.path);
  assert.equal(f.view.session.encodeSave(), checkpoint);
  assert.deepEqual(f.confirmations, ['Discard unsaved game progress?']);
  f.allow();
  assert.equal(await restart.onclick(), true);
  assert.equal(f.view.session.players.length, 2);
  assert.equal(f.view.session.players[1].difficulty, 1);
  assert.equal(f.status.textContent, '');
  assert.equal(f.bound(), undefined);
  const resume = await f.transfer();
  resume();
  f.find('conquest-cell').onclick();
  await assert.rejects(f.transfer(), /Save your game/);
  assert.deepEqual(f.writes, []);
  await f.save('Previous');
  assert.equal(f.bound(), undefined);
  assert.match(f.status.textContent, /already exists/);
  await f.save('Another');
  const fresh = 'Games/Another.pocket-conquest.json';
  assert.equal(f.bound(), fresh);
  f.find('conquest-cell').onclick();
  const resumeNew = await f.transfer();
  resumeNew();
  assert.deepEqual(f.writes, [[f.path, null], [fresh, null], [fresh, 'b'.repeat(64)]]);
});

for (const won of [true, false]) {
  test('the final summary distinguishes ' + (won ? 'victory' : 'loss'), async t => {
    const snapshot = JSON.parse(new Session('final-board', 2).encodeSave());
    Object.assign(snapshot.payload, {phase:'over', turn:14, winner:won ? 0 : 1,
      result:won ? 'human-win' : 'human-eliminated', reinforcements:0});
    for (const sector of snapshot.payload.territories) sector.owner = snapshot.payload.winner;
    const f = await open(t, Session.fromSave(JSON.stringify(snapshot)));
    assert.equal(f.find('intel-title').textContent, won ? 'Victory!' : 'Campaign over');
    assert.match(f.find('intel-text').textContent, won ? /24 sectors after 14 turns/ : /lost your last sector on turn 14/);
    assert.equal(f.find('conquest-btn-primary').disabled, true);
  });
}
