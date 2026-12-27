import assert from 'node:assert/strict';
import test from 'node:test';
import { AlbumData } from '../apps/album/album-data.js';
import { AlbumView } from '../apps/album/album-view.js';
import { ImageUploadManager } from '../apps/settings/image-upload.js';

test('album follows WeChat avatar group across legacy uploads, moves and cold starts', t => {
    const paths = ['/backgrounds/phone_emoji_11.png', '/backgrounds/phone_wechat_avatar_22.png', '/backgrounds/phone_emoji_33.png'];
    const { data, settings } = fixture(t, paths);
    const customEmojis = paths.map((image, i) => ({ image, group: i === 2 ? 'default' : 'avatar' }));
    settings.phone_custom_emojis_global = JSON.stringify(customEmojis);
    const keys = fast => data.getMedia({ fast, force: true }).map(item => item.sourceKey);
    assert.deepEqual(keys(true), ['avatar', 'avatar', 'wechat-custom']);
    assert.deepEqual(keys(false), ['avatar', 'avatar', 'wechat-custom']);
    window.VirtualPhone.wechatApp = { wechatData: { data: { customEmojis } } };
    customEmojis[1].group = 'default';
    customEmojis[2].group = 'avatar';
    assert.deepEqual(keys(false), ['avatar', 'wechat-custom', 'avatar']);
});

function fixture(t, paths = []) {
    const previousWindow = globalThis.window;
    const events = [];
    globalThis.window = { VirtualPhone: {}, dispatchEvent: event => events.push(event) };
    t.after(() => { globalThis.window = previousWindow; });
    const settings = {
        phone_album_upload_index: JSON.stringify(paths.map(path => ({ path }))),
        phone_album_deleted_paths: '[]'
    };
    const chatStore = { wechat_messages: JSON.stringify(paths.map(path => ({ image: path }))) };
    const writes = [];
    let chatSaves = 0;
    const context = {
        chat: [{ extra: {
            media: paths.map(url => ({ type: 'image', url })),
            media_index: 0, image_swipes: [...paths],
            phone_story_image: { imageUrl: paths[0], tags: 'keep tags' }
        } }],
        async saveChat() { chatSaves += 1; }
    };
    const storage = {
        get: (key, fallback) => settings[key] ?? chatStore[key] ?? fallback,
        async set(key, value) { writes.push(key); settings[key] = value; },
        _getChatMetadataStore: () => chatStore,
        _getExtensionSettingsStore: () => settings,
        getContext: () => context,
        _debouncedSaveChat() {}, _queuedSaveExtensionSettings() {}
    };
    return { data: new AlbumData(storage), storage, settings, context, chatStore, writes, events, chatSaves: () => chatSaves };
}

