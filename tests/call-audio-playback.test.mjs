import assert from 'node:assert/strict';
import test from 'node:test';
import { callLineStarts, playCallClip } from '../config/call-audio.js';
import { ChatView } from '../apps/wechat/chat-view.js';
import { PhoneCallView } from '../apps/phone/phone-view.js';

test('call action menu stays inside the visible transcript at different phone scales', () => {
    const view = Object.create(ChatView.prototype);
    for (const scale of [1, 0.75, 2]) {
        const rect = (top, bottom) => ({
            getBoundingClientRect: () => ({
                top: 100 + top * scale, bottom: 100 + bottom * scale, height: (bottom - top) * scale,
            }),
        });
        for (const [start, end, expected] of [[4, 44, 50], [155, 195, 119], [-10, 250, 170]]) {
            const menu = { ...rect(start, start + 30), offsetHeight: 30, style: {} };
            view.positionCallActionMenu(rect(0, 200), rect(start, end), menu);
            assert.equal(start + parseFloat(menu.style.top), expected);
        }
    }
});

class Player extends EventTarget {
    readyState = 1;
    duration = 10;
    paused = true;
    position = 0;
    pendingPosition = null;
    plays = [];
    get currentTime() { return this.position; }
    set currentTime(value) { this.pendingPosition = value; }
    play() {
        this.paused = false;
        this.plays.push(this.position);
        this.dispatchEvent(new Event('playing'));
        return Promise.resolve();
    }
    pause() {
        this.paused = true;
        this.dispatchEvent(new Event('pause'));
    }
    seeked() {
        this.position = this.pendingPosition;
        this.pendingPosition = null;
        this.dispatchEvent(new Event('seeked'));
    }
}

function bubble(id, callType = 'video') {
    const classes = new Set();
    return {
        id, isConnected: true,
        dataset: { roundId: 'round', callType, text: id, msgId: id, phoneCallTtsText: id },
        style: { setProperty() {}, removeProperty() {} },
        classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
        closest: () => null
    };
}

