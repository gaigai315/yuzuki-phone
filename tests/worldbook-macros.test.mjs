import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { WorldbookManager } from '../config/worldbook-manager.js';

const worldbookSource = fs.readFileSync(new URL('../config/worldbook-manager.js', import.meta.url), 'utf8');
const phoneCssSource = fs.readFileSync(new URL('../phone.css', import.meta.url), 'utf8');

function createManager(entries, substituteParams) {
    const manager = new WorldbookManager();
    manager._getContext = () => ({ substituteParams });
    manager.fetchAllAvailableWorldBooks = async () => [{ id: 'world:测试', name: '测试' }];
    manager._readWorldContent = async (source) => ({ ...source, entries });
    manager.getSelectionState = () => ({
        initialized: true,
        ids: ['world:测试'],
        entryIdsBySource: { 'world:测试': entries.map((_, index) => String(index)) }
    });
    return manager;
}

test('worldbook messages use the SillyTavern macro substitution interface', async () => {
    const calls = [];
    const manager = createManager([
        { content: '{{user}}正在联系{{char}}，状态是{{getvar::mood}}。' },
        { content: '扩展变量：{{customMacro}}' },
    ], (content) => {
        calls.push(content);
        return content
            .replaceAll('{{user}}', '测试用户')
            .replaceAll('{{char}}', '测试角色')
            .replaceAll('{{getvar::mood}}', '开心')
            .replaceAll('{{customMacro}}', '已注册');
    });

    const messages = await manager.buildWorldbookMessages('wechat');

    assert.deepEqual(messages.map((message) => message.content), [
        '测试用户正在联系测试角色，状态是开心。',
        '扩展变量：已注册',
    ]);
    assert.equal(calls.length, 2);
});

test('combined worldbook message substitutes every selected entry before joining', async () => {
    const manager = createManager([
        { content: '用户={{user}}' },
        { content: '角色={{char}}' },
    ], (content) => content
        .replaceAll('{{user}}', '用户甲')
        .replaceAll('{{char}}', '角色乙'));

    const message = await manager.buildWorldbookMessage('calendar');

    assert.equal(message.content, '用户=用户甲\n\n角色=角色乙');
});

test('worldbook macro substitution failures preserve the original entry', async () => {
    const previousWarn = console.warn;
    console.warn = () => {};
    try {
        const manager = createManager([
            { content: '保留{{brokenMacro}}原文' },
        ], () => {
            throw new Error('macro failure');
        });

        const messages = await manager.buildWorldbookMessages('games');

        assert.equal(messages[0].content, '保留{{brokenMacro}}原文');
    } finally {
        console.warn = previousWarn;
    }
});

test('shared worldbook entry dialog searches titles and full content', () => {
    assert.match(worldbookSource, /placeholder="搜索条目名称或内容"/);
    assert.match(worldbookSource, /matchSearchFields\(remaining, entry\.comment \|\| `条目 \$\{index \+ 1\}`, entry\.content\)/);
    assert.match(worldbookSource, /row\.hidden = !matches/);
    assert.match(worldbookSource, /找到 \$\{visibleCount\} 条条目/);
    assert.match(phoneCssSource, /\.phone-worldbook-entry-row\[hidden\]/);
    assert.match(phoneCssSource, /\.phone-worldbook-entry-search-wrap/);
});

test('the worldbook catalogue shares in-flight reads and only caches book names', async () => {
    const manager = new WorldbookManager();
    const books = [{ id: 'world:目录', name: '目录' }];
    let catalogueReads = 0;
    manager.fetchAllAvailableWorldBooks = async () => {
        catalogueReads += 1;
        return books;
    };
    manager._readWorldContent = () => assert.fail('Listing must not read book content');
    assert.deepEqual(await Promise.all([
        manager.listAvailableWorldbooks(),
        manager.listAvailableWorldbooks({ force: true }),
    ]), [books, books]);
    assert.deepEqual(await manager.listAvailableWorldbooks(), books);
    assert.equal(catalogueReads, 1);
    await manager.listAvailableWorldbooks({ force: true });
    assert.equal(catalogueReads, 2);
    assert.doesNotMatch(worldbookSource, /世界书读取结果/);
});