test('1200 selected files use bounded concurrency, one reference pass and complete durable tombstones', async t => {
    const paths = Array.from({ length: 1200 }, (_, i) => `/backgrounds/phone_bulk_${i}.png`);
    const f = fixture(t, paths);
    const manager = Object.create(ImageUploadManager.prototype);
    manager.storage = f.storage;
    manager.albumDeletedKey = f.data.deletedKey;
    manager._markAlbumDeletedPath = () => assert.fail('per-file tombstone write');
    manager._removeAlbumUploadIndexPath = () => assert.fail('per-file index write');
    let active = 0;
    let peak = 0;
    let calls = 0;
    manager._deleteBackgroundFile = async () => {
        active += 1;
        peak = Math.max(peak, active);
        calls += 1;
        assert.equal(JSON.parse(f.settings.phone_album_deleted_paths).length, 1200);
        await new Promise(resolve => setImmediate(resolve));
        active -= 1;
        return true;
    };
    window.VirtualPhone.imageManager = manager;
    // A stale runtime/back-up reference must never resurrect a deleted image.
    window.VirtualPhone.wechatApp = { wechatData: { data: { customEmojis: [...paths] } } };
    let passes = 0;
    const cleanup = f.data.cleanupReferences.bind(f.data);
    f.data.cleanupReferences = async targets => { passes += 1; return cleanup(targets); };
    const progress = [];
    let yielded = false;
    setImmediate(() => { yielded = true; });
    const result = await f.data.deleteImages([...paths, paths[0]], {
        onProgress: state => progress.push(state.completed)
    });

    assert.equal(result.successCount, 1200);
    assert.equal(result.fileFailCount, 0);
    assert.equal(calls, 1200);
    assert.equal(peak, 4);
    assert.equal(passes, 1);
    assert.equal(yielded, true);
    assert.deepEqual(progress, Array.from({ length: 1201 }, (_, i) => i));
    assert.equal(f.writes.filter(key => key === f.data.deletedKey).length, 1);
    assert.equal(f.writes.filter(key => key === 'phone_album_upload_index').length, 1);
    assert.deepEqual(JSON.parse(f.settings.phone_album_upload_index), []);
    assert.equal(f.chatSaves(), 1);
    assert.deepEqual(f.context.chat[0].extra.media, []);
    assert.equal(f.context.chat[0].extra.phone_story_image.imageUrl, undefined);
    assert.equal(f.context.chat[0].extra.phone_story_image.tags, 'keep tags');
    assert.ok(JSON.parse(f.chatStore.wechat_messages).every(item => !item.image));
    assert.equal(f.events.filter(event => event.type === 'phone:albumImageDeleted').length, 1);
    assert.deepEqual(new AlbumData(f.storage).getMedia(), []);
});

test('partial server failures still remove album references and report unremoved files', async t => {
    const paths = [0, 1, 2].map(i => `/backgrounds/phone_failure_${i}.png`);
    const f = fixture(t, paths);
    window.VirtualPhone.imageManager = {
        async deleteManagedBackgroundByPath(path) {
            if (path === paths[1]) throw new Error('network');
            return { attempted: true, success: path !== paths[2] };
        }
    };
    const result = await f.data.deleteImages(paths);
    assert.equal(result.successCount, 3);
    assert.equal(result.fileFailCount, 2);
    assert.deepEqual(result.results.map(item => item.path), paths);
    assert.equal(f.data._getDeletedSet().size, 3);
    assert.deepEqual(f.data.getMedia(), []);
});

test('a stalled file deletion aborts instead of blocking its worker indefinitely', async t => {
    fixture(t);
    const previousFetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = previousFetch; });
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const manager = Object.create(ImageUploadManager.prototype);
    manager._buildRequestHeaders = async () => ({});
    let requests = 0;
    let signal;
    globalThis.fetch = async (_url, options) => {
        requests += 1;
        signal = options.signal;
        return new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
    };
    const deletion = manager._deleteBackgroundFile('phone_stalled.png');
    await new Promise(resolve => setImmediate(resolve));
    t.mock.timers.tick(15000);
    assert.equal(await deletion, false);
    assert.equal(signal.aborted, true);
    assert.equal(requests, 1);
});

test('file deletion still retries compatible payloads after a rejected request', async t => {
    fixture(t);
    const previousFetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = previousFetch; });
    const manager = Object.create(ImageUploadManager.prototype);
    manager._buildRequestHeaders = async () => ({});
    const bodies = [];
    globalThis.fetch = async (_url, options) => {
        bodies.push(JSON.parse(options.body));
        assert.ok(options.signal instanceof AbortSignal);
        return { ok: bodies.length === 2 };
    };
    assert.equal(await manager._deleteBackgroundFile('phone_compat.png'), true);
    assert.deepEqual(bodies, [{ bg: 'phone_compat.png' }, { filename: 'phone_compat.png' }]);
});