function environment(t) {
    const saved = { window: globalThis.window, document: globalThis.document,
        requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
    let next = 0;
    const frames = new Map();
    globalThis.requestAnimationFrame = callback => { frames.set(++next, callback); return next; };
    globalThis.cancelAnimationFrame = id => frames.delete(id);
    t.after(() => Object.assign(globalThis, saved));
    return frames;
}

function playback(player, bubbles, extra = {}) {
    return playCallClip({ player, bubbles,
        clip: { url: 'blob:clip', ids: ['first', 'second'], starts: [0, 5], fractions: [0, 0.5] },
        onReady() {}, onFinish() {}, ...extra });
}

test('line alignment skips audio tags with zero timestamps and accepts normalized whitespace', () => {
    const text = '第一句。 [soft chuckle] 第二句。';
    const characters = Array.from(text);
    const times = characters.map((character, index) => index >= text.indexOf('第二句') ? 4 + index / 100 : 0);
    const starts = callLineStarts(['第一句。', '[soft chuckle] 第二句。'], {
        characters, character_start_times_seconds: times
    });
    assert.deepEqual(starts, [0, times[text.indexOf('第二句')]]);
    assert.equal(callLineStarts(['第一句。', '第二句。'], {
        characters: Array.from('第一句。\n第二句。'), character_start_times_seconds: Array(9).fill(0)
    }), null);
});

test('selecting the second bubble waits for seeking before starting audio', async t => {
    environment(t);
    const player = new Player();
    const second = bubble('second');
    const done = playback(player, [null, second], { onlyLine: 1 });
    player.dispatchEvent(new Event('loadedmetadata'));
    assert.deepEqual(player.plays, []);
    assert.equal(player.pendingPosition, 5);
    player.dispatchEvent(new Event('durationchange'));
    player.seeked();
    assert.deepEqual(player.plays, [5]);
    assert.equal(second.classList.contains('voice-playing'), true);
    player.dispatchEvent(new Event('loadedmetadata'));
    player.dispatchEvent(new Event('playing'));
    assert.deepEqual(player.plays, [5]);
    player.dispatchEvent(new Event('ended'));
    await done;
});

test('invalid cached zero boundaries fall back to duration and never select the first sentence', async t => {
    environment(t);
    const player = new Player();
    player.duration = Infinity;
    const done = playback(player, [null, bubble('second')], {
        onlyLine: 1, clip: { url: 'blob:old', ids: ['first', 'second'], starts: [0, 0], fractions: [0, 0.5] }
    });
    player.dispatchEvent(new Event('loadedmetadata'));
    assert.deepEqual(player.plays, []);
    player.duration = 10;
    player.dispatchEvent(new Event('durationchange'));
    assert.equal(player.pendingPosition, 5);
    player.seeked();
    assert.deepEqual(player.plays, [5]);
    player.dispatchEvent(new Event('ended'));
    await done;
});

test('full round plays once and only the current bubble animates', async t => {
    const frames = environment(t);
    const player = new Player();
    const bubbles = [bubble('first'), bubble('second')];
    const done = playback(player, bubbles);
    assert.deepEqual(player.plays, [0]);
    assert.equal(bubbles[0].classList.contains('voice-playing'), true);
    assert.equal(bubbles[1].classList.contains('voice-playing'), false);
    player.position = 6;
    const [id, draw] = frames.entries().next().value;
    frames.delete(id);
    draw();
    player.dispatchEvent(new Event('playing'));
    assert.deepEqual(player.plays, [0]);
    assert.equal(bubbles[0].classList.contains('voice-playing'), false);
    assert.equal(bubbles[1].classList.contains('voice-playing'), true);
    player.dispatchEvent(new Event('ended'));
    await done;
});

test('replacing a pending selection cancels its metadata and seek handlers', async t => {
    environment(t);
    const player = new Player();
    let finishes = 0;
    const first = playback(player, [null, bubble('second')], { onlyLine: 1, onFinish: () => finishes++ });
    const second = playback(player, [bubble('first'), bubble('second')]);
    await first;
    player.dispatchEvent(new Event('loadedmetadata'));
    player.dispatchEvent(new Event('seeked'));
    assert.equal(finishes, 1);
    assert.deepEqual(player.plays, [0]);
    player.dispatchEvent(new Event('ended'));
    await second;
});

test('single-line playback stops at the next line even without an animation frame', async t => {
    environment(t);
    const player = new Player();
    const done = playback(player, [bubble('first'), null], { onlyLine: 0 });
    player.dispatchEvent(new Event('loadedmetadata'));
    assert.deepEqual(player.plays, [0]);
    player.position = 5;
    player.dispatchEvent(new Event('timeupdate'));
    await done;
    assert.equal(player.paused, true);
});

for (const callType of ['voice', 'video']) {
    test(`WeChat ${callType} automatic playback ignores duplicate starts while a round is pending`, async t => {
        environment(t);
        const view = Object.create(ChatView.prototype);
        const bubbles = [bubble('first', callType), bubble('second', callType)];
        const messages = { dataset: { renderingRound: 'round' }, querySelectorAll: () => bubbles };
        globalThis.window = { VirtualPhone: { storage: { get: () => true } } };
        globalThis.document = { getElementById: () => null };
        view._resolveCallTTSContent = value => value;
        view._resolveCallBubbleSenderName = () => 'Orion';
        let stops = 0;
        view.stopWechatCallTTS = () => { view.currentTtsRound = null; stops++; };
        let finish;
        let requests = 0;
        view.playWechatCallTTS = async () => {
            requests++;
            await new Promise(resolve => { finish = resolve; });
        };
        const pending = view._finishRenderingCallRound(messages, 'round');
        await view._playCallRound(messages, 'round');
        await view._finishRenderingCallRound(messages, 'round');
        assert.equal(requests, 1);
        assert.equal(stops, 1);
        finish();
        await pending;
        assert.equal(view.currentTtsRound, null);
    });

    test(`WeChat ${callType} explicit replay can restart the current round`, async t => {
        environment(t);
        const view = Object.create(ChatView.prototype);
        const bubbles = [bubble('first', callType), bubble('second', callType)];
        const messages = { dataset: {}, querySelectorAll: () => bubbles };
        view._resolveCallTTSContent = value => value;
        view._resolveCallBubbleSenderName = () => 'Orion';
        const finishes = [];
        view.stopWechatCallTTS = () => {
            view.currentTtsRound = null;
            finishes.at(-1)?.();
        };
        view.playWechatCallTTS = async () => new Promise(resolve => finishes.push(resolve));
        const first = view._playCallRound(messages, 'round');
        const replay = view._playCallRound(messages, 'round', false, null, true);
        assert.equal(finishes.length, 2);
        finishes[1]();
        await Promise.all([first, replay]);
    });
}

test('phone auto playback requests the whole round once and manual second-line playback seeks within the cache', async t => {
    environment(t);
    const view = Object.create(PhoneCallView.prototype);
    const player = new Player();
    const bubbles = [bubble('first'), bubble('second')];
    const cache = new Map();
    const stored = new Map();
    let resolveRequest;
    let requests = 0;
    view.audioPlayer = player;
    view.chatMessages = [];
    view._phoneCallTtsCache = cache;
    view.app = { storage: { get: key => stored.get(key), set: async (key, value) => stored.set(key, value) } };
    view._ensurePhoneWechatDataLoaded = async () => {};
    view._resolveCallerTtsVoice = () => ({ provider: 'elevenlabs', voice: 'voice' });
    view._getPhoneCallTtsStorageKey = () => 'cache';
    view._blobUrlToDataUrl = async () => '';
    view._storePhoneCallTtsCache = (key, value) => cache.set(key, value);
    globalThis.window = { VirtualPhone: { ttsManager: { requestTTS: async text => {
        requests++;
        assert.equal(text, 'first\nsecond');
        return new Promise(resolve => { resolveRequest = resolve; });
    } } } };
    const pending = view.playTTS(bubbles, 'Orion');
    await Promise.resolve();
    await view.playTTS(bubbles, 'Orion');
    assert.equal(requests, 1);
    resolveRequest('blob:clip');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(player.plays, [0]);
    player.dispatchEvent(new Event('ended'));
    await pending;
    const replay = view.playTTS(bubbles, 'Orion', bubbles[1]);
    await new Promise(resolve => setImmediate(resolve));
    player.position = 0;
    player.dispatchEvent(new Event('loadedmetadata'));
    assert.deepEqual(player.plays, [0]);
    player.seeked();
    assert.deepEqual(player.plays, [0, ('first'.length / ('first'.length + 'second'.length)) * 10]);
    assert.equal(requests, 1);
    player.dispatchEvent(new Event('ended'));
    await replay;
});

test('deleting a phone bubble while synthesis is pending discards the late clip', async t => {
    environment(t);
    const view = Object.create(PhoneCallView.prototype);
    const bubbles = [bubble('first'), bubble('second')];
    const saved = new Map();
    Object.assign(view, {
        app: { storage: { get: key => saved.get(key), remove: key => saved.delete(key), set: (key, value) => saved.set(key, value) } },
        audioPlayer: new Player(), chatMessages: [], _phoneCallTtsCache: new Map(), _phoneCallTtsCacheOrder: [],
        _ensurePhoneWechatDataLoaded: async () => {}, _resolveCallerTtsVoice: () => ({provider: 'elevenlabs', voice: 'voice'}),
        _blobUrlToDataUrl: async () => 'encoded'
    });
    let complete;
    let signal;
    globalThis.window = { VirtualPhone: { ttsManager: { requestTTS: (_, options) => {
        signal = options.signal;
        return new Promise(resolve => { complete = resolve; });
    } } } };
    const pending = view.playTTS(bubbles, 'Orion');
    await Promise.resolve();
    view._discardPhoneBubbleAudio(bubbles[1]);
    assert.equal(signal.aborted, true);
    complete('blob:discarded');
    await pending;
    assert.equal(saved.size, 0);
    assert.equal(view._phoneCallTtsCache.size, 0);
    assert.deepEqual(view.audioPlayer.plays, []);
});

test('WeChat reroll discards only the latest round before building the next request', t => {
    environment(t);
    const view = Object.create(ChatView.prototype);
    const history = [{from:'Orion',text:'earlier'}, {from:'me',text:'one'}, {from:'me',text:'two'},
        {from:'Orion',text:'old first'}, {from:'Orion',text:'old second'}];
    let button;
    globalThis.document = { createElement: () => ({}) };
    const bubbles = [0,3,4].map(i => ({
        dataset: { roundId: i ? 'latest' : 'earlier', msgIdx: String(i) },
        closest: () => ({remove() {}}),
        append(element) { assert.equal(i, 4); button = element; }
    }));
    view._showCallReroll({querySelectorAll: () => bubbles}, history, 'latest', discard => {
        discard();
        assert.deepEqual(history.filter(entry => !entry.isDeleted).map(entry => entry.text), ['earlier','one','two']);
    });
    button.onclick({stopPropagation() {}});
});
