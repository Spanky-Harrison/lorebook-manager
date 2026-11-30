/**
 * Lorebooks that are active for the current chat.
 *
 * SillyTavern collects them in `getSortedEntries` (`public/scripts/world-info.js`)
 * from four loaders:
 * - `getGlobalLore` — `selected_world_info`
 * - `getChatLore` — `chat_metadata.world_info`
 * - `getCharacterLore` — the current character's `data.extensions.world`, plus
 *   `world_info.charLore[].extraBooks` keyed by the avatar filename with its
 *   extension removed (`getCharaFilename`)
 * - `getPersonaLore` — `power_user.persona_description_lorebook`
 *
 * A book that is both global and a character book is still active. The loaders
 * skip the second copy so the entries are not inserted twice; the filter keeps
 * the book.
 *
 * Group chats: `getCharacterLore` reads `characters[this_chid]` only. While a
 * group is open, SillyTavern leaves `this_chid` empty and sets it to one member
 * for the duration of that member's generation (`generateGroupWrapper`). Members
 * in `disabled_members` are not drafted. The filter therefore treats every
 * enabled member's primary and extra books as active for the open group, and
 * also the character SillyTavern currently has selected (so a muted member who
 * was forced to reply is included). It does not mean every member's book is
 * inserted on a single generation — SillyTavern still scans one member at a time.
 */

/** @readonly */
export const ACTIVE_SOURCE = {
    GLOBAL: 'global',
    CHAT: 'chat',
    CHARACTER: 'character',
    CHARACTER_EXTRA: 'characterExtra',
    GROUP_MEMBER: 'groupMember',
    GROUP_MEMBER_EXTRA: 'groupMemberExtra',
    PERSONA: 'persona',
};

/**
 * Avatar filename without its extension, matching `getCharaFilename`.
 * @param {string|null|undefined} avatar
 * @returns {string|null}
 */
export function characterAvatarKey(avatar) {
    if (typeof avatar != 'string' || !avatar) return null;
    return avatar.replace(/\.[^/.]+$/, '') || null;
}

const addBook = (map, name, source)=>{
    if (typeof name != 'string') return;
    const trimmed = name.trim();
    if (!trimmed) return;
    let sources = map.get(trimmed);
    if (!sources) {
        sources = [];
        map.set(trimmed, sources);
    }
    if (!sources.includes(source)) sources.push(source);
};

const extraBooksFor = (charLore, avatarKey)=>{
    if (!avatarKey || !Array.isArray(charLore)) return [];
    const row = charLore.find(entry=>entry && entry.name === avatarKey);
    return Array.isArray(row?.extraBooks) ? row.extraBooks : [];
};

const addCharacterBooks = (map, character, charLore, primarySource, extraSource)=>{
    if (!character || typeof character != 'object') return;
    addBook(map, character.data?.extensions?.world, primarySource);
    const avatarKey = characterAvatarKey(character.avatar);
    for (const book of extraBooksFor(charLore, avatarKey)) addBook(map, book, extraSource);
};

/**
 * @param {object} [context]
 * @param {string[]} [context.globalBooks]
 * @param {string} [context.chatBook]
 * @param {string} [context.personaBook]
 * @param {object|null} [context.character] Character SillyTavern currently has selected (`characters[this_chid]`).
 * @param {object[]} [context.characters]
 * @param {{name:string, extraBooks?:string[]}[]} [context.charLore]
 * @param {{members?:string[], disabled_members?:string[]}|null} [context.group]
 * @returns {{name:string, sources:string[]}[]}
 */
export function collectActiveLorebooks({
    globalBooks = [],
    chatBook = '',
    personaBook = '',
    character = null,
    characters = [],
    charLore = [],
    group = null,
} = {}) {
    const map = new Map();
    for (const name of globalBooks ?? []) addBook(map, name, ACTIVE_SOURCE.GLOBAL);
    addBook(map, chatBook, ACTIVE_SOURCE.CHAT);
    addBook(map, personaBook, ACTIVE_SOURCE.PERSONA);

    const members = Array.isArray(group?.members) ? group.members : null;
    if (members) {
        const disabled = new Set(Array.isArray(group.disabled_members) ? group.disabled_members : []);
        const byAvatar = new Map();
        for (const item of characters ?? []) {
            if (item?.avatar) byAvatar.set(item.avatar, item);
        }
        for (const avatar of members) {
            if (typeof avatar != 'string' || disabled.has(avatar)) continue;
            // A member whose card is not loaded yet still has extra books in charLore.
            const known = byAvatar.get(avatar) ?? { avatar };
            addCharacterBooks(map, known, charLore, ACTIVE_SOURCE.GROUP_MEMBER, ACTIVE_SOURCE.GROUP_MEMBER_EXTRA);
        }
        if (character?.avatar) {
            const avatar = character.avatar;
            const alreadyIncluded = members.includes(avatar) && !disabled.has(avatar);
            if (!alreadyIncluded) {
                const source = members.includes(avatar) ? ACTIVE_SOURCE.GROUP_MEMBER : ACTIVE_SOURCE.CHARACTER;
                const extra = members.includes(avatar) ? ACTIVE_SOURCE.GROUP_MEMBER_EXTRA : ACTIVE_SOURCE.CHARACTER_EXTRA;
                addCharacterBooks(map, character, charLore, source, extra);
            }
        }
    } else {
        addCharacterBooks(map, character, charLore, ACTIVE_SOURCE.CHARACTER, ACTIVE_SOURCE.CHARACTER_EXTRA);
    }

    return [...map].map(([name, sources])=>({ name, sources }));
}

/**
 * @param {{name:string}[]} collected
 * @returns {Set<string>}
 */
export function activeLorebookNames(collected) {
    return new Set((collected ?? []).map(item=>item.name));
}
