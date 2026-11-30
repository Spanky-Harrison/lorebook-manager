import assert from 'node:assert/strict';
import test from 'node:test';
import {
    SORT,
    SORT_DIRECTION,
    bookSearchScore,
    bookSortApplies,
    entrySearchScore,
    listSortOptions,
    sortBookNames,
    sortEntries,
} from './Sort.js';

const entry = (fields)=>({ uid:1, order:100, comment:'', content:'', key:[], ...fields });

const uids = (entries)=>entries.map(item=>item.data?.uid ?? item.uid);

test('keeps the legacy title and prompt sorts, including a full reverse', ()=>{
    const entries = [
        entry({ uid:1, comment:'', key:['zeta'] }),
        entry({ uid:2, comment:'Alpha' }),
        entry({ uid:3, comment:'alpha' }),
    ];
    assert.deepEqual(uids(sortEntries(entries, SORT.ALPHABETICAL, SORT_DIRECTION.ASCENDING)), [2, 3, 1]);
    assert.deepEqual(uids(sortEntries(entries, SORT.ALPHABETICAL, SORT_DIRECTION.DESCENDING)), [1, 3, 2]);

    const prompt = [
        entry({ uid:1, position:0, depth:4, order:10, comment:'b' }),
        entry({ uid:2, position:0, depth:1, order:10, comment:'a' }),
        entry({ uid:3, position:1, depth:1, order:1, comment:'c' }),
        entry({ uid:4, position:0, depth:4, order:20, comment:'d' }),
    ];
    // position ascending, then deeper depth first, then order ascending, then title
    assert.deepEqual(uids(sortEntries(prompt, SORT.PROMPT, SORT_DIRECTION.ASCENDING)), [1, 4, 2, 3]);
    assert.deepEqual(uids(sortEntries(prompt, SORT.PROMPT, SORT_DIRECTION.DESCENDING)), [3, 2, 4, 1]);
    assert.deepEqual(uids(sortEntries([{ book:'x', data:prompt[2] }, { book:'y', data:prompt[0] }], SORT.PROMPT, SORT_DIRECTION.ASCENDING)), [1, 3]);
});

test('matches SillyTavern sort labels and does not drop the older ones', ()=>{
    const labels = listSortOptions(true).map(option=>option.label);
    assert.deepEqual(labels, [
        'Search',
        'Priority',
        'Custom',
        'Title A-Z',
        'Title Z-A',
        'Tokens ↗',
        'Tokens ↘',
        'Depth ↗',
        'Depth ↘',
        'Order ↗',
        'Order ↘',
        'UID ↗',
        'UID ↘',
        'Trigger% ↗',
        'Trigger% ↘',
        'Title ↗',
        'Title ↘',
        'Prompt ↗',
        'Prompt ↘',
    ]);
    assert.deepEqual(listSortOptions(false).map(option=>option.label).includes('Search'), false);
});

test('priority is constant, then normal, then disabled, with order and uid ties', ()=>{
    const entries = [
        entry({ uid:3, comment:'off', disable:true, constant:true, order:50 }),
        entry({ uid:2, comment:'blue', constant:true, order:10 }),
        entry({ uid:1, comment:'green', constant:true, order:10 }),
        entry({ uid:4, comment:'plain', order:5 }),
        entry({ uid:5, comment:'vector', vectorized:true, order:9 }),
    ];
    assert.deepEqual(uids(sortEntries(entries, SORT.PRIORITY, SORT_DIRECTION.ASCENDING)), [1, 2, 5, 4, 3]);
});

test('custom order uses displayIndex, then the extension copy, then uid', ()=>{
    const entries = [
        entry({ uid:5, displayIndex:2, order:1 }),
        entry({ uid:1, extensions:{ display_index:0 }, order:1 }),
        entry({ uid:4, order:9 }),
        entry({ uid:2, displayIndex:2, order:8 }),
    ];
    assert.deepEqual(uids(sortEntries(entries, SORT.CUSTOM, SORT_DIRECTION.ASCENDING)), [1, 2, 5, 4]);
});

