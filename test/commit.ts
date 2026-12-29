import { strict as assert } from 'assert';

import { parseCommit } from '../src/commit';

const scoped = parseCommit('feat(api)!: drop v1');
assert.equal(scoped.type, 'feat');
assert.equal(scoped.scope, 'api');
assert.equal(scoped.isBreaking, true);

for (const text of [
    'fix!: change defaults',
    'feat(core)!: x',
    'feat: add endpoint\n\nDetails.\n\nBREAKING CHANGE: remove v1',
    'fix: load config\n\nBREAKING-CHANGE: rename option',
    'fix: change behavior\n\nRefs: #42\nBREAKING CHANGE: remove old option',
]) {
    assert.equal(parseCommit(text).isBreaking, true, text);
}

for (const text of [
    'feat(api): keep v1',
    'fix: handle errors\n\nMention BREAKING CHANGE: in the body',
    'fix: update docs\n\nBREAKING CHANGES are documented',
]) {
    assert.equal(parseCommit(text).isBreaking, false, text);
}
