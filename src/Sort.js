/**
 * Entry and lorebook sorting.
 *
 * The World Info editor in SillyTavern (`public/index.html` `#world_info_sort_order`
 * and `sortWorldInfoEntries` in `public/scripts/world-info.js`) is the source for the
 * labels and the comparison rules. Two older manager sorts are kept so a saved
 * choice of "Title" or "Prompt" still selects and orders the way it used to.
 *
 * SillyTavern breaks ties by insertion order descending, then UID ascending.
 * That tie-break is not reversed when the primary field is descending.
 * The older Title and Prompt sorts still reverse the whole list for ↘.
 *
 * "Tokens" follows SillyTavern: it compares `content.length`, not a tokenizer.
 * "Search" follows the same fields and weights as `fuzzySearchWorldInfo`
 * (key 20, group 15, comment 10, keysecondary 10, content 3, uid 1, automationId 1).
 * SillyTavern ranks those with Fuse.js. This uses a weighted substring score
 * (lower is a closer match) so the extension does not depend on Fuse.
 */

/** @readonly */
/** @enum {string} */
export const SORT = {
    /** Legacy: comment, or the keys when the comment is empty, case-insensitive. */
    ALPHABETICAL: 'alphabetical',
    /** Legacy: prompt position, then depth, then order. */
    PROMPT: 'prompt',
    /** Constant, then normal, then disabled. */
    PRIORITY: 'priority',
    /** `displayIndex`, the drag order SillyTavern stores on the entry. */
    CUSTOM: 'custom',
    /** Comment, case-sensitive, matching Title A-Z / Z-A. */
    TITLE: 'title',
    /** Content character length, matching Tokens ↗ / ↘. */
    TOKENS: 'tokens',
    DEPTH: 'depth',
    ORDER: 'order',
    UID: 'uid',
    /** `probability`, labeled Trigger% in SillyTavern. */
    TRIGGER: 'trigger',
    /** Closer search matches first. Not saved; it is only offered while a query is set. */
    SEARCH: 'search',
};

/** @readonly */
/** @enum {string} */
export const SORT_DIRECTION = {
    ASCENDING: 'ascending',
    DESCENDING: 'descending',
};

const SEARCH_FIELDS = [
    ['key', 20],
    ['group', 15],
    ['comment', 10],
    ['keysecondary', 10],
    ['content', 3],
    ['uid', 1],
    ['automationId', 1],
];

/**
 * Sorts that have a sensible meaning for a lorebook, not only an entry.
 * The legacy alphabetical sort stays entry-only so the default choice keeps
 * the drag order of books inside a folder.
 */
export function bookSortApplies(sortLogic) {
    return sortLogic == SORT.TITLE
        || sortLogic == SORT.TOKENS
        || sortLogic == SORT.SEARCH;
}

/**
 * @param {boolean} [includeSearch]
 * @returns {{label:string, sort:string, direction:string}[]}
 */
export function listSortOptions(includeSearch = false) {
    /** @type {{label:string, sort:string, direction:string}[]} */
    const options = [
        { label:'Priority', sort:SORT.PRIORITY, direction:SORT_DIRECTION.ASCENDING },
        { label:'Custom', sort:SORT.CUSTOM, direction:SORT_DIRECTION.ASCENDING },
        { label:'Title A-Z', sort:SORT.TITLE, direction:SORT_DIRECTION.ASCENDING },
        { label:'Title Z-A', sort:SORT.TITLE, direction:SORT_DIRECTION.DESCENDING },
        { label:'Tokens ↗', sort:SORT.TOKENS, direction:SORT_DIRECTION.ASCENDING },
        { label:'Tokens ↘', sort:SORT.TOKENS, direction:SORT_DIRECTION.DESCENDING },
        { label:'Depth ↗', sort:SORT.DEPTH, direction:SORT_DIRECTION.ASCENDING },
        { label:'Depth ↘', sort:SORT.DEPTH, direction:SORT_DIRECTION.DESCENDING },
        { label:'Order ↗', sort:SORT.ORDER, direction:SORT_DIRECTION.ASCENDING },
        { label:'Order ↘', sort:SORT.ORDER, direction:SORT_DIRECTION.DESCENDING },
        { label:'UID ↗', sort:SORT.UID, direction:SORT_DIRECTION.ASCENDING },
        { label:'UID ↘', sort:SORT.UID, direction:SORT_DIRECTION.DESCENDING },
        { label:'Trigger% ↗', sort:SORT.TRIGGER, direction:SORT_DIRECTION.ASCENDING },
        { label:'Trigger% ↘', sort:SORT.TRIGGER, direction:SORT_DIRECTION.DESCENDING },
        { label:'Title ↗', sort:SORT.ALPHABETICAL, direction:SORT_DIRECTION.ASCENDING },
        { label:'Title ↘', sort:SORT.ALPHABETICAL, direction:SORT_DIRECTION.DESCENDING },
        { label:'Prompt ↗', sort:SORT.PROMPT, direction:SORT_DIRECTION.ASCENDING },
        { label:'Prompt ↘', sort:SORT.PROMPT, direction:SORT_DIRECTION.DESCENDING },
    ];
    if (includeSearch) {
        options.unshift({ label:'Search', sort:SORT.SEARCH, direction:SORT_DIRECTION.ASCENDING });
    }
    return options;
}

