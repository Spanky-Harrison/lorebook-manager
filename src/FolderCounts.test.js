import assert from 'node:assert/strict';
import test from 'node:test';
import { countFolderEntries, folderCountTitle, formatFolderCount, isEntryEnabled } from './FolderCounts.js';

test('an entry is enabled unless disable is set', ()=>{
    assert.equal(isEntryEnabled({ disable:false }), true);
    assert.equal(isEntryEnabled({}), true);
    assert.equal(isEntryEnabled({ disable:true }), false);
    assert.equal(isEntryEnabled({ disable:1 }), false);
});

test('counts enabled and total over the same entry list', ()=>{
    const counts = countFolderEntries([
        { uid:1 },
        { uid:2, disable:false },
        { uid:3, disable:true },
        { uid:4, disable:true },
    ]);
    assert.deepEqual(counts, { enabled:2, total:4 });
    assert.equal(formatFolderCount(counts), '2/4');
    assert.equal(folderCountTitle(counts), '2 of 4 entries enabled');
});

test('formats the badge the way the folder pill reads', ()=>{
    const counts = countFolderEntries([
        ...Array.from({ length:15 }, ()=>({ disable:false })),
        ...Array.from({ length:7 }, ()=>({ disable:true })),
    ]);
    assert.deepEqual(counts, { enabled:15, total:22 });
    assert.equal(formatFolderCount(counts), '15/22');
    assert.equal(folderCountTitle(counts), '15 of 22 entries enabled');
});

test('uses the singular when the folder has one entry', ()=>{
    assert.equal(folderCountTitle(countFolderEntries([{ disable:true }])), '0 of 1 entry enabled');
    assert.equal(folderCountTitle(countFolderEntries([{}])), '1 of 1 entry enabled');
    assert.equal(formatFolderCount(countFolderEntries([])), '0/0');
    assert.equal(folderCountTitle(countFolderEntries([])), '0 of 0 entries enabled');
});
