/**
 * Enabled/total counts for a lorebook folder badge.
 *
 * The caller passes the entries the badge already counts: one folder's group
 * from the sidebar regroup, including whatever nested membership that grouping
 * already resolved. Both numbers walk that same list. An entry is enabled when
 * SillyTavern has not marked it disabled (`disable: true`). The sidebar icon
 * treats any truthy `disable` as off, and so does this count.
 */

/** @param {any} entry */
export const isEntryEnabled = (entry)=>!entry?.disable;

/**
 * @param {any[]} entries
 * @returns {{enabled:number, total:number}}
 */
export const countFolderEntries = (entries = [])=>{
    let enabled = 0;
    const list = Array.isArray(entries) ? entries : [];
    for (const entry of list) {
        if (isEntryEnabled(entry)) enabled++;
    }
    return { enabled, total:list.length };
};

/** @param {{enabled:number, total:number}} counts */
export const formatFolderCount = (counts)=>`${counts.enabled}/${counts.total}`;

/** @param {{enabled:number, total:number}} counts */
export const folderCountTitle = (counts)=>{
    const noun = counts.total == 1 ? 'entry' : 'entries';
    return `${counts.enabled} of ${counts.total} ${noun} enabled`;
};
