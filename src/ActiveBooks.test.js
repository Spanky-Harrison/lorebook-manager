import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIVE_SOURCE, activeLorebookNames, characterAvatarKey, collectActiveLorebooks } from './ActiveBooks.js';

const alice = {
    avatar: 'alice.png',
    data: { extensions: { world: 'Alice Primary' } },
};
const bob = {
    avatar: 'bob.png',
    data: { extensions: { world: 'Bob Primary' } },
};
const carol = {
    avatar: 'carol.png',
    data: { extensions: { world: 'Carol Primary' } },
};
const charLore = [
    { name:'alice', extraBooks:['Alice Extra', '  ', 'Global'] },
    { name:'bob', extraBooks:['Bob Extra'] },
    { name:'carol', extraBooks:['Carol Extra'] },
];

const names = (collected)=>collected.map(item=>item.name);
const sources = (collected, name)=>collected.find(item=>item.name == name)?.sources;

test('avatar keys drop the extension the way getCharaFilename does', ()=>{
    assert.equal(characterAvatarKey('alice.png'), 'alice');
    assert.equal(characterAvatarKey('my.char.png'), 'my.char');
    assert.equal(characterAvatarKey(''), null);
    assert.equal(characterAvatarKey(null), null);
});

test('a solo chat unions global, chat, character, extra, and persona books', ()=>{
    const collected = collectActiveLorebooks({
        globalBooks: ['Global', 'Chat Book'],
        chatBook: 'Chat Book',
        personaBook: 'Persona Book',
        character: alice,
        characters: [alice, bob],
        charLore,
        group: null,
    });
    assert.deepEqual(names(collected), ['Global', 'Chat Book', 'Persona Book', 'Alice Primary', 'Alice Extra']);
    assert.deepEqual(sources(collected, 'Global'), [ACTIVE_SOURCE.GLOBAL, ACTIVE_SOURCE.CHARACTER_EXTRA]);
    assert.deepEqual(sources(collected, 'Chat Book'), [ACTIVE_SOURCE.GLOBAL, ACTIVE_SOURCE.CHAT]);
    assert.deepEqual(sources(collected, 'Alice Primary'), [ACTIVE_SOURCE.CHARACTER]);
    assert.deepEqual(sources(collected, 'Persona Book'), [ACTIVE_SOURCE.PERSONA]);
    assert.equal(names(collected).includes('Bob Primary'), false);
    assert.equal(activeLorebookNames(collected).has('Alice Extra'), true);
});

test('empty chat and persona books are not active', ()=>{
    const collected = collectActiveLorebooks({
        globalBooks: [],
        chatBook: '   ',
        personaBook: '',
        character: { avatar:'plain.png', data:{ extensions:{ world:'' } } },
        charLore: [],
    });
    assert.deepEqual(collected, []);
});

test('an open group counts every enabled member, and a forced muted member', ()=>{
    const group = {
        members: ['alice.png', 'bob.png', 'carol.png'],
        disabled_members: ['carol.png'],
    };
    const atRest = collectActiveLorebooks({
        globalBooks: ['Global'],
        chatBook: 'Chat Book',
        personaBook: 'Persona Book',
        character: null,
        characters: [alice, bob, carol],
        charLore,
        group,
    });
    assert.deepEqual(names(atRest), [
        'Global',
        'Chat Book',
        'Persona Book',
        'Alice Primary',
        'Alice Extra',
        'Bob Primary',
        'Bob Extra',
    ]);
    assert.deepEqual(sources(atRest, 'Alice Primary'), [ACTIVE_SOURCE.GROUP_MEMBER]);
    assert.deepEqual(sources(atRest, 'Alice Extra'), [ACTIVE_SOURCE.GROUP_MEMBER_EXTRA]);
    assert.equal(names(atRest).includes('Carol Primary'), false);

    const forced = collectActiveLorebooks({
        character: carol,
        characters: [alice, bob, carol],
        charLore,
        group,
    });
    assert.deepEqual(names(forced), ['Alice Primary', 'Alice Extra', 'Global', 'Bob Primary', 'Bob Extra', 'Carol Primary', 'Carol Extra']);
    assert.deepEqual(sources(forced, 'Carol Primary'), [ACTIVE_SOURCE.GROUP_MEMBER]);
});

test('a group member whose card is not loaded still contributes extra books', ()=>{
    const collected = collectActiveLorebooks({
        characters: [],
        charLore,
        group: { members:['bob.png'], disabled_members:[] },
    });
    assert.deepEqual(names(collected), ['Bob Extra']);
    assert.deepEqual(sources(collected, 'Bob Extra'), [ACTIVE_SOURCE.GROUP_MEMBER_EXTRA]);
});
