/* ========================================================
 *  柚月小手机 (Yuzuki's Little Phone)
 *  世界书选择与注入辅助
 * ======================================================== */

const WORLD_INFO_GET_ENDPOINT = '/api/worldinfo/get';
const WORLDBOOK_APPS = Object.freeze({
    wechat: '微信',
    'phone-sms': '通话 · 手机短信',
    'phone-call': '通话 · 手机通话',
    weibo: '微博',
    x: 'X',
    honey: '蜜语',
    diary: '日记',
    calendar: '日历',
    games: '游戏',
    story: '正文生图',
    wangxiang: '万象 · 任务生成',
    'wangxiang-marketplace': '万象商城 · 商品生成'
});
const SHARED_USAGE = '*';
let cachedCsrfToken = '';
let cachedCsrfTokenAt = 0;

function safeString(value) {
    return String(value ?? '').trim();
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function uniqueStrings(values = []) {
    const seen = new Set();
    const result = [];
    values.forEach((value) => {
        const text = safeString(value);
        if (!text || seen.has(text)) return;
        seen.add(text);
        result.push(text);
    });
    return result;
}

function normalizeSearchText(value) {
    return safeString(value)
        .normalize('NFKC')
        .toLocaleLowerCase('zh-CN')
        .replace(/\s+/g, ' ');
}

function matchSearchFields(remaining, ...fields) {
    for (const field of fields) {
        if (remaining.size === 0) break;
        const text = normalizeSearchText(field);
        for (const token of remaining) {
            if (text.includes(token)) remaining.delete(token);
        }
    }
}

function isTruthyFlag(value) {
    if (value === true || value === 1) return true;
    if (typeof value === 'string') {
        return ['true', '1', 'yes', 'on', 'enabled', 'checked'].includes(value.trim().toLowerCase());
    }
    return false;
}

function isFalsyFlag(value) {
    if (value === false || value === 0) return true;
    if (typeof value === 'string') {
        return ['false', '0', 'no', 'off', 'disabled', 'unchecked'].includes(value.trim().toLowerCase());
    }
    return false;
}

function isWorldEntryEnabled(entry) {
    if (typeof entry === 'string') return true;
    if (!entry || typeof entry !== 'object') return false;

    // SillyTavern world info entries use `disable: true` for the kill switch.
    // Keep aliases for imported/older schemas so closed entries never leak into phone prompts.
    if (isTruthyFlag(entry.disable) || isTruthyFlag(entry.disabled)) return false;
    if (Object.prototype.hasOwnProperty.call(entry, 'enabled') && isFalsyFlag(entry.enabled)) return false;
    if (Object.prototype.hasOwnProperty.call(entry, 'active') && isFalsyFlag(entry.active)) return false;
    return true;
}

function getRawEntries(entries) {
    if (Array.isArray(entries)) return entries;
    if (entries && typeof entries === 'object') return Object.values(entries);
    return [];
}

function hasWorldEntries(entries) {
    return getRawEntries(entries).length > 0;
}

function safeStorageSegment(value) {
    return safeString(value)
        .replace(/[^\w\u4e00-\u9fa5.-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 80);
}

function normalizeEntries(entries, options = {}) {
    const includeDisabled = options.includeDisabled === true;
    return getRawEntries(entries)
        .map((rawEntry, index) => {
            const enabled = isWorldEntryEnabled(rawEntry);
            const entry = typeof rawEntry === 'string' ? { content: rawEntry } : (rawEntry || {});
            return {
                uid: safeString(entry.uid ?? entry.id ?? index) || String(index),
                comment: safeString(entry.comment || entry.name || entry.title || ''),
                content: safeString(entry.content || entry.text || entry.value || ''),
                enabled
            };
        })
        .filter((entry) => entry.content && (includeDisabled || entry.enabled));
}

function normalizeEntrySelectionMap(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value)
        .map(([sourceId, entryIds]) => [safeString(sourceId), uniqueStrings(Array.isArray(entryIds) ? entryIds : [])])
        .filter(([sourceId]) => sourceId));
}

function normalizeWorldInfoData(data) {
    if (!data) return null;
    if (Array.isArray(data)) return { entries: data };
    if (data.entries) return data;
    if (data.data?.entries) return data.data;
    if (data.worldInfo?.entries) return data.worldInfo;
    if (data.worldInfoData?.entries) return data.worldInfoData;
    if (data.world_info?.entries) return data.world_info;
    if (typeof data === 'object') return { entries: data };
    return null;
}

function createWorldBook(name, index = 0, extra = {}) {
    const cleanName = safeString(name);
    return {
        id: `world:${cleanName}`,
        name: cleanName,
        source: 'world',
        sourceLabel: '酒馆世界书',
        legacyIds: [`fallback_${index}`],
        ...extra
    };
}

async function getCsrfToken(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedCsrfToken && now - cachedCsrfTokenAt < 60000) {
        return cachedCsrfToken;
    }

    try {
        const response = await fetch(`/csrf-token?_=${now}`, {
            credentials: 'include',
            cache: 'no-store'
        });
        if (!response.ok) return '';
        const data = await response.json().catch(() => null);
        cachedCsrfToken = safeString(data?.token);
        cachedCsrfTokenAt = now;
        return cachedCsrfToken;
    } catch (_error) {
        return '';
    }
}

async function getJsonHeaders(forceRefresh = false) {
    const headers = {};

    if (!forceRefresh) {
        try {
            if (typeof window.getRequestHeaders === 'function') {
                Object.assign(headers, window.getRequestHeaders() || {});
            }
        } catch (_error) {
            // Fall back to /csrf-token below.
        }
    }

    headers['Content-Type'] = headers['Content-Type'] || headers['content-type'] || 'application/json';
    if (!headers['X-CSRF-Token'] && !headers['x-csrf-token']) {
        const token = await getCsrfToken(forceRefresh);
        if (token) headers['X-CSRF-Token'] = token;
    }
    return headers;
}

function isCsrfError(status, text = '') {
    return [400, 401, 403].includes(Number(status))
        && /csrf|forbidden|invalid token/i.test(String(text || ''));
}

