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

const KEY_SHAPE = {sprite: /^s_[0-9a-f]{16}(~\d+)*$/, costume: /^c_[0-9a-f]{16}(~\d+)*$/};

/**
 * The one definition of a usable key: what newId makes (`s_`/`c_` + 16 hex), plus the `~<n>` suffixes that numbering
 * a duplicate while loading a whole file adds. Anything else (a library item id, a uuid, a name) is not a key, so it
 * is never kept, and the game's keys cannot be set from outside by a library id that is the same for every copy.
 * @param {*} key A key read from a file or an object.
 * @param {'sprite'|'costume'} kind What the key is for.
 * @returns {boolean} True when it has the shape of a key of that kind.
 */
const isKey = (key, kind) => typeof key === 'string' && !!KEY_SHAPE[kind] && KEY_SHAPE[kind].test(key);

/**
 * Take `key` into `used` and return it, or when it is taken (or no key) the replacement that `dupe` says.
 * The one dedup rule, in two passes over `keys` (the wanted keys, in order, `undefined` for none):
 *   1. every valid key that is not taken yet keeps its place: the first of each key, and a legit `x~2` owner, win;
 *   2. only then the rest are numbered, in order: `<key>~2`, `<key>~3`, the first free one (whole file load), or
 *      given a fresh random key (anything else), and a missing or invalid key is given a fresh random key.
 * The platform's withKeys must give the same answers: test/fixtures/sprite-ids/dedup-cases.json in the editor repo.
 * @param {Array.<?string>} keys Wanted keys, in order.
 * @param {Set<string>} used Keys taken so far, updated.
 * @param {'sprite'|'costume'} kind What the keys are for.
 * @param {boolean} numberDuplicates True: a duplicate becomes `<key>~n`; false: it gets a new random key.
 * @returns {Array.<string>} The key to use for each entry.
 */
const dedupe = (keys, used, kind, numberDuplicates) => {
    const result = keys.map(key => {
        if (isKey(key, kind) && !used.has(key)) {
            used.add(key);
            return key;
        }
        return null;
    });
    return result.map((chosen, i) => {
        if (chosen !== null) return chosen;
        const key = keys[i];
        if (numberDuplicates && isKey(key, kind)) {
            for (let n = 2; ; n++) {
                if (!used.has(`${key}~${n}`)) {
                    used.add(`${key}~${n}`);
                    return `${key}~${n}`;
                }
            }
        }
        let fresh = newId(kind);
        while (used.has(fresh)) fresh = newId(kind);
        used.add(fresh);
        return fresh;
    });
};

/**
 * Give every sprite and costume in `targets` a key that is unique in the whole game.
 * Missing or not of the key shape -> minted. Equal to an earlier one (or a non-stage with the reserved stage key)
 * -> when the whole file is loaded, `<key>~2`, `<key>~3` by target order then costume order, so the same file always
 * gives the same keys; when one sprite is added to a running game, a fresh random key (so deleting it and
 * importing it again never gives the same key back). The game is the targets already in the runtime plus these.
 * @param {Array.<RenderedTarget>} targets Targets about to be installed (falsy entries are skipped).
 * @param {Runtime} runtime The runtime they are installed into.
 * @param {boolean} wholeProject True when `targets` are a whole file, false for a sprite added to a game.
 */
const ensureKeys = (targets, runtime, wholeProject) => {
    const incoming = targets.filter(t => t && t.sprite);
    const mine = new Set(incoming);
    const spriteKeys = new Set([STAGE_KEY]);
    const costumeKeys = new Set();
    const seen = new Set();
    if (runtime && runtime.targets) {
        for (const t of runtime.targets) {
            if (mine.has(t) || !t.sprite || seen.has(t.sprite)) continue;
            seen.add(t.sprite);
            if (isKey(t.sprite.key, 'sprite')) spriteKeys.add(t.sprite.key);
            for (const c of t.sprite.costumes) {
                if (isKey(c.key, 'costume')) costumeKeys.add(c.key);
            }
        }
    }
    const sprites = incoming.filter(t => !t.isStage);
    for (const t of incoming) {
        if (t.isStage) t.sprite.key = STAGE_KEY;
    }
    const chosen = dedupe(sprites.map(t => t.sprite.key), spriteKeys, 'sprite', !!wholeProject);
    sprites.forEach((t, i) => {
        t.sprite.key = chosen[i];
    });
    const costumes = [].concat(...incoming.map(t => t.sprite.costumes));
    const costumeChosen = dedupe(costumes.map(c => c.key), costumeKeys, 'costume', !!wholeProject);
    costumes.forEach((c, i) => {
        c.key = costumeChosen[i];
    });
};

module.exports = {STAGE_KEY, newId, isKey, dedupe, ensureKeys};