test('subsequent uploader deletions and reuploads preserve more than 500 tombstones', async t => {
    const paths = Array.from({ length: 1200 }, (_, i) => `/backgrounds/phone_old_${i}.png`);
    const f = fixture(t);
    await f.data._markDeleted(paths);
    const manager = Object.create(ImageUploadManager.prototype);
    manager.storage = f.storage;
    manager.albumDeletedKey = f.data.deletedKey;
    await manager._markAlbumDeletedPath('/backgrounds/phone_new.png');
    assert.equal(f.data._getDeletedSet().size, 1201);
    await manager._unmarkAlbumDeletedPath(paths[600]);
    assert.equal(f.data._getDeletedSet().size, 1200);
    assert.equal(f.data._getDeletedSet().has(paths[0]), true);
    assert.equal(f.data._getDeletedSet().has(paths[600]), false);
});

test('batch cleanup preserves unselected media, selected story index and similar filenames', async t => {
    const a = '/backgrounds/phone_a.png';
    const b = '/backgrounds/phone_a.png.backup.png';
    const c = '/backgrounds/phone_c.png';
    const f = fixture(t, [a, b, c]);
    f.context.chat[0].extra.media_index = 1;
    f.chatStore.wechat_text = `first <img src="${a}?v=1"> keep <img src="${b}">`;
    await f.data.cleanupReferences(new Set([a, c]));
    assert.deepEqual(f.context.chat[0].extra.media, [{ type: 'image', url: b }]);
    assert.equal(f.context.chat[0].extra.media_index, 0);
    assert.equal(f.chatStore.wechat_text, `first <img src=""> keep <img src="${b}">`);
});

test('already-failed cached thumbnails are cleaned in one batch and one refresh', async t => {
    const f = fixture(t, ['/backgrounds/phone_missing_0.png', '/backgrounds/phone_missing_1.png']);
    const previousDocument = globalThis.document;
    t.after(() => { globalThis.document = previousDocument; });
    const images = [0, 1].map(index => ({
        complete: true, naturalWidth: 0, addEventListener() {},
        closest: () => ({ dataset: { index: String(index) }, classList: { add() {} } })
    }));
    const root = {
        dataset: {}, querySelector: () => null,
        querySelectorAll: selector => selector === '.album-tile img' ? images : []
    };
    globalThis.document = { querySelector: () => ({ querySelector: () => root }) };
    const view = new AlbumView({ albumData: f.data });
    view.images = f.data.getMedia({ fast: true });
    let renders = 0;
    view.render = () => { renders += 1; };
    view.bindEvents();
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(renders, 1);
    assert.equal(f.data._getDeletedSet().size, 2);
    assert.equal(f.writes.filter(key => key === f.data.deletedKey).length, 1);
    assert.deepEqual(f.data.getMedia(), []);
});

test('bulk deletion keeps its progress surface until completion and reports file failures', async t => {
    const f = fixture(t);
    const previousDocument = globalThis.document;
    t.after(() => { globalThis.document = previousDocument; });
    window.confirm = () => true;
    const title = { textContent: '' };
    const button = { disabled: false };
    const root = {
        querySelector: () => title, querySelectorAll: () => [button]
    };
    globalThis.document = { querySelector: () => ({ querySelector: () => root }) };
    const notices = [];
    const view = new AlbumView({
        albumData: {
            async deleteImages(paths, options) {
                assert.equal(button.disabled, true);
                assert.match(title.textContent, /正在清理/);
                options.onProgress({ completed: 1, total: 2 });
                assert.equal(title.textContent, '正在删除 1 / 2');
                assert.equal(view.isBulkDeleting, true);
                return { successCount: 2, fileFailCount: 1 };
            }
        },
        phoneShell: { showNotification: (...args) => notices.push(args) }
    });
    view.images = [{ path: 'a' }, { path: 'b' }];
    view.selectedPaths = new Set(['a', 'b']);
    let renders = 0;
    view.render = () => { renders += 1; };
    await view.deleteSelectedImages();
    assert.equal(view.isBulkDeleting, false);
    assert.equal(renders, 1);
    assert.match(notices[0][1], /1 个服务器文件未能删除/);
});
