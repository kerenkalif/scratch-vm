const {test} = require('node:test');
const assert = require('node:assert');
const {newId, ensureKeys, isKey, dedupe, STAGE_KEY} = require('../../src/util/ids');

const H = n => n.toString(16).padStart(16, '0');
const S = n => `s_${H(n)}`;
const C = n => `c_${H(n)}`;
const target = (isStage, key, costumeKeys) => ({
    isStage,
    sprite: {key, costumes: costumeKeys.map(k => ({key: k}))}
});

test('newId is s_/c_ plus 16 hex and never name-shaped', () => {
    assert.match(newId('sprite'), /^s_[0-9a-f]{16}$/);
    assert.match(newId('costume'), /^c_[0-9a-f]{16}$/);
    assert.notStrictEqual(newId('sprite'), newId('sprite'));
});

test('isKey: the one key shape (finding 1)', () => {
    assert.ok(isKey(S(1), 'sprite'));
    assert.ok(isKey(`${S(1)}~2`, 'sprite'));
    assert.ok(isKey(`${S(1)}~2~3`, 'sprite'));
    assert.ok(isKey(C(1), 'costume'));
    assert.ok(!isKey(C(1), 'sprite'));
    assert.ok(!isKey(S(1), 'costume'));
    for (const bad of ['', 'abc', 's_x', 's_stage', '0b2a4d0e-8f3c-4a43-9a0e-4d3c1b2a0f11', 'Cat', S(1).toUpperCase(),
        `${S(1)}~`, `${S(1)}~x`, `${S(1)}x`, null, undefined, 5, {}]) {
        assert.ok(!isKey(bad, 'sprite'), String(bad));
    }
});

test('ensureKeys mints missing and malformed, remints duplicates by order, reserves the stage key', () => {
    const stage = target(true, 'whatever', [C(1)]);
    const a = target(false, S(7), [C(1), undefined]);
    const b = target(false, S(7), [C(1)]);
    const c = target(false, STAGE_KEY, []);
    const d = target(false, undefined, []);
    const e = target(false, 'library-item-id', []);
    ensureKeys([stage, a, b, c, d, e], {targets: []}, true);
    assert.strictEqual(stage.sprite.key, STAGE_KEY);
    assert.strictEqual(a.sprite.key, S(7));
    assert.strictEqual(b.sprite.key, `${S(7)}~2`);
    for (const t of [c, d, e]) assert.match(t.sprite.key, /^s_[0-9a-f]{16}$/);
    assert.deepStrictEqual([stage, a, b].map(t => t.sprite.costumes.map(x => x.key).slice(0, 1)),
        [[C(1)], [`${C(1)}~2`], [`${C(1)}~3`]]);
    assert.match(a.sprite.costumes[1].key, /^c_[0-9a-f]{16}$/);
});

test('dedup-two-pass: [x, x, x~2] keeps the legit x~2 owner (finding 3)', () => {
    const x = S(5);
    const out = dedupe([x, x, `${x}~2`], new Set(), 'sprite', true);
    assert.deepStrictEqual(out, [x, `${x}~3`, `${x}~2`]);
    // and the same in a whole-file ensureKeys
    const ts = [x, x, `${x}~2`].map(k => target(false, k, []));
    ensureKeys(ts, {targets: []}, true);
    assert.deepStrictEqual(ts.map(t => t.sprite.key), [x, `${x}~3`, `${x}~2`]);
});

test('live import: a collision gets a random key, ~n only for a whole file (finding 2)', () => {
    const game = {targets: [{sprite: {key: S(9), costumes: []}}]};
    const t = target(false, S(9), []);
    ensureKeys([t], game, false);
    assert.match(t.sprite.key, /^s_[0-9a-f]{16}$/);
    assert.ok(!t.sprite.key.includes('~'));
    assert.notStrictEqual(t.sprite.key, S(9));
    const w = target(false, S(9), []);
    ensureKeys([w], game, true);
    assert.strictEqual(w.sprite.key, `${S(9)}~2`);
});