const entryOf = (item)=>item?.data ?? item;

const legacyLabel = (entry)=>{
    const comment = entry?.comment;
    if (comment) return String(comment);
    const keys = Array.isArray(entry?.key) ? entry.key.join(', ') : '';
    return String(keys);
};

/**
 * Lower is a closer match. A missing match is +Infinity so it sorts last.
 * @param {unknown} value
 * @param {string} query
 */
export function textMatchScore(value, query) {
    const needle = String(query ?? '').trim().toLowerCase();
    if (!needle) return 0;
    const hay = String(value ?? '').toLowerCase();
    if (!hay) return Number.POSITIVE_INFINITY;
    if (hay === needle) return 0;
    const at = hay.indexOf(needle);
    if (at == 0) return 0.05;
    if (at > 0) return 0.1 + (at / (hay.length + needle.length));
    return Number.POSITIVE_INFINITY;
}

/**
 * Weighted substring score over the fields SillyTavern's world-info search uses.
 * @param {any} entry
 * @param {string} query
 */
export function entrySearchScore(entry, query) {
    const needle = String(query ?? '').trim();
    if (!needle) return 0;
    const data = entryOf(entry) ?? {};
    let weighted = 0;
    let weightSum = 0;
    for (const [field, weight] of SEARCH_FIELDS) {
        let value = data[field];
        if (Array.isArray(value)) value = value.join('\n');
        const score = textMatchScore(value, needle);
        if (!Number.isFinite(score)) continue;
        weighted += score * weight;
        weightSum += weight;
    }
    if (!weightSum) return Number.POSITIVE_INFINITY;
    return weighted / weightSum;
}

/**
 * @param {string} name
 * @param {string} query
 * @param {Record<string, any>|null|undefined} entries
 */
export function bookSearchScore(name, query, entries) {
    let best = textMatchScore(name, query);
    if (entries && typeof entries == 'object') {
        for (const entry of Object.values(entries)) {
            const score = entrySearchScore(entry, query);
            if (score < best) best = score;
        }
    }
    return best;
}

const displayIndexOf = (entry)=>{
    const value = entry?.displayIndex ?? entry?.extensions?.display_index ?? entry?.uid;
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
};

const numericOrNaN = (value)=>value === undefined || value === null || value === '' ? Number.NaN : Number(value);

const compareTies = (a, b)=>{
    const orderDiff = numericOrNaN(b?.order) - numericOrNaN(a?.order);
    if (orderDiff) return orderDiff;
    const uidDiff = numericOrNaN(a?.uid) - numericOrNaN(b?.uid);
    if (uidDiff) return uidDiff;
    return 0;
};

const priorityRank = (entry)=>entry?.disable ? 2 : entry?.constant ? 0 : 1;

const fieldOf = (entry, sortLogic)=>{
    switch (sortLogic) {
        case SORT.TITLE: return entry?.comment;
        case SORT.TOKENS: return entry?.content;
        case SORT.DEPTH: return entry?.depth;
        case SORT.ORDER: return entry?.order;
        case SORT.UID: return entry?.uid;
        case SORT.TRIGGER: return entry?.probability;
        default: return undefined;
    }
};

const primaryCompare = (sortLogic, sortDirection, searchQuery)=>{
    const sign = sortDirection == SORT_DIRECTION.DESCENDING ? -1 : 1;
    if (sortLogic == SORT.SEARCH) {
        return (a, b)=>entrySearchScore(a, searchQuery) - entrySearchScore(b, searchQuery);
    }
    if (sortLogic == SORT.CUSTOM) {
        return (a, b)=>displayIndexOf(a) - displayIndexOf(b);
    }
    if (sortLogic == SORT.PRIORITY) {
        return (a, b)=>priorityRank(a) - priorityRank(b);
    }
    if (sortLogic == SORT.TOKENS) {
        return (a, b)=>{
            const aValue = a?.content;
            const bValue = b?.content;
            if (typeof aValue == 'string' && typeof bValue == 'string') return sign * (aValue.length - bValue.length);
            return sign * (numericOrNaN(aValue) - numericOrNaN(bValue));
        };
    }
    if (sortLogic == SORT.TITLE) {
        return (a, b)=>{
            const aValue = a?.comment;
            const bValue = b?.comment;
            if (typeof aValue == 'string' && typeof bValue == 'string') return sign * aValue.localeCompare(bValue);
            return sign * (numericOrNaN(aValue) - numericOrNaN(bValue));
        };
    }
    if (sortLogic == SORT.DEPTH || sortLogic == SORT.ORDER || sortLogic == SORT.UID || sortLogic == SORT.TRIGGER) {
        return (a, b)=>sign * (numericOrNaN(fieldOf(a, sortLogic)) - numericOrNaN(fieldOf(b, sortLogic)));
    }
    return null;
};

