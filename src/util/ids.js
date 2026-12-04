/**
 * Stable keys for sprites and costumes (kishufiya sprite-ids plan, section 5(2)).
 *
 * A key is minted once, saved in the project file and read back unchanged. It is random and never built from a
 * name, so a rename can never move it and a name can never be mistaken for it. The stage has the reserved key
 * STAGE_KEY. `ensureKeys` is the one gate for every path that brings targets in (see installTargets).
 */

const STAGE_KEY = 's_stage';

const PREFIX = {sprite: 's_', costume: 'c_'};

const randomHex = length => {
    const bytes = new Uint8Array(length / 2);
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.getRandomValues === 'function') {
        c.getRandomValues(bytes);
    } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.prototype.map.call(bytes, b => (b < 16 ? '0' : '') + b.toString(16)).join('');
};

/**
 * Mint a new random key.
 * @param {'sprite'|'costume'} kind What the key is for.
 * @returns {string} `s_<16 hex>` for a sprite, `c_<16 hex>` for a costume.
 */
const newId = kind => {
    const prefix = PREFIX[kind];
    if (!prefix) throw new Error(`newId: unknown kind ${kind}`);
    return prefix + randomHex(16);
};

/**
 * @param {*} key A key read from a file or an object.
 * @returns {boolean} True when it is a usable key (a non-empty string).
 */
const isKey = key => typeof key === 'string' && key.length > 0;

/**
 * Take `key` into `used`; when it is already there, return `<key>~2`, `<key>~3`... (the first free one).
 * @param {string} key Wanted key.
 * @param {Set<string>} used Keys taken so far, updated.
 * @returns {string} The key to use.
 */
const claim = (key, used) => {
    let chosen = key;
    for (let n = 2; used.has(chosen); n++) chosen = `${key}~${n}`;
    used.add(chosen);
    return chosen;
};

/**
 * Give every sprite and costume in `targets` a key that is unique in the whole game.
 * Missing -> minted. Equal to an earlier one (or a non-stage with the reserved stage key) -> reminted as
 * `<key>~2`, `<key>~3`, by target order then costume order, so the same file always gives the same keys.
 * The game is the targets already in the runtime plus these.
 * @param {Array.<RenderedTarget>} targets Targets about to be installed (falsy entries are skipped).
 * @param {Runtime} runtime The runtime they are installed into.
 */
const ensureKeys = (targets, runtime) => {
    const incoming = targets.filter(t => t && t.sprite);
    const mine = new Set(incoming);
    const spriteKeys = new Set([STAGE_KEY]);
    const costumeKeys = new Set();
    const seen = new Set();
    if (runtime && runtime.targets) {
        for (const t of runtime.targets) {
            if (mine.has(t) || !t.sprite || seen.has(t.sprite)) continue;
            seen.add(t.sprite);
            if (isKey(t.sprite.key)) spriteKeys.add(t.sprite.key);
            for (const c of t.sprite.costumes) {
                if (isKey(c.key)) costumeKeys.add(c.key);
            }
        }
    }
    for (const t of incoming) {
        const sprite = t.sprite;
        if (t.isStage) {
            sprite.key = STAGE_KEY;
        } else {
            sprite.key = claim(isKey(sprite.key) ? sprite.key : newId('sprite'), spriteKeys);
        }
        for (const c of sprite.costumes) {
            c.key = claim(isKey(c.key) ? c.key : newId('costume'), costumeKeys);
        }
    }
};

module.exports = {STAGE_KEY, newId, isKey, ensureKeys};