test('concurrent injection and book browsing read one book at a time', async () => {
    const { manager } = createScopedManager();
    manager._getContext = () => ({ substituteParams: (text) => text });
    const first = { id: 'world:A', name: 'A', legacyIds: ['fallback_0'] };
    const second = { id: 'world:B', name: 'B' };
    const unselected = { id: 'world:C', name: 'C' };
    const browserBook = { id: 'world:D', name: 'D' };
    manager.fetchAllAvailableWorldBooks = async () => [first, second, unselected, browserBook];
    await manager._writeSelectionState('wechat', {
        ids: ['fallback_0', 'B'],
        entryIdsBySource: { fallback_0: ['2', '1', 'deleted'], 'world:B': ['1'] },
    });
    const reads = [];
    let active = 0;
    let peak = 0;
    let openFirstRead;
    const start = new Promise((resolve) => { openFirstRead = resolve; });
    let releaseFirstRead;
    const firstReadGate = new Promise((resolve) => { releaseFirstRead = resolve; });
    manager._readWorldContent = async (book) => {
        reads.push(book.name);
        active += 1;
        peak = Math.max(peak, active);
        if (book === first) {
            openFirstRead();
            await firstReadGate;
        }
        await new Promise((resolve) => setImmediate(resolve));
        active -= 1;
        return { ...book, allEntries: [
            { uid: '1', content: `${book.name}1`, enabled: false },
            { uid: '2', content: `${book.name}2`, enabled: true },
            { uid: '3', content: `${book.name}3`, enabled: true },
        ] };
    };
    const injection = manager.buildWorldbookMessages('wechat');
    await start;
    const browsing = manager._loadWorldContent(browserBook);
    const staleSearch = manager._loadWorldContent(unselected, () => false);
    releaseFirstRead();

    const [messages, browsed, staleResult] = await Promise.all([injection, browsing, staleSearch]);
    assert.equal(peak, 1);
    assert.deepEqual(reads, ['A', 'D', 'B']);
    assert.deepEqual(messages.map(({ content }) => content), ['A1', 'A2', 'B1']);
    assert.equal(browsed.name, 'D');
    assert.equal(staleResult, null);
});

function createScopedManager(initialValues = {}) {
    const values = new Map(Object.entries(initialValues));
    const writes = [];
    const manager = new WorldbookManager({
        get: (key, fallback) => values.has(key) ? values.get(key) : fallback,
        async set(key, value) {
            writes.push([key, value]);
            values.set(key, value);
        },
    });
    return { manager, values, writes };
}

test('one book can share three entries, route another to selected apps, and remove a legacy entry', async () => {
    const { manager, values } = createScopedManager();
    let context = { name2: '角色甲', characters: [], substituteParams: (text) => text };
    manager._getContext = () => context;
    const book = { id: 'world:背景', name: '背景', legacyIds: ['fallback_0'] };
    manager.fetchAllAvailableWorldBooks = async () => [book];
    const reads = [];
    const allEntries = ['1', '2', '3', '4', '5', '6'].map((uid) => ({ uid, content: uid }));
    manager._readWorldContent = async (source) => {
        reads.push(source.id);
        return { ...source, allEntries };
    };
    await manager._writeSelectionState('wechat', {
        ids: ['fallback_0'], entryIdsBySource: { fallback_0: ['4', '5'] },
    });
    await manager._writeSelectionState('x', {
        ids: ['背景'], entryIdsBySource: { 背景: ['5', '6'] },
    });
    const getMessages = async (app) => (await manager.buildWorldbookMessages(app)).map(({ content }) => content);
    assert.deepEqual(await getMessages('wechat'), ['4', '5']);
    assert.deepEqual(await getMessages('weibo'), []);

    const scope = manager._getUsageKey();
    await manager._saveSourceUsage(scope, book, [
        ['1', ['*']], ['2', ['*']], ['3', ['*']],
        ['4', ['wechat', 'wangxiang-marketplace']], ['5', []],
    ]);
    assert.deepEqual(await getMessages('wechat'), ['1', '2', '3', '4']);
    assert.deepEqual(await getMessages('wangxiang-marketplace'), ['1', '2', '3', '4']);
    assert.deepEqual(await getMessages('wangxiang'), ['1', '2', '3']);
    assert.deepEqual(await getMessages('x'), ['1', '2', '3', '6']);
    for (const app of ['weibo', 'diary', 'calendar', 'games', 'story']) {
        assert.deepEqual(await getMessages(app), ['1', '2', '3']);
    }
    assert.deepEqual(await getMessages('honey'), ['1', '2', '3']);
    const readsBeforeUnassigned = reads.length;
    assert.deepEqual(await getMessages('unregistered'), []);
    assert.equal(reads.length, readsBeforeUnassigned);

    context = { ...context, name2: '角色乙' };
    assert.deepEqual(await getMessages('x'), []);
    await assert.rejects(manager._saveSourceUsage(scope, book, [['1', []]]), /角色卡已切换/);
    assert.deepEqual(values.get(scope)[book.id]['1'], ['*']);
});