test('title, tokens, depth, order, uid, and trigger follow SillyTavern field rules', ()=>{
    const entries = [
        entry({ uid:1, comment:'b', content:'abcd', depth:2, order:10, probability:10 }),
        entry({ uid:2, comment:'A', content:'ab', depth:4, order:30, probability:90 }),
        entry({ uid:3, comment:'A', content:'abc', depth:4, order:20, probability:90 }),
        entry({ uid:4, comment:'a', content:'a', depth:1, order:20, probability:50 }),
    ];
    assert.deepEqual(uids(sortEntries(entries, SORT.TITLE, SORT_DIRECTION.ASCENDING)), [4, 2, 3, 1]);
    assert.deepEqual(uids(sortEntries(entries, SORT.TITLE, SORT_DIRECTION.DESCENDING)), [1, 2, 3, 4]);
    // Tokens compare content.length. Equal lengths keep order descending, not the reversed direction.
    assert.deepEqual(uids(sortEntries(entries, SORT.TOKENS, SORT_DIRECTION.ASCENDING)), [4, 2, 3, 1]);
    assert.deepEqual(uids(sortEntries(entries, SORT.TOKENS, SORT_DIRECTION.DESCENDING)), [1, 3, 2, 4]);
    assert.deepEqual(uids(sortEntries(entries, SORT.DEPTH, SORT_DIRECTION.ASCENDING)), [4, 1, 2, 3]);
    assert.deepEqual(uids(sortEntries(entries, SORT.DEPTH, SORT_DIRECTION.DESCENDING)), [2, 3, 1, 4]);
    assert.deepEqual(uids(sortEntries(entries, SORT.ORDER, SORT_DIRECTION.ASCENDING)), [1, 3, 4, 2]);
    assert.deepEqual(uids(sortEntries(entries, SORT.ORDER, SORT_DIRECTION.DESCENDING)), [2, 3, 4, 1]);
    assert.deepEqual(uids(sortEntries(entries, SORT.UID, SORT_DIRECTION.ASCENDING)), [1, 2, 3, 4]);
    assert.deepEqual(uids(sortEntries(entries, SORT.UID, SORT_DIRECTION.DESCENDING)), [4, 3, 2, 1]);
    assert.deepEqual(uids(sortEntries(entries, SORT.TRIGGER, SORT_DIRECTION.ASCENDING)), [1, 4, 2, 3]);
    assert.deepEqual(uids(sortEntries(entries, SORT.TRIGGER, SORT_DIRECTION.DESCENDING)), [2, 3, 4, 1]);
});

test('a missing numeric field falls through to order, then uid', ()=>{
    const entries = [
        entry({ uid:2, depth:undefined, order:5 }),
        entry({ uid:1, depth:undefined, order:5 }),
        entry({ uid:3, depth:2, order:1 }),
    ];
    assert.deepEqual(uids(sortEntries(entries, SORT.DEPTH, SORT_DIRECTION.ASCENDING)), [1, 2, 3]);
});

test('search ranks the same fields SillyTavern weights, closer matches first', ()=>{
    const entries = [
        entry({ uid:1, comment:'nothing', content:'a castle on a hill', key:['other'], order:10 }),
        entry({ uid:2, comment:'Castle gate', key:['door'], order:10 }),
        entry({ uid:3, key:['castle'], comment:'', order:1 }),
        entry({ uid:4, key:['castle'], comment:'', order:50 }),
        entry({ uid:5, comment:'unrelated', key:['nope'], content:'nope', order:100 }),
    ];
    assert.ok(entrySearchScore(entries[3], 'castle') < entrySearchScore(entries[1], 'castle'));
    assert.ok(entrySearchScore(entries[1], 'castle') < entrySearchScore(entries[0], 'castle'));
    assert.equal(entrySearchScore(entries[4], 'castle'), Number.POSITIVE_INFINITY);
    assert.deepEqual(uids(sortEntries(entries, SORT.SEARCH, SORT_DIRECTION.ASCENDING, { searchQuery:'castle' })), [4, 3, 2, 1, 5]);
    const original = [entries[0], entries[1]];
    sortEntries(original, SORT.SEARCH, SORT_DIRECTION.ASCENDING, { searchQuery:'castle' });
    assert.equal(original[0], entries[0]);
});

test('book name, token, and search sorts leave the other sorts to folder order', ()=>{
    assert.equal(bookSortApplies(SORT.TITLE), true);
    assert.equal(bookSortApplies(SORT.ALPHABETICAL), false);
    assert.equal(bookSortApplies(SORT.TOKENS), true);
    assert.equal(bookSortApplies(SORT.SEARCH), true);
    assert.equal(bookSortApplies(SORT.PRIORITY), false);
    assert.equal(bookSortApplies(SORT.CUSTOM), false);
    assert.equal(bookSortApplies(SORT.PROMPT), false);

    const names = ['beta', 'Alpha', 'alpha'];
    assert.deepEqual(sortBookNames(names, { sortLogic:SORT.TITLE, sortDirection:SORT_DIRECTION.ASCENDING }), ['alpha', 'Alpha', 'beta']);
    assert.deepEqual(sortBookNames(names, { sortLogic:SORT.TITLE, sortDirection:SORT_DIRECTION.DESCENDING }), ['beta', 'Alpha', 'alpha']);
    assert.deepEqual(sortBookNames(names, { sortLogic:SORT.ALPHABETICAL, sortDirection:SORT_DIRECTION.ASCENDING }), ['alpha', 'Alpha', 'beta']);
    assert.deepEqual(
        sortBookNames(names, {
            sortLogic:SORT.TOKENS,
            sortDirection:SORT_DIRECTION.DESCENDING,
            scoreOf: (name)=>({ beta:5, Alpha:20, alpha:5 })[name],
        }),
        ['Alpha', 'alpha', 'beta'],
    );
    const entries = { alpha:{ 1:{ uid:1, key:['dragon'], comment:'', content:'' } } };
    assert.ok(bookSearchScore('alpha', 'dragon', entries[1] ? null : entries.alpha) < bookSearchScore('beta', 'dragon', null));
    assert.deepEqual(
        sortBookNames(['beta', 'alpha'], {
            sortLogic:SORT.SEARCH,
            scoreOf: (name)=>bookSearchScore(name, 'dragon', name == 'alpha' ? entries.alpha : null),
        }),
        ['alpha', 'beta'],
    );
});