async function fetchJson(url, body = {}, options = {}) {
    const forceRefresh = options.forceRefresh === true;
    const headers = await getJsonHeaders(forceRefresh);

    const response = await fetch(url, {
        method: 'POST',
        headers,
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        const text = await response.text().catch(() => '');
        if (!forceRefresh && isCsrfError(response.status, text)) {
            cachedCsrfToken = '';
            cachedCsrfTokenAt = 0;
            return fetchJson(url, body, { forceRefresh: true });
        }
        throw new Error(`HTTP ${response.status}${text ? `: ${text.slice(0, 160)}` : ''}`);
    }
    return response.json();
}

async function fetchWorldInfoByName(name) {
    const payloads = [
        { name },
        { world: name },
        { file: name },
        { filename: name }
    ];

    for (const body of payloads) {
        try {
            const raw = await fetchJson(WORLD_INFO_GET_ENDPOINT, body);
            const data = normalizeWorldInfoData(raw);
            if (data?.entries && (data.entries !== raw || Array.isArray(raw) || hasWorldEntries(data.entries))) {
                return { ...data, _phoneReadSource: `${WORLD_INFO_GET_ENDPOINT} ${Object.keys(body)[0]}` };
            }
        } catch (error) {
            console.debug('[WorldbookManager] 世界书接口参数尝试失败:', { name, body, error });
        }
    }

    return null;
}

export class WorldbookManager {
    constructor(storage = null) {
        this.storage = storage;
        this._cache = null;
        this._cacheAt = 0;
        this._listPromise = null;
        this._worldReadQueue = Promise.resolve();
        this._selectorRenders = new WeakMap();
        this._worldInfoModulePromise = null;
        this._stContextModulePromise = null;
    }

    _getWorldNamesFromWindow() {
        if (Array.isArray(window.world_names)) return window.world_names;
        if (Array.isArray(window.worldNames)) return window.worldNames;
        return [];
    }

    async _getWorldNamesFromFrontendModule() {
        const worldModule = await this._loadWorldInfoModule();
        if (Array.isArray(worldModule?.world_names)) return worldModule.world_names;
        if (Array.isArray(worldModule?.worldInfo?.world_names)) return worldModule.worldInfo.world_names;
        return [];
    }

    _appendWorldBook(list, uniqueNames, name, index = 0, extra = {}) {
        const cleanName = safeString(name);
        if (!cleanName) return;
        if (uniqueNames.has(cleanName)) {
            const existing = list.find((book) => book.name === cleanName);
            if (existing && Array.isArray(extra.legacyIds)) {
                existing.legacyIds = uniqueStrings([...(existing.legacyIds || []), ...extra.legacyIds]);
            }
            return;
        }
        list.push(createWorldBook(cleanName, index, extra));
        uniqueNames.add(cleanName);
    }

    matchesSelection(source, selectedIds = []) {
        const selected = new Set((selectedIds || []).map(String));
        return selected.has(source?.id)
            || selected.has(source?.name)
            || (source?.legacyIds || []).some((id) => selected.has(id));
    }

    /**
     * 获取酒馆系统中存在的全部世界书列表，不判断是否激活。
     * 首选酒馆真实 world_names，DOM 下拉框只用于补充遗漏。
     */
    async fetchAllAvailableWorldBooks() {
        const allBooks = [];
        const uniqueNames = new Set();

        const worldNames = uniqueStrings([
            ...(await this._getWorldNamesFromFrontendModule()),
            ...this._getWorldNamesFromWindow()
        ]);
        worldNames.forEach((name, index) => {
            this._appendWorldBook(allBooks, uniqueNames, name, index);
        });

        try {
            const selectors = ['#world_info option', '#world_editor_select option'];
            const options = selectors.flatMap((selector) => {
                const found = Array.from(document.querySelectorAll(selector));
                if (found.length > 0) return found;
                return typeof window.$ === 'function' ? window.$(selector).toArray() : [];
            });

            options.forEach((option) => {
                const id = safeString(option?.getAttribute?.('value') ?? option?.value);
                const name = safeString(option?.textContent || option?.innerText || '');
                const isHidden = option?.style?.display === 'none' || option?.hidden === true;
                const isPlaceholder = !id || /^-+$/.test(id) || /pick to edit|选择以编辑/i.test(name);
                if (!name || isHidden || isPlaceholder) return;
                this._appendWorldBook(allBooks, uniqueNames, name, allBooks.length, {
                    legacyIds: [id, `fallback_${allBooks.length}`].filter(Boolean)
                });
            });
        } catch (error) {
            console.warn('[WorldbookManager] 从 DOM 提取全部世界书失败，尝试备用方案...', error);
        }

        return allBooks;
    }

    _getContext() {
        if (typeof window.SillyTavern?.getContext === 'function') {
            return window.SillyTavern.getContext();
        }
        if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
            return SillyTavern.getContext();
        }
        return null;
    }

    _isLobbyMode(context = null) {
        const ctx = context || this._getContext();
        const charName = safeString(ctx?.name2);
        if (/^SillyTavern System$/i.test(charName)) return true;

        const chatId = safeString(ctx?.chatMetadata?.file_name || ctx?.chatId);
        if (chatId) return false;
        if (charName) return false;
        return true;
    }

    _getCharacterScopeKey() {
        const context = this._getContext();
        if (this._isLobbyMode(context)) {
            return 'lobby';
        }
        const characterId = context?.characterId;
        const character = context?.characters?.[characterId];
        const avatar = safeString(character?.avatar || character?.data?.avatar || '');
        const characterName = safeString(character?.name || character?.data?.name || context?.name2 || '');
        if (avatar) {
            return safeStorageSegment(`avatar_${avatar}`);
        }
        const idText = characterId !== undefined && characterId !== null ? safeString(characterId) : '';
        const rawKey = idText
            ? `${idText}_${characterName || 'character'}`
            : characterName;
        return safeStorageSegment(rawKey || 'default_character');
    }

    _getLegacyCharacterScopeKey() {
        const context = this._getContext();
        if (this._isLobbyMode(context)) {
            return 'lobby';
        }
        const characterId = context?.characterId;
        const characterName = safeString(context?.characters?.[characterId]?.name || context?.name2 || '');
        const idText = characterId !== undefined && characterId !== null ? safeString(characterId) : '';
        const rawKey = idText
            ? `${idText}_${characterName || 'character'}`
            : characterName;
        return safeStorageSegment(rawKey || 'default_character');
    }

    async _getContextWithWorldInfo() {
        const candidates = [];
        const stContextModule = await this._loadStContextModule();
        const moduleContext = stContextModule?.getContext?.();
        if (moduleContext) candidates.push(moduleContext);

        const windowContext = this._getContext();
        if (windowContext) candidates.push(windowContext);

        return candidates.find((context) => typeof context?.getWorldInfo === 'function')
            || candidates.find(Boolean)
            || null;
    }

    async _loadStContextModule() {
        try {
            if (!this._stContextModulePromise) {
                this._stContextModulePromise = import('../../../../st-context.js');
            }
            return await this._stContextModulePromise;
        } catch (error) {
            console.warn('[WorldbookManager] 导入 st-context 失败:', error);
            return null;
        }
    }

    async _loadWorldInfoModule() {
        try {
            if (!this._worldInfoModulePromise) {
                this._worldInfoModulePromise = import('/scripts/world-info.js')
                    .catch(() => import('../../../../world-info.js'));
            }
            return await this._worldInfoModulePromise;
        } catch (error) {
            console.warn('[WorldbookManager] 导入 world-info 失败:', error);
            return null;
        }
    }

    _extractWorldInfoModuleData(worldModule) {
        const worldInfo = worldModule?.world_info || window.world_info;
        return normalizeWorldInfoData(
            worldModule?.worldInfoData
            || worldModule?.world_info_data
            || worldInfo?.worldInfoData
            || worldInfo?.world_info
            || worldInfo
        );
    }

    async _refreshWorldInfoCache(name) {
        const worldModule = await this._loadWorldInfoModule();
        if (typeof worldModule?.loadWorldInfo === 'function') {
            await worldModule.loadWorldInfo(name);
            return true;
        }
        const worldInfo = worldModule?.world_info || window.world_info;
        if (typeof worldInfo?.loadWorldInfoData === 'function') {
            await worldInfo.loadWorldInfoData(name);
            return true;
        }

        const context = await this._getContextWithWorldInfo();
        if (typeof context?.loadWorldInfo === 'function') {
            await context.loadWorldInfo(name);
            return true;
        }

        return false;
    }

    async _loadWorldInfoViaFrontendModule(name) {
        try {
            const worldModule = await this._loadWorldInfoModule();
            if (typeof worldModule?.loadWorldInfo === 'function') {
                const loaded = normalizeWorldInfoData(await worldModule.loadWorldInfo(name));
                if (hasWorldEntries(loaded?.entries)) {
                    return { ...loaded, _phoneReadSource: '/scripts/world-info.js loadWorldInfo' };
                }

                const cached = this._extractWorldInfoModuleData(worldModule);
                if (hasWorldEntries(cached?.entries)) {
                    return { ...cached, _phoneReadSource: '/scripts/world-info.js cache after loadWorldInfo' };
                }
            }

            const context = await this._getContextWithWorldInfo();
            if (typeof context?.getWorldInfo === 'function') {
                const direct = normalizeWorldInfoData(await context.getWorldInfo(name));
                if (hasWorldEntries(direct?.entries)) {
                    return { ...direct, _phoneReadSource: 'context.getWorldInfo' };
                }
            }

            await this._refreshWorldInfoCache(name);

            const refreshedContext = await this._getContextWithWorldInfo();
            if (typeof refreshedContext?.getWorldInfo === 'function') {
                const after = normalizeWorldInfoData(await refreshedContext.getWorldInfo(name));
                if (hasWorldEntries(after?.entries)) {
                    return { ...after, _phoneReadSource: 'context.getWorldInfo.afterRefresh' };
                }
            }

            const moduleData = this._extractWorldInfoModuleData(worldModule);
            return hasWorldEntries(moduleData?.entries)
                ? { ...moduleData, _phoneReadSource: 'world-info module cache' }
                : null;
        } catch (error) {
            console.warn('[WorldbookManager] 调用酒馆前端世界书读取失败，尝试接口兜底:', error);
            return null;
        }
    }

    _loadWorldContent(book, isCurrent = () => true) {
        // Share one read queue across selectors, searches and AI requests.
        const read = this._worldReadQueue.then(() => isCurrent() ? this._readWorldContent(book) : null);
        this._worldReadQueue = read.then(() => {}, () => {});
        return read;
    }

    async _readWorldContent(book) {
        const name = safeString(book?.name);
        if (!name) return { ...book, allEntries: [], readFailed: true };

        try {
            // Prefer the endpoint so browsing does not fill SillyTavern's world info cache.
            let data = await fetchWorldInfoByName(name);
            if (!data) {
                data = await this._loadWorldInfoViaFrontendModule(name);
            }
            const allEntries = normalizeEntries(data?.entries, { includeDisabled: true });
            return { ...book, allEntries, readFailed: !data };
        } catch (error) {
            console.warn(`[WorldbookManager] 读取世界书失败: ${name}`, error);
            return { ...book, allEntries: [], readFailed: true };
        }
    }

    async listAvailableWorldbooks(options = {}) {
        const force = options.force === true;
        const now = Date.now();
        if (!force && this._cache && now - this._cacheAt < 5000) {
            return this._cache;
        }
        if (this._listPromise) return this._listPromise;

        const request = this.fetchAllAvailableWorldBooks().then((books) => {
            this._cache = books;
            this._cacheAt = Date.now();
            return books;
        });
        this._listPromise = request;
        try {
            return await request;
        } finally {
            this._listPromise = null;
        }
    }

    getSelectionKey(appKey) {
        return `phone_worldbook_selection_${appKey}_char_${this._getCharacterScopeKey()}`;
    }

    _getUsageKey() {
        return `phone_worldbook_usage_char_${this._getCharacterScopeKey()}`;
    }

    _getLegacyEntryIds(selection, source) {
        return selection.initialized && this.matchesSelection(source, selection.ids)
            ? this._findExplicitEntrySelection(selection, source).ids
            : [];
    }

    _getSourceUsage(source, usage, selections) {
        const entries = new Map();
        for (const [appKey, selection] of selections) {
            for (const id of this._getLegacyEntryIds(selection, source)) {
                if (!entries.has(id)) entries.set(id, []);
                entries.get(id).push(appKey);
            }
        }
        for (const [id, targets] of Object.entries(usage[source.id] || {})) {
            if (Array.isArray(targets)) entries.set(id, targets);
        }
        return entries;
    }

    async _saveSourceUsage(key, source, changes) {
        if (this._getUsageKey() !== key) throw new Error('当前角色卡已切换');
        const usage = this.storage?.get?.(key, {}) || {};
        const entries = { ...usage[source.id], ...Object.fromEntries(changes) };
        await this.storage.set(key, { ...usage, [source.id]: entries });
    }

    getPreviousCharacterSelectionKey(appKey) {
        return `phone_worldbook_selection_${appKey}_char_${this._getLegacyCharacterScopeKey()}`;
    }

    getPreviousChatScopedSelectionKey(appKey) {
        return `chat_worldbook_selection_${appKey}_char_${this._getLegacyCharacterScopeKey()}`;
    }

    getSelection(appKey) {
        return this.getSelectionState(appKey).ids;
    }

    getSelectionState(appKey) {
        const scopedKey = this.getSelectionKey(appKey);
        let raw = this.storage?.get?.(scopedKey, undefined);
        if (raw === undefined || raw === null) {
            raw = this.storage?.get?.(this.getPreviousCharacterSelectionKey(appKey), undefined);
            if (raw !== undefined && raw !== null) this._migrateScopedValue(scopedKey, raw);
        }
        if (raw === undefined || raw === null) {
            raw = this.storage?.get?.(this.getPreviousChatScopedSelectionKey(appKey), undefined);
            if (raw !== undefined && raw !== null) this._migrateScopedValue(scopedKey, raw);
        }
        return this._parseSelectionState(raw);
    }

    _migrateScopedValue(key, value) {
        try {
            const pending = this.storage?.set?.(key, value);
            pending?.catch?.((error) => {
                console.warn(`[WorldbookManager] 迁移角色卡世界书设置失败: ${key}`, error);
            });
        } catch (error) {
            console.warn(`[WorldbookManager] 迁移角色卡世界书设置失败: ${key}`, error);
        }
    }

    _parseSelectionState(raw) {
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            return {
                initialized: raw.initialized === true,
                ids: Array.isArray(raw.ids) ? raw.ids.map(String) : [],
                entryIdsBySource: normalizeEntrySelectionMap(raw.entryIdsBySource || raw.entrySelections)
            };
        }
        if (Array.isArray(raw)) return { initialized: true, ids: raw.map(String), entryIdsBySource: {} };
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return {
                        initialized: parsed.initialized === true,
                        ids: Array.isArray(parsed.ids) ? parsed.ids.map(String) : [],
                        entryIdsBySource: normalizeEntrySelectionMap(parsed.entryIdsBySource || parsed.entrySelections)
                    };
                }
                return {
                    initialized: Array.isArray(parsed),
                    ids: Array.isArray(parsed) ? parsed.map(String) : [],
                    entryIdsBySource: {}
                };
            } catch {
                return { initialized: !!raw, ids: raw ? [raw] : [], entryIdsBySource: {} };
            }
        }
        return { initialized: false, ids: [], entryIdsBySource: {} };
    }

    _getSelectionStorageKeys(appKey) {
        return [this.getSelectionKey(appKey)];
    }

    async _writeSelectionState(appKey, selection) {
        const normalized = {
            initialized: true,
            ids: uniqueStrings(selection?.ids || []),
            entryIdsBySource: normalizeEntrySelectionMap(selection?.entryIdsBySource)
        };
        for (const key of this._getSelectionStorageKeys(appKey)) {
            await this.storage?.set?.(key, normalized);
        }
        return normalized;
    }

    _getSourceSelectionAliases(source) {
        return uniqueStrings([source?.id, source?.name, ...(source?.legacyIds || [])]);
    }

    _findExplicitEntrySelection(selection, source) {
        const map = selection?.entryIdsBySource || {};
        for (const key of this._getSourceSelectionAliases(source)) {
            if (Object.prototype.hasOwnProperty.call(map, key)) {
                return { initialized: true, ids: uniqueStrings(map[key]) };
            }
        }
        return { initialized: false, ids: [] };
    }

    _resolveSourceEntrySelection(selection, source) {
        const allEntries = source?.allEntries ?? normalizeEntries(source?.entries, { includeDisabled: true });
        const availableIds = new Set(allEntries.map((entry) => entry.uid));
        const explicit = this._findExplicitEntrySelection(selection, source);
        const configuredIds = (explicit.initialized ? explicit.ids : [])
            .filter((entryId) => availableIds.has(entryId));
        const configuredSet = new Set(configuredIds);
        const sourceSelected = selection?.initialized === true && this.matchesSelection(source, selection.ids);
        return {
            sourceSelected,
            explicit: explicit.initialized,
            configuredIds,
            selectedIds: sourceSelected ? configuredIds : [],
            selectedEntries: sourceSelected ? allEntries.filter((entry) => configuredSet.has(entry.uid)) : [],
            allEntries
        };
    }

    getSourceEntrySelectionState(appKey, source) {
        return this._resolveSourceEntrySelection(this.getSelectionState(appKey), source);
    }

    async setSelection(appKey, ids = []) {
        const previous = this.getSelectionState(appKey);
        const selection = await this._writeSelectionState(appKey, {
            ids,
            entryIdsBySource: previous.entryIdsBySource
        });
        return selection.ids;
    }

    async setSourceSelected(appKey, source, selected) {
        const previous = this.getSelectionState(appKey);
        const aliases = new Set(this._getSourceSelectionAliases(source));
        const ids = previous.ids.filter((id) => !aliases.has(String(id)));
        const sourceId = safeString(source?.id || source?.name);
        if (selected && sourceId) ids.push(sourceId);
        return this._writeSelectionState(appKey, {
            ids,
            entryIdsBySource: previous.entryIdsBySource
        });
    }

    async setSourceEntrySelection(appKey, source, entryIds = []) {
        const previous = this.getSelectionState(appKey);
        const aliases = this._getSourceSelectionAliases(source);
        const aliasSet = new Set(aliases);
        const sourceId = safeString(source?.id || source?.name);
        const selectedEntryIds = uniqueStrings(entryIds);
        const ids = previous.ids.filter((id) => !aliasSet.has(String(id)));
        if (sourceId && selectedEntryIds.length > 0) ids.push(sourceId);

        const entryIdsBySource = { ...previous.entryIdsBySource };
        aliases.forEach((alias) => { delete entryIdsBySource[alias]; });
        if (sourceId) entryIdsBySource[sourceId] = selectedEntryIds;

        return this._writeSelectionState(appKey, { ids, entryIdsBySource });
    }

    async setEntrySelection(appKey, sourceId, entryIds = []) {
        const source = { id: safeString(sourceId), name: safeString(sourceId) };
        const selection = await this.setSourceEntrySelection(appKey, source, entryIds);
        return selection.ids;
    }

    async renderWorldbookSettings(container) {
        if (!container) return;
        const render = {};
        this._selectorRenders.set(container, render);
        const scopeKey = this._getUsageKey();
        const isCurrent = () => this._selectorRenders.get(container) === render
            && container.isConnected && this._getUsageKey() === scopeKey;
        try {
            const sources = await this.listAvailableWorldbooks();
            if (!isCurrent()) return;

            const apps = Object.entries(WORLDBOOK_APPS);
            const selections = apps.map(([key]) => [key, this.getSelectionState(key)]);
            const readUsage = () => this.storage?.get?.(scopeKey, {}) || {};
            const usage = readUsage();
            const usageBySource = new Map(sources.map((source) => [source, this._getSourceUsage(source, usage, selections)]));
            const configuredBooks = new Set(sources.filter((source) =>
                [...usageBySource.get(source).values()].some((targets) => targets.length > 0)));
            const countUsage = (source, appKey) => {
                let shared = 0;
                let dedicated = 0;
                const targets = new Set();
                for (const keys of usageBySource.get(source).values()) {
                    if (keys.includes(SHARED_USAGE)) {
                        shared += 1;
                    } else if (appKey ? keys.includes(appKey) : keys.length > 0) {
                        dedicated += 1;
                        for (const key of keys) targets.add(key);
                    }
                }
                return { shared, dedicated, targets };
            };
            const describeUsage = (counts) => {
                const { shared, dedicated, targets } = counts;
                const target = targets.size === 1 ? WORLDBOOK_APPS[[...targets][0]] : '';
                const labels = [];
                if (shared) labels.push(`${shared} 条共享`);
                if (dedicated) labels.push(`${dedicated} 条${target ? `仅 ${target}` : '指定 App'}`);
                return labels.join(' · ') || '未分配条目';
            };
            const displaySources = [...sources].sort((a, b) =>
                Number(configuredBooks.has(b)) - Number(configuredBooks.has(a))
                || a.name.localeCompare(b.name, 'zh-Hans-CN'));
            const savedQuery = safeString(container.dataset.phoneWorldbookSearchQuery);
            const sourceRows = displaySources.map((source) => `
                <div class="phone-worldbook-source-row phone-worldbook-route-book" role="button" tabindex="0">
                    <span class="phone-worldbook-source-copy">
                        <span class="phone-worldbook-source-name">${escapeHtml(source.name)}</span>
                        <span class="phone-worldbook-source-meta"></span>
                    </span>
                    <span class="phone-worldbook-source-actions">
                        <button class="phone-worldbook-source-select-all" type="button">全选</button>
                        <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
                    </span>
                </div>
            `).join('');
            container.innerHTML = `
                <div class="phone-worldbook-settings-controls">
                    <div class="phone-worldbook-filter-select">
                        <select class="phone-worldbook-app-filter" aria-label="世界书查看范围">
                            <option value="">全部世界书</option>
                            ${apps.map(([key, name]) => `<option value="${key}">${name}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="phone-worldbook-search phone-worldbook-book-search" role="search">
                    <i class="fa-solid fa-magnifying-glass phone-worldbook-search-icon" aria-hidden="true"></i>
                    <input class="phone-worldbook-search-input" type="search" value="${escapeHtml(savedQuery)}" placeholder="搜索世界书名称" aria-label="搜索世界书名称" autocomplete="off" spellcheck="false">
                    <button class="phone-worldbook-search-clear" type="button" title="清除搜索" aria-label="清除搜索" ${savedQuery ? '' : 'hidden'}>
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                    <button class="phone-worldbook-full-search" type="button" disabled>搜全文</button>
                </div>
                <div class="phone-worldbook-search-result" aria-live="polite" ${savedQuery ? '' : 'hidden'}></div>
                <div class="phone-worldbook-source-list">${sourceRows}</div>
            `;

            const appFilter = container.querySelector('.phone-worldbook-app-filter');
            const searchInput = container.querySelector('.phone-worldbook-search-input');
            const searchClear = container.querySelector('.phone-worldbook-search-clear');
            const searchResult = container.querySelector('.phone-worldbook-search-result');
            const fullSearchButton = container.querySelector('.phone-worldbook-full-search');
            const sourceRowsElements = Array.from(container.querySelectorAll('.phone-worldbook-source-row'));
            const rowsBySource = new Map(displaySources.map((source, index) => [source, sourceRowsElements[index]]));
            const bodyMatches = new Set();
            const getTokens = () => normalizeSearchText(searchInput.value).split(' ').filter(Boolean);
            const getNameMatches = (source, tokens) => {
                const remaining = new Set(tokens);
                matchSearchFields(remaining, source.name, source.sourceLabel);
                return remaining;
            };
            const updateRows = (tokens) => {
                let visibleCount = 0;
                for (const [source, row] of rowsBySource) {
                    const counts = countUsage(source, appFilter.value);
                    const assigned = counts.shared + counts.dedicated > 0;
                    row.classList.toggle('is-selected', assigned);
                    row.querySelector('.phone-worldbook-source-meta').textContent = describeUsage(counts);
                    row.hidden = Boolean(appFilter.value && !assigned)
                        || (!bodyMatches.has(source) && getNameMatches(source, tokens).size > 0);
                    if (!row.hidden) visibleCount += 1;
                }
                return visibleCount;
            };
            const reportSearch = (message) => {
                searchResult.hidden = !message;
                searchResult.textContent = message;
            };
            let searchRun = 0;
            const applyNameSearch = () => {
                searchRun += 1;
                const query = safeString(searchInput?.value);
                const tokens = getTokens();
                fullSearchButton.disabled = tokens.length === 0;
                bodyMatches.clear();
                const visibleCount = updateRows(tokens);
                container.dataset.phoneWorldbookSearchQuery = query;
                searchClear.hidden = !query;
                if (!sources.length) reportSearch('未读取到酒馆世界书目录。');
                else if (query) reportSearch(`书名匹配 ${visibleCount} 本`);
                else reportSearch(appFilter.value && !visibleCount ? '这个 App 尚未分配世界书条目。' : '');
            };
            const searchFullText = async () => {
                if (fullSearchButton.disabled) return;
                applyNameSearch();
                const tokens = getTokens();
                const run = searchRun;
                const isSearching = () => isCurrent() && run === searchRun;
                fullSearchButton.disabled = true;
                reportSearch('正在逐本搜索全文…');
                let failedCount = 0;
                for (const source of displaySources) {
                    if (appFilter.value) {
                        const counts = countUsage(source, appFilter.value);
                        if (counts.shared + counts.dedicated === 0) continue;
                    }
                    const remaining = getNameMatches(source, tokens);
                    if (remaining.size === 0) continue;
                    const loaded = await this._loadWorldContent(source, isSearching);
                    if (!loaded || !isSearching()) return;
                    if (loaded.readFailed) failedCount += 1;
                    for (const entry of loaded.allEntries) {
                        matchSearchFields(remaining, entry.comment, entry.content);
                        if (remaining.size === 0) break;
                    }
                    if (remaining.size === 0) bodyMatches.add(source);
                }
                const visibleCount = updateRows(tokens);
                const failed = failedCount ? `，${failedCount} 本未能读取` : '';
                reportSearch(`找到 ${visibleCount} 本世界书${failed}`);
                fullSearchButton.disabled = false;
            };
            const clearSearch = () => {
                searchInput.value = '';
                applyNameSearch();
                searchInput.focus();
            };
            searchInput.addEventListener('input', applyNameSearch);
            searchInput.addEventListener('keydown', (event) => {
                if (event.isComposing || event.keyCode === 229) return;
                if (event.key === 'Enter') {
                    event.preventDefault();
                    searchFullText();
                }
                if (event.key === 'Escape' && searchInput.value) {
                    event.stopPropagation();
                    clearSearch();
                }
            });
            searchClear.addEventListener('click', clearSearch);
            fullSearchButton.addEventListener('click', searchFullText);
            appFilter.addEventListener('change', applyNameSearch);
            applyNameSearch();

            for (const [source, row] of rowsBySource) {
                const openEntries = async () => {
                    if (!isCurrent()) return;
                    row.disabled = true;
                    const meta = row.querySelector('.phone-worldbook-source-meta');
                    meta.textContent = '正在读取条目…';
                    try {
                        const host = container.closest('.settings-app');
                        await this.openEntryUsageDialog(host, source, scopeKey, usageBySource.get(source), isCurrent, appFilter.value);
                    } catch (error) {
                        reportSearch('世界书读取失败，请稍后重试。');
                        console.warn('[WorldbookManager] 打开条目设置失败:', error);
                    } finally {
                        if (isCurrent()) {
                            usageBySource.set(source, this._getSourceUsage(source, readUsage(), selections));
                            updateRows(getTokens());
                            row.disabled = false;
                        }
                    }
                };
                row.addEventListener('click', (event) => {
                    if (event.target.closest('.phone-worldbook-source-select-all')) return;
                    openEntries();
                });
                row.addEventListener('keydown', (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openEntries();
                    }
                });
                row.querySelector('.phone-worldbook-source-select-all')?.addEventListener('click', (event) => {
                    event.stopPropagation();
                    this.openSourceAppDialog(container.closest('.settings-app'), source, scopeKey, usageBySource.get(source), isCurrent)
                        .then(() => {
                            if (!isCurrent()) return;
                            usageBySource.set(source, this._getSourceUsage(source, readUsage(), selections));
                            updateRows(getTokens());
                        });
                });
            }
        } catch (error) {
            if (!isCurrent()) return;
            console.warn(`[WorldbookManager] 世界书列表渲染失败:`, error);
            container.innerHTML = '<div class="phone-worldbook-status is-error">世界书读取失败，请稍后重试。</div>';
        }
    }

    async openSourceAppDialog(host, source, scopeKey, usage, isCurrent) {
        const loaded = await this._loadWorldContent(source, isCurrent);
        if (!loaded || !isCurrent()) return;
        const apps = Object.entries(WORLDBOOK_APPS);
        const modal = document.createElement('div');
        modal.className = 'phone-worldbook-entry-modal';
        modal.innerHTML = `
            <button class="phone-worldbook-entry-backdrop" type="button" data-action="cancel" aria-label="关闭"></button>
            <section class="phone-worldbook-entry-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(source.name)}应用范围">
                <header class="phone-worldbook-entry-head"><div class="phone-worldbook-entry-heading"><h3>${escapeHtml(source.name)}</h3><span class="phone-worldbook-entry-count">整本世界书</span></div><button class="phone-worldbook-entry-close" type="button" data-action="cancel" aria-label="关闭">×</button></header>
                <div class="phone-worldbook-source-app-dialog-copy">选择这本世界书要应用到哪些 App</div>
                <fieldset class="phone-worldbook-source-apps" aria-label="${escapeHtml(source.name)}的使用范围">
                    <label class="phone-worldbook-source-app-all"><input type="checkbox" class="phone-worldbook-source-app-select-all"> 全部 App</label>
                    ${apps.map(([key, name]) => `<label><input type="checkbox" class="phone-worldbook-source-app-choice" value="${key}"> ${name}</label>`).join('')}
                </fieldset>
                <footer class="phone-worldbook-entry-actions"><button type="button" class="phone-worldbook-entry-cancel" data-action="cancel">取消</button><button type="button" class="phone-worldbook-entry-confirm" data-action="confirm">保存</button></footer>
            </section>`;
        host.appendChild(modal);
        const all = modal.querySelector('.phone-worldbook-source-app-select-all');
        const choices = [...modal.querySelectorAll('.phone-worldbook-source-app-choice')];
        const entryTargets = loaded.allEntries.map((entry) => usage.get(entry.uid) || []);
        const allEntriesShared = entryTargets.length > 0 && entryTargets.every((targets) => targets.includes(SHARED_USAGE));
        const current = new Set(apps.map(([key]) => key));
        if (!allEntriesShared) {
            current.clear();
            for (const [key] of apps) {
                if (entryTargets.length > 0 && entryTargets.every((targets) => targets.includes(key))) current.add(key);
            }
        }
        choices.forEach((choice) => { choice.checked = current.has(choice.value); });
        const sync = () => { const count = choices.filter((choice) => choice.checked).length; all.checked = count === choices.length; all.indeterminate = count > 0 && count < choices.length; };
        all.addEventListener('change', () => { choices.forEach((choice) => { choice.checked = all.checked; }); sync(); });
        choices.forEach((choice) => choice.addEventListener('change', sync));
        sync();
        return new Promise((resolve) => {
            const close = () => { modal.remove(); resolve(); };
            modal.querySelectorAll('[data-action="cancel"]').forEach((button) => button.addEventListener('click', close));
            modal.querySelector('[data-action="confirm"]').addEventListener('click', async () => {
                const targets = all.checked ? [SHARED_USAGE] : choices.filter((choice) => choice.checked).map((choice) => choice.value);
                const changes = loaded.allEntries.map((entry) => [entry.uid, targets]);
                try { if (changes.length) await this._saveSourceUsage(scopeKey, source, changes); close(); }
                catch (error) { console.warn('[WorldbookManager] 保存整本世界书范围失败:', error); }
            });
        });
    }

    async openEntryUsageDialog(host, source, scopeKey, usage, isCurrent, appKey) {
        if (!host) return;
        const request = {};
        this._entryDialogRequest = request;
        const isActive = () => this._entryDialogRequest === request && isCurrent();
        host.querySelector('.phone-worldbook-entry-modal')?._phoneWorldbookClose?.();

        const loaded = await this._loadWorldContent(source, isActive);
        if (!loaded || !isActive()) return;
        const entries = loaded.allEntries;
        const apps = Object.entries(WORLDBOOK_APPS);
        const modal = document.createElement('div');
        modal.className = 'phone-worldbook-entry-modal';
        modal.innerHTML = `
            <button class="phone-worldbook-entry-backdrop" type="button" data-action="cancel" tabindex="-1" aria-label="关闭条目设置"></button>
            <section class="phone-worldbook-entry-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(source.name)} 的使用范围">
                <header class="phone-worldbook-entry-head">
                    <div class="phone-worldbook-entry-heading">
                        <h3>${escapeHtml(source.name)}</h3>
                        <span class="phone-worldbook-entry-count" aria-live="polite"></span>
                    </div>
                    <button class="phone-worldbook-entry-close" type="button" data-action="cancel" aria-label="关闭">×</button>
                </header>
                <div class="phone-worldbook-entry-search-wrap">
                    <div class="phone-worldbook-search phone-worldbook-entry-search" role="search">
                        <i class="fa-solid fa-magnifying-glass phone-worldbook-search-icon" aria-hidden="true"></i>
                        <input class="phone-worldbook-search-input" type="search" placeholder="搜索条目名称或内容" aria-label="搜索条目名称或内容" autocomplete="off">
                        <button class="phone-worldbook-search-clear" type="button" aria-label="清除搜索" hidden>×</button>
                    </div>
                    <div class="phone-worldbook-search-result" aria-live="polite" hidden></div>
                    ${appKey ? `<label class="phone-worldbook-entry-app-filter"><input type="checkbox" checked> 只看 ${WORLDBOOK_APPS[appKey]} 使用的条目</label>` : ''}
                </div>
                <div class="phone-worldbook-entry-list">
                    ${entries.length ? entries.map((entry, index) => {
                        const targets = usage.get(entry.uid) || [];
                        const shared = targets.includes(SHARED_USAGE);
                        const title = entry.comment || `条目 ${index + 1}`;
                        const preview = entry.content.length > 100 ? `${entry.content.slice(0, 100)}…` : entry.content;
                        return `
                            <details class="phone-worldbook-entry-row phone-worldbook-route-entry">
                                <summary class="phone-worldbook-entry-summary">
                                    <span class="phone-worldbook-entry-title">${escapeHtml(title)}</span>
                                    <span class="phone-worldbook-entry-selection-status" aria-live="polite"></span>
                                    <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
                                </summary>
                                <div class="phone-worldbook-entry-preview">${escapeHtml(preview)}</div>
                                <fieldset class="phone-worldbook-entry-apps" aria-label="${escapeHtml(title)}的使用范围">
                                    <label class="phone-worldbook-entry-all">
                                        <input class="phone-worldbook-entry-select-all-input" type="checkbox"> 全部 App
                                    </label>
                                    ${apps.map(([key, name]) => `
                                        <label><input class="phone-worldbook-entry-choice" type="checkbox" value="${key}" ${shared || targets.includes(key) ? 'checked' : ''}> ${name}</label>
                                    `).join('')}
                                </fieldset>
                            </details>
                        `;
                    }).join('') : `<div class="phone-worldbook-status">${loaded.readFailed ? '世界书读取失败，请稍后重试。' : '这本世界书没有可选择的条目。'}</div>`}
                </div>
                <footer class="phone-worldbook-entry-actions">
                    <button type="button" class="phone-worldbook-entry-cancel" data-action="cancel">取消</button>
                    <button type="button" class="phone-worldbook-entry-confirm" data-action="confirm" ${entries.length ? '' : 'disabled'}>保存</button>
                </footer>
            </section>
        `;
        host.appendChild(modal);

        return new Promise((resolve) => {
            const rows = Array.from(modal.querySelectorAll('.phone-worldbook-entry-row'));
            const count = modal.querySelector('.phone-worldbook-entry-count');
            const input = modal.querySelector('.phone-worldbook-search-input');
            const clear = modal.querySelector('.phone-worldbook-search-clear');
            const result = modal.querySelector('.phone-worldbook-search-result');
            const appOnly = modal.querySelector('.phone-worldbook-entry-app-filter input');
            const confirm = modal.querySelector('[data-action="confirm"]');
            const cancelButtons = modal.querySelectorAll('[data-action="cancel"]');
            const close = () => {
                modal.remove();
                resolve();
            };
            modal._phoneWorldbookClose = close;

            const entryControls = rows.map((row, index) => {
                const fieldset = row.querySelector('.phone-worldbook-entry-apps');
                const selectAll = fieldset.querySelector('.phone-worldbook-entry-select-all-input');
                const choices = [...fieldset.querySelectorAll('.phone-worldbook-entry-choice')];
                const status = row.querySelector('.phone-worldbook-entry-selection-status');
                const syncSelectAll = () => {
                    const selectedCount = choices.filter((choice) => choice.checked).length;
                    selectAll.checked = selectedCount === choices.length;
                    selectAll.indeterminate = !selectAll.checked && selectedCount > 0;
                    let label = '无使用';
                    if (selectAll.checked) label = '全选';
                    else if (selectedCount === 1) label = '单选';
                    else if (selectedCount > 1) label = '多选';
                    status.textContent = label;
                };
                fieldset.addEventListener('change', (event) => {
                    if (event.target === selectAll) {
                        for (const choice of choices) choice.checked = selectAll.checked;
                    }
                    syncSelectAll();
                });
                syncSelectAll();
                return { id: entries[index].uid, fieldset, selectAll, choices };
            });
            const applyEntrySearch = () => {
                const tokens = normalizeSearchText(input.value).split(' ').filter(Boolean);
                let visibleCount = 0;
                rows.forEach((row, index) => {
                    const entry = entries[index];
                    const remaining = new Set(tokens);
                    matchSearchFields(remaining, entry.comment || `条目 ${index + 1}`, entry.content);
                    const targets = usage.get(entry.uid) || [];
                    const appliesToApp = !appOnly?.checked || targets.includes(SHARED_USAGE) || targets.includes(appKey);
                    const matches = remaining.size === 0 && appliesToApp;
                    row.hidden = !matches;
                    if (matches) visibleCount += 1;
                });
                clear.hidden = tokens.length === 0;
                result.hidden = clear.hidden && !appOnly?.checked;
                result.textContent = `找到 ${visibleCount} 条条目`;
            };
            const clearSearch = () => {
                input.value = '';
                applyEntrySearch();
                input.focus();
            };
            input.addEventListener('input', applyEntrySearch);
            appOnly?.addEventListener('change', applyEntrySearch);
            clear.addEventListener('click', clearSearch);
            modal.addEventListener('keydown', (event) => {
                if (event.key !== 'Escape' || event.isComposing || (confirm.disabled && entries.length)) return;
                event.stopPropagation();
                if (event.target === input && input.value) clearSearch();
                else close();
            });
            cancelButtons.forEach((button) => button.addEventListener('click', close));
            count.textContent = `${entries.length} 条条目`;
            confirm.addEventListener('click', async () => {
                if (!isActive()) return close();
                const changes = [];
                for (const { id, selectAll, choices } of entryControls) {
                    const targets = selectAll.checked ? [SHARED_USAGE] : choices.filter((choice) => choice.checked).map((choice) => choice.value);
                    const previous = usage.get(id) || [];
                    if (targets.length !== previous.length || !targets.every((key) => previous.includes(key))) {
                        changes.push([id, targets]);
                    }
                }

                confirm.disabled = true;
                cancelButtons.forEach((button) => { button.disabled = true; });
                entryControls.forEach(({ fieldset }) => { fieldset.disabled = true; });
                try {
                    if (changes.length) await this._saveSourceUsage(scopeKey, source, changes);
                    close();
                } catch (error) {
                    console.warn('[WorldbookManager] 保存世界书条目范围失败:', error);
                    count.textContent = '保存失败，请重试。';
                    confirm.disabled = false;
                    cancelButtons.forEach((button) => { button.disabled = false; });
                    entryControls.forEach(({ fieldset }) => { fieldset.disabled = false; });
                }
            });
            applyEntrySearch();
            modal.querySelector('.phone-worldbook-entry-close').focus();
        });
    }

    async _buildWorldbookParts(appKey, options) {
        const scopeKey = this._getUsageKey();
        const isCurrent = () => this._getUsageKey() === scopeKey;
        const selection = this.getSelectionState(appKey);
        const usage = this.storage?.get?.(scopeKey, {}) || {};
        if ((!selection.initialized || selection.ids.length === 0) && Object.keys(usage).length === 0) return [];
        const sources = await this.listAvailableWorldbooks(options);
        const selectedSources = [];
        for (const source of sources) {
            const ids = new Set(this._getLegacyEntryIds(selection, source));
            for (const [id, targets] of Object.entries(usage[source.id] || {})) {
                if (!Array.isArray(targets)) continue;
                if (targets.includes(appKey) || (Object.hasOwn(WORLDBOOK_APPS, appKey) && targets.includes(SHARED_USAGE))) {
                    ids.add(id);
                } else {
                    ids.delete(id);
                }
            }
            if (ids.size > 0) selectedSources.push({ source, ids });
        }
        if (selectedSources.length === 0 || !isCurrent()) return [];

        const substituteParams = await this._resolveMacroSubstituter();
        const parts = [];
        for (const { source, ids } of selectedSources) {
            const loaded = await this._loadWorldContent(source, isCurrent);
            if (!loaded || !isCurrent()) return [];
            const entries = loaded.allEntries ?? normalizeEntries(loaded.entries, { includeDisabled: true });
            for (const entry of entries) {
                if (!ids.delete(entry.uid)) continue;
                parts.push(this._substituteWorldbookContent(entry.content, substituteParams));
            }
        }
        return parts;
    }

    async _resolveMacroSubstituter() {
        try {
            const windowContext = this._getContext();
            if (typeof windowContext?.substituteParams === 'function') {
                return windowContext.substituteParams.bind(windowContext);
            }

            const stContextModule = await this._loadStContextModule();
            const moduleContext = stContextModule?.getContext?.();
            if (typeof moduleContext?.substituteParams === 'function') {
                return moduleContext.substituteParams.bind(moduleContext);
            }
        } catch (error) {
            console.warn('[WorldbookManager] 获取酒馆宏变量接口失败，将保留世界书原文:', error);
        }
        return null;
    }

    _substituteWorldbookContent(content, substituteParams) {
        const rawContent = String(content ?? '');
        if (!rawContent || typeof substituteParams !== 'function') return rawContent;

        try {
            const substituted = substituteParams(rawContent);
            return substituted === undefined || substituted === null
                ? rawContent
                : String(substituted);
        } catch (error) {
            console.warn('[WorldbookManager] 世界书宏变量替换失败，将保留条目原文:', error);
            return rawContent;
        }
    }

    async buildWorldbookMessages(appKey, options = {}) {
        const parts = await this._buildWorldbookParts(appKey, options);
        return parts.map((content) => ({
            role: 'system',
            content,
            name: 'SYSTEM (世界书)',
            isPhoneMessage: true
        }));
    }

    async appendWorldbookMessages(messages, appKey, options = {}) {
        if (!Array.isArray(messages)) {
            throw new TypeError('世界书注入目标必须是消息数组');
        }
        const worldbookMessages = await this.buildWorldbookMessages(appKey, options);
        for (const message of worldbookMessages) messages.push(message);
        return worldbookMessages;
    }

    async buildWorldbookMessage(appKey, options = {}) {
        const parts = (await this._buildWorldbookParts(appKey, options)).filter(Boolean);
        if (parts.length === 0) return null;

        return {
            role: 'system',
            content: parts.join('\n\n'),
            name: 'SYSTEM (世界书)',
            isPhoneMessage: true
        };
    }
}