test('worldbook selections are shared across chats and personas for the same character card', async () => {
    const { manager, writes } = createScopedManager();
    let context = {
        characterId: 3,
        name1: '用户甲',
        name2: '角色甲',
        chatId: 'chat-a',
        characters: [{}, {}, {}, { name: '角色甲', avatar: 'character-a.png' }],
    };
    manager._getContext = () => context;

    await manager.setSelection('story', ['world:剧情书']);
    const firstKey = manager.getSelectionKey('story');

    context = {
        characterId: 8,
        name1: '用户乙',
        name2: '角色改名后',
        chatId: 'chat-b',
        characters: Array.from({ length: 9 }, (_, index) => index === 8
            ? { name: '角色改名后', avatar: 'character-a.png' }
            : {}),
    };

    assert.equal(manager.getSelectionKey('story'), firstKey);
    assert.deepEqual(manager.getSelection('story'), ['world:剧情书']);
    assert.deepEqual(writes.map(([key]) => key), [firstKey]);
});

test('worldbook selections stay isolated by app and character card without global fallback leakage', async () => {
    const { manager, values, writes } = createScopedManager({
        phone_worldbook_selection_story: { initialized: true, ids: ['world:旧全局值'] },
        chat_worldbook_selection_story: { initialized: true, ids: ['world:旧聊天值'] },
    });
    let context = {
        characterId: 0,
        name2: '角色甲',
        chatId: 'chat-a',
        characters: [{ name: '角色甲', avatar: 'character-a.png' }],
    };
    manager._getContext = () => context;

    await manager.setSelection('story', ['world:正文专用']);
    assert.deepEqual(manager.getSelection('story'), ['world:正文专用']);
    assert.deepEqual(manager.getSelection('wechat'), []);

    context = {
        characterId: 1,
        name2: '角色乙',
        chatId: 'chat-a',
        characters: [{}, { name: '角色乙', avatar: 'character-b.png' }],
    };
    assert.deepEqual(manager.getSelection('story'), []);
    assert.equal(values.has(manager.getSelectionKey('story')), false);
    assert.equal(writes.some(([key]) => key === 'phone_worldbook_selection_story'), false);
    assert.equal(writes.some(([key]) => key === 'chat_worldbook_selection_story'), false);
});

test('legacy character-scoped worldbook selections migrate and apply despite an old disabled switch', async () => {
    const legacySelection = {
        initialized: true, ids: ['world:旧角色勾选'], entryIdsBySource: { 'world:旧角色勾选': ['1'] }
    };
    const { manager, values } = createScopedManager({
        phone_worldbook_selection_story_char_2_角色甲: legacySelection,
        phone_worldbook_enabled_story_char_2_角色甲: false,
    });
    manager._getContext = () => ({
        characterId: 2,
        name2: '角色甲',
        chatId: 'chat-a',
        characters: [{}, {}, { name: '角色甲', avatar: 'character-a.png' }],
        substituteParams: (text) => text,
    });
    manager.fetchAllAvailableWorldBooks = async () => [{ id: 'world:旧角色勾选', name: '旧角色勾选' }];
    manager._readWorldContent = async (book) => ({ ...book, allEntries: [{ uid: '1', content: '旧条目' }] });

    assert.deepEqual(manager.getSelection('story'), ['world:旧角色勾选']);
    assert.deepEqual((await manager.buildWorldbookMessages('story')).map(({ content }) => content), ['旧条目']);
    assert.deepEqual(values.get('phone_worldbook_selection_story_char_avatar_character-a.png'), legacySelection);
});
