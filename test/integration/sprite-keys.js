// sprite-ids U1b/U1c in the fork: live keys through the real VM (storage, zip). Findings 1, 2, 6, 7 of review-u1.
const path = require('path');
const {test} = require('node:test');
const assert = require('node:assert');
const makeTestStorage = require('../fixtures/make-test-storage');
const readFileToBuffer = require('../fixtures/readProjectFile').readFileToBuffer;
const VirtualMachine = require('../../src/virtual-machine');

const project = readFileToBuffer(path.resolve(__dirname, '../fixtures/default.sb2'));
const H = n => n.toString(16).padStart(16, '0');
const costume = (name, extra) => Object.assign({
    name,
    bitmapResolution: 1,
    dataFormat: 'svg',
    assetId: 'a'.repeat(32),
    md5ext: `${'a'.repeat(32)}.svg`,
    rotationCenterX: 5,
    rotationCenterY: 5
}, extra);
const spriteFile = (name, extra) => JSON.stringify(Object.assign({
    isStage: false,
    name,
    variables: {},
    lists: {},
    broadcasts: {},
    blocks: {},
    comments: {},
    currentCostume: 0,
    costumes: [costume('c1')],
    sounds: [],
    volume: 100,
    visible: true,
    x: 0,
    y: 0,
    size: 100,
    direction: 90,
    draggable: false,
    rotationStyle: 'all around'
}, extra));
const freshVm = async () => {
    const vm = new VirtualMachine();
    vm.attachStorage(makeTestStorage());
    await vm.loadProject(project);
    return vm;
};
// no storage, no renderer: assets are not fetched (the keys do not depend on them)
const jsonVm = async () => {
    const vm = new VirtualMachine();
    await vm.loadProject(JSON.stringify({
        targets: [JSON.parse(spriteFile('Stage', {isStage: true,
            layerOrder: 0,
            tempo: 60,
            videoTransparency: 50,
            videoState: 'on',
            textToSpeechLanguage: null,
            costumes: [costume('bg')]})),
        JSON.parse(spriteFile('Cat', {layerOrder: 1}))],
        monitors: [],
        extensions: [],
        meta: {semver: '3.0.0', vm: '0.2.0', agent: 'test'}
    }));
    return vm;
};
const keyOf = (vm, name) => vm.runtime.targets.find(t => t.getName() === name).sprite.key;

test('deleteSprite undo brings the same key back (finding 7)', async () => {
    const vm = await freshVm();
    const target = vm.runtime.targets[1];
    const key = target.sprite.key;
    const costumeKeys = target.sprite.costumes.map(c => c.key);
    assert.match(key, /^s_[0-9a-f]{16}$/);
    const undo = vm.deleteSprite(target.id);
    assert.strictEqual(vm.runtime.targets.length, 1);
    await undo();
    assert.strictEqual(vm.runtime.targets.length, 2);
    assert.strictEqual(vm.runtime.targets[1].sprite.key, key);
    assert.deepStrictEqual(vm.runtime.targets[1].sprite.costumes.map(c => c.key), costumeKeys);
});

test('import the same sprite file, delete, import again: three different keys (finding 2)', async () => {
    const vm = await jsonVm();
    const file = spriteFile('Imp', {key: `s_${H(42)}`});
    await vm.addSprite(file);
    const first = keyOf(vm, 'Imp');
    assert.ok(first.startsWith('s_'));
    // the game has no sprite with this key: it is kept the first time
    assert.strictEqual(first, `s_${H(42)}`);
    await vm.addSprite(file);
    const second = vm.runtime.targets.filter(t => t.sprite.name === 'Imp2')[0].sprite.key;
    assert.notStrictEqual(second, first);
    assert.ok(!second.includes('~'));
    vm.deleteSprite(vm.runtime.targets.find(t => t.getName() === 'Imp2').id);
    await vm.addSprite(file);
    const third = vm.runtime.targets.filter(t => t.getName() === 'Imp2')[0].sprite.key;
    assert.notStrictEqual(third, second);
    assert.notStrictEqual(third, first);
});

test('a library item id as key is never kept: add, delete, add again gives new keys (finding 1)', async () => {
    const vm = await jsonVm();
    const uuid = '0b2a4d0e-8f3c-4a43-9a0e-4d3c1b2a0f11';
    const keys = [];
    for (let i = 0; i < 3; i++) {
        await vm.addSprite(spriteFile('Lib', {key: uuid, costumes: [costume('c1', {key: uuid})]}));
        const t = vm.runtime.targets[vm.runtime.targets.length - 1];
        keys.push(t.sprite.key);
        assert.match(t.sprite.key, /^s_[0-9a-f]{16}$/);
        assert.match(t.sprite.costumes[0].key, /^c_[0-9a-f]{16}$/);
        vm.deleteSprite(t.id);
    }
    assert.strictEqual(new Set(keys).size, 3);
});

test('two sprites added at the same time with the same key get different keys (finding 6)', async () => {
    const vm = await jsonVm();
    const k = `s_${H(77)}`;
    await Promise.all([
        vm.addSprite(spriteFile('P1', {key: k, costumes: [costume('c', {key: `c_${H(78)}`})]})),
        vm.addSprite(spriteFile('P2', {key: k, costumes: [costume('c', {key: `c_${H(78)}`})]}))
    ]);
    const added = vm.runtime.targets.filter(t => ['P1', 'P2'].includes(t.getName()));
    assert.strictEqual(added.length, 2);
    assert.notStrictEqual(added[0].sprite.key, added[1].sprite.key);
    assert.notStrictEqual(added[0].sprite.costumes[0].key, added[1].sprite.costumes[0].key);
});