const compareLegacyAlphabetical = (a, b)=>legacyLabel(a).toLowerCase().localeCompare(legacyLabel(b).toLowerCase());

const compareLegacyPrompt = (a, b)=>{
    if (a?.position > b?.position) return 1;
    if (a?.position < b?.position) return -1;
    const aDepth = a?.depth ?? Number.MAX_SAFE_INTEGER;
    const bDepth = b?.depth ?? Number.MAX_SAFE_INTEGER;
    if (aDepth < bDepth) return 1;
    if (aDepth > bDepth) return -1;
    const aOrder = a?.order ?? Number.MAX_SAFE_INTEGER;
    const bOrder = b?.order ?? Number.MAX_SAFE_INTEGER;
    if (aOrder > bOrder) return 1;
    if (aOrder < bOrder) return -1;
    const aKeys = Array.isArray(a?.key) ? a.key.join(', ') : '';
    const bKeys = Array.isArray(b?.key) ? b.key.join(', ') : '';
    return String(a?.comment ?? aKeys).toLowerCase().localeCompare(String(b?.comment ?? bKeys).toLowerCase());
};

/**
 * @param {any[]} entries
 * @param {string} [sortLogic]
 * @param {string} [sortDirection]
 * @param {{ searchQuery?: string }} [options]
 */
export function sortEntries(entries, sortLogic = SORT.ALPHABETICAL, sortDirection = SORT_DIRECTION.ASCENDING, { searchQuery = '' } = {}) {
    const list = [...(entries ?? [])];
    if (sortLogic == SORT.ALPHABETICAL) {
        list.sort((a, b)=>compareLegacyAlphabetical(entryOf(a), entryOf(b)));
        if (sortDirection == SORT_DIRECTION.DESCENDING) list.reverse();
        return list;
    }
    if (sortLogic == SORT.PROMPT) {
        list.sort((a, b)=>compareLegacyPrompt(entryOf(a), entryOf(b)));
        if (sortDirection == SORT_DIRECTION.DESCENDING) list.reverse();
        return list;
    }
    const primary = primaryCompare(sortLogic, sortDirection, searchQuery);
    if (!primary) {
        if (sortDirection == SORT_DIRECTION.DESCENDING) list.reverse();
        return list;
    }
    list.sort((a, b)=>{
        const first = primary(entryOf(a), entryOf(b));
        if (first) return first;
        return compareTies(entryOf(a), entryOf(b));
    });
    return list;
}

const finiteDiff = (aScore, bScore, sign)=>{
    const diff = (aScore ?? 0) - (bScore ?? 0);
    if (Number.isFinite(diff)) return sign * diff;
    const aFinite = Number.isFinite(aScore);
    const bFinite = Number.isFinite(bScore);
    if (aFinite && !bFinite) return -1;
    if (!aFinite && bFinite) return 1;
    return 0;
};

/**
 * Order lorebook names for a sort that applies to books. Other sorts should
 * keep the stored folder order instead of calling this.
 * `scoreOf` returns a content length for Tokens and a search score for Search.
 * @param {string[]} names
 * @param {{ sortLogic?: string, sortDirection?: string, scoreOf?: ((name:string)=>number)|null }} [options]
 */
export function sortBookNames(names, { sortLogic = SORT.TITLE, sortDirection = SORT_DIRECTION.ASCENDING, scoreOf = null } = {}) {
    const list = [...(names ?? [])];
    const sign = sortDirection == SORT_DIRECTION.DESCENDING ? -1 : 1;
    if (sortLogic == SORT.TITLE || sortLogic == SORT.ALPHABETICAL) {
        list.sort((a, b)=>{
            const primary = sortLogic == SORT.ALPHABETICAL
                ? a.toLowerCase().localeCompare(b.toLowerCase())
                : a.localeCompare(b);
            return (sign * primary) || a.localeCompare(b);
        });
        return list;
    }
    if ((sortLogic == SORT.SEARCH || sortLogic == SORT.TOKENS) && typeof scoreOf == 'function') {
        const direction = sortLogic == SORT.SEARCH ? 1 : sign;
        list.sort((a, b)=>finiteDiff(scoreOf(a), scoreOf(b), direction) || a.localeCompare(b));
        return list;
    }
    return list;
}
