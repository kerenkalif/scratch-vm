const {test} = require('node:test');
const assert = require('node:assert');
const {newId, ensureKeys, STAGE_KEY} = require('../../src/util/ids');

const target = (isStage, key, costumeKeys) => ({
    isStage,
    sprite: {key, costumes: costumeKeys.map(k => ({key: k}))}
});

test('newId is s_/c_ plus 16 hex and never name-shaped', () => {
    assert.match(newId('sprite'), /^s_[0-9a-f]{16}$/);
    assert.match(newId('costume'), /^c_[0-9a-f]{16}$/);
    assert.notStrictEqual(newId('sprite'), newId('sprite'));
});

test('ensureKeys mints missing, remints duplicates by order, reserves the stage key', () => {
    const stage = target(true, 'whatever', ['c_a']);
    const a = target(false, 's_x', ['c_a', undefined]);
    const b = target(false, 's_x', ['c_a']);
    const c = target(false, STAGE_KEY, []);
    const d = target(false, undefined, []);
    ensureKeys([stage, a, b, c, d], {targets: []});
    assert.strictEqual(stage.sprite.key, STAGE_KEY);
    assert.strictEqual(a.sprite.key, 's_x');
    assert.strictEqual(b.sprite.key, 's_x~2');
    assert.strictEqual(c.sprite.key, 's_stage~2');
    assert.match(d.sprite.key, /^s_[0-9a-f]{16}$/);
    assert.deepStrictEqual([stage, a, b].map(t => t.sprite.costumes.map(x => x.key).slice(0, 1)),
        [['c_a'], ['c_a~2'], ['c_a~3']]);
    assert.match(a.sprite.costumes[1].key, /^c_[0-9a-f]{16}$/);
});
