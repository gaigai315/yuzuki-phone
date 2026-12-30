import { sealProfile } from './hosting-profile.js';
// Shared device default. Active channels keep their authorized endpoint and token as a pair.
const connectionKey = 'yzp.offline.connection';
function saveConnection({url,token}) {
    localStorage.setItem(connectionKey, JSON.stringify({url,token}));
}
function sharedConnection(current) {
    const raw = localStorage.getItem(connectionKey);
    if (raw) return JSON.parse(raw);
    // Migrate a known connection. Never combine credentials from different old sessions.
    let candidate = current;
    if (!candidate?.url && !candidate?.token) {
        for (let i=0; i<localStorage.length; i++) {
            const name = localStorage.key(i);
            if (!/^yzp\.offline\.(draft\.)?\[/.test(name)) continue;
            let entry;
            try { entry = JSON.parse(localStorage.getItem(name)); } catch { continue; }
            if (!entry?.url || !entry.token) continue;
            if (candidate?.url && (candidate.url !== entry.url || candidate.token !== entry.token)) return null;
            candidate = entry;
        }
    }
    if (candidate?.url || candidate?.token) saveConnection(candidate);
    return candidate;
}

export function generateHostingToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_');
}

export function sessionKey(ctx) {
    // 已建档的空会话也可以只聊微信。用会话身份区分大厅，不依赖正文条数。
    let chat = String(ctx?.chatId || '').trim() || String(ctx?.chatMetadata?.file_name || '').trim();
    if (!chat && typeof ctx?.getCurrentChatId === 'function') {
        try { chat = String(ctx.getCurrentChatId() || '').trim(); } catch { return ''; }
    }
    const group = ctx?.groupId ?? ctx?.group?.id;
    const actor = ctx?.characters?.[ctx?.characterId]?.avatar || ctx?.characterId;
    if (!chat || chat === 'default' || !ctx.chatMetadata || !Array.isArray(ctx.chat)) return '';
    if (group != null && group !== '') return JSON.stringify(['group', group, chat]);
    if (actor == null || actor === '' || String(actor) === '-1' || /^SillyTavern System$/i.test(ctx.name2?.trim())) return '';
    return JSON.stringify(['char', actor, chat]);
}

export async function fingerprint(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2, '0')).join('');
}

export function validText(text) {
    return typeof text === 'string' && text.trim() && text.length <= 1000 && !/[<>\[\]【】]/.test(text);
}

export async function buildSnapshot(app, ctx, ids, phone, memory, check) {
    const permissions = phone.apiManager._createPhoneRequestSignal('wechat');
    let extra = [];
    if (memory?.getPhoneContext) {
        const info = memory.getPhoneContext({ app: 'wechat', permissions, sessionId: memory.Storage.getCurrentSessionId() });
        if (!info) throw Error('记忆插件正在切换会话');
        extra = [...info.summary, ...info.tables, ...info.prompts];
    }
    const targets = [];
    for (const chat of app.wechatData.getChatList()) {
        if (!ids.includes(String(chat.id)) || app.chatView._isBlockedSingleChat(chat)) continue;
        check();
        const { slots, userName, senders, historyLimit } = await app.chatView.buildMessagesArray('', ctx, null, chat.id, { offlineSnapshot: true });
        check();
        slots[4] = extra;
        if (/data:[^;"]+;base64,|__ST_PHONE_IMAGE_/i.test(JSON.stringify(slots))) throw Error('上下文包含未处理的图片，已停止上传');
        const allowed = senders.filter(name => typeof name === 'string' && name.trim() && name !== userName &&
            !['me', 'system'].includes(name) && !app.chatView._isCurrentWechatUserName(name) &&
            !app.wechatData.getContactByName(name)?.blocked);
        const clock = app.chatView._shouldUseRealTimeForOnlineChat() ? null : app.chatView._wechatStoryClock(chat.id);
        const storyTime = clock?.date ? clock.date + ' ' + clock.time : undefined;
        if (allowed.length) targets.push({ storyTime, id: String(chat.id), name: chat.name, senders: allowed, slots, historyLimit });
    }
    return targets;
}

function parseCloudReply(view, item, target) {
    // Older outboxes stored a single text bubble. New replies use the online WeChat parser.
    if (!item.raw) return validText(item.text) ? [{sender:item.sender, content:item.text}] : [];
    const messages = [];
    for (const tag of item.raw.matchAll(/<wechat\b[^>]*>([\s\S]*?)<\/wechat>/gi)) {
        const body = tag[1].replace(/<!--|-->/g, '').replace(/\r/g, '');
        for (const block of body.split(/(?=^---.+?---)/m)) {
            const header = block.match(/^---(.+?)---/);
            if (!header || header[1].trim() !== target.name) continue;
            const lines = block.slice(header[0].length).replace(/^\s*(?:type|date|接收人)[：:].*$/gmi, '');
            for (const message of view._parseWechatWindowLines(lines, '')) {
                if (!target.senders.includes(message.sender)) continue;
                messages.push(...view.splitMixedSpecialMessage(message));
            }
        }
    }
    return messages;
}

export function deliver(app, ctx, targets, items, anchor, receipts = []) {
    const data = app.wechatData;
    let count = 0;
    for (const item of items) {
        const target = targets.find(t => t.id === item.chat);
        const chat = data.getChat(item.chat);
        if (!chat || !target || chat.name !== target.name || item.anchor !== anchor ||
            app.chatView._isBlockedSingleChat(chat) || !/^[\da-f-]{36}$/i.test(item.id) ||
            !Number.isFinite(new Date(item.at).getTime())) continue;
        const batchId = 'cloud_' + item.id;
        const fields = app.chatView._shouldUseRealTimeForOnlineChat()
            ? app.chatView._buildWechatRealTimeFields(item.at)
            : app.chatView._wechatStoryClock(chat.id);
        const messages = parseCloudReply(app.chatView, item, target);
        for (const [index, msg] of messages.entries()) {
            if (!target.senders.includes(msg.sender)) continue;
            const contact = data.getContactByName(msg.sender);
            if (contact?.blocked) continue;
            const special = msg.specialMessage;
            // Store displayable messages only. Never execute delayed account, avatar or call commands.
            if (special && !['location','sticker','image_prompt','file','redpacket','transfer','weibo_news'].includes(special.type)) continue;
            const content = app.chatView.cleanAbnormalSpaces?.(msg.content) ?? msg.content;
            if (!special && !content?.trim()) continue;
            const id = item.raw ? batchId + '_' + index : batchId;
            receipts.push({chat:chat.id, id, source:item.id});
            if (data.getMessages(chat.id).some(m => m.id === id)) continue;
            if (!data.addMessage(chat.id, {
                ...(special || {type:'text',content}), quote:msg.quote,
                id, batchId, replyBatchId:batchId, tavernMessageIndex:Math.max(0,ctx.chat.length-1),
                from:msg.sender, avatar:contact?.avatar || chat.avatar,
                ...fields, realTimestamp:item.at
            })) throw Error('微信消息未写入，保留云端副本');
            chat.unread = (Number(chat.unread) || 0) + 1;
            count++;
        }
    }
    return count;
}

export function createHosting({ context, storage, active, prepare, phone, busy }) {
    let epoch = 0, version = 0, timer, running = false, repeat = false, lastBeat = 0;
    let lastStatus = '', statusElement, stoppingChannel;
    const key = () => sessionKey(context());
    const localKey = identity => 'yzp.offline.' + identity;
    const config = () => {
        const identity = key();
        if (!identity) return null;
        const channel = storage.get('wechat_host_channel');
        if (!channel) return null;
        try {
            const entry = JSON.parse(localStorage.getItem(localKey(identity)) || 'null');
            return entry?.channel === channel ? entry : null;
        } catch { return null; }
    };
    function status(text) {
        lastStatus = text;
        if (statusElement?.isConnected) statusElement.textContent = text;
    }
    function schedule(delay = 900) {
        clearTimeout(timer);
        timer = setTimeout(() => { timer = null; sync(); }, delay);
    }
    function changed() {
        version++;
        if (!key() || !config()) return;
        status('变更待同步');
        if (!running) schedule();
        else repeat = true;
    }
    let refreshTargets;
    function pruneTargets(chats, source) {
        if (source && ![phone()?.cachedWechatData, phone()?.wechatApp?.wechatData].includes(source)) return;
        const identity = key();
        if (!identity) return;
        const available = new Set(chats.map(c => String(c.id)));
        const cfg = config();
        const name = cfg ? localKey(identity) : 'yzp.offline.draft.' + identity;
        try {
            const entry = cfg || JSON.parse(localStorage.getItem(name) || 'null');
            if (!Array.isArray(entry?.ids)) return;
            const ids = entry.ids.filter(id => available.has(id));
            if (ids.length === entry.ids.length) return;
            localStorage.setItem(name, JSON.stringify({...entry, ids}));
            if (cfg) changed();
            refreshTargets?.(ids);
        } catch { status('无法更新本机托管窗口'); }
    }
    function reset() {
        refreshTargets = null;
        epoch++;
        lastStatus = '';
        statusElement = null;
        lastBeat = 0;
        changed();
    }
    async function request(cfg, action, body = {}) {
        const res = await fetch(cfg.url + '/v1/' + action, {
            method: 'POST', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
            signal: AbortSignal.timeout(20000),
            headers: { Authorization: 'Bearer ' + cfg.token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel: cfg.channel, ...body })
        });
        if (res.status === 503 && body.source === 'cloud') throw Error('请检查 Cloudflare 的 API_URL、MODEL 和 API_KEY');
        if (!res.ok) throw Error('托管服务请求失败 ' + res.status);
        return res.json();
    }
    async function authorize(entry) {
        const follow = entry.source === 'phone';
        if (follow) {
            phone().apiManager.getOfflineWechatApi();
            if (!window.confirm('允许将微信独立 API 的地址、模型和密钥加密同步到 ' + entry.url +
                '？该服务可解密并调用模型，后续更换预设也会自动同步。请仅授权可信的自建服务。')) return false;
        }
        const result = await request(entry, 'check', {source:entry.source});
        if (entry.timing === 'random' && !result.randomTiming) throw Error('随机时间需要先更新 Cloudflare 托管服务');
        if (follow && !result.phoneApi) throw Error('请先更新 Cloudflare 托管服务');
        return true;
    }
    async function sync() {
        if (running) { repeat = true; return; }
        const identity = key(), cfg = config();
        if (!identity || !cfg || stoppingChannel === cfg.channel || !active()) return;
        const ctx = context(), start = epoch;
        const memoryStore = window.YuzukiMemory?.Storage;
        const guard = memoryStore?.captureChatSaveTarget?.();
        const current = () => config()?.source === cfg.source && stoppingChannel !== cfg.channel && start === epoch && identity === key() && context().chat === ctx.chat && active()
            && config()?.channel === cfg.channel && (!guard || memoryStore.isChatSaveTargetCurrent(guard));
        function check() { if (!current()) throw Error('会话已切换'); }
        running = true;
        try {
            status('正在同步…');
            const response = await request(cfg, 'enter');
            if (cfg.timing === 'random' && !response.randomTiming) throw Error('随机时间需要先更新 Cloudflare 托管服务');
            check();
            lastBeat = Date.now();
            if (busy()) { status('等待当前生成结束'); schedule(15000); return; }
            const app = await prepare();
            check();
            pruneTargets(app.wechatData.getChatList());
            cfg.ids = config().ids;
            const generation = version;
            const floor = ctx.chat.at(-1);
            const anchor = await fingerprint([ctx.chat.length, floor?.swipe_id, floor?.mes]);
            const targets = await buildSnapshot(app, ctx, cfg.ids, phone(), window.YuzukiMemory, check);
            check();
            if (generation !== version || busy()) { repeat = true; return; }
            const items = response.items || [];
            if (items.length) {
                const eligible = [];
                const count = deliver(app, ctx, targets, items, anchor, eligible);
                await app.wechatData.saveData();
                check();
                // PhoneStorage.set catches persistence errors. Never acknowledge an in-memory-only message.
                for (const chatId of new Set(eligible.map(item => item.chat))) {
                    const saved = JSON.parse(storage.get('wechat_msg_' + chatId) || '[]');
                    const ids = new Set(saved.map(m => m.id));
                    if (eligible.some(item => item.chat === chatId && !ids.has(item.id))) {
                        app.wechatData._saveMessages(chatId);
                        throw Error('微信记录尚未写入会话');
                    }
                }
                if (guard && memoryStore.saveChatForTarget) {
                    if (!await memoryStore.saveChatForTarget(guard)) throw Error('酒馆正在切换或保存');
                } else {
                    if (typeof ctx.saveChat !== 'function') throw Error('酒馆无法确认保存');
                    if (await ctx.saveChat() === false) throw Error('保存失败');
                }
                check();
                app.wechatData._notifyUnreadChanged();
                if (new Set(eligible.map(r => r.source)).size !== items.length) app.phoneShell?.showNotification?.('离线托管', '部分回复已过期、未授权或未能识别');
                if (count) app.phoneShell?.showNotification?.('离线托管', '收到 ' + count + ' 条微信消息');
                if (app.currentChat?.id) app.chatView._refreshVisibleChatMessages(app.currentChat.id);
                await request(cfg, 'ack', { ids: items.map(item => item.id), lease: response.lease });
                check();
                repeat = true;
                return;
            }
            const settings = phone().apiManager.getCompletionSettings?.('wechat');
            const payload = { maxTokens: settings?.maxTokens, stream: settings?.stream, targets, anchor, timing: cfg.timing || 'fixed', interval: cfg.interval, limit: cfg.limit, zone: Intl.DateTimeFormat().resolvedOptions().timeZone };
            payload.source = cfg.source === 'phone' ? 'phone' : 'cloud';
            if (payload.source === 'phone' && targets.length) {
                if (!response.phoneApi) throw Error('请先更新 Cloudflare 托管服务');
                payload.profile = await sealProfile(phone().apiManager.getOfflineWechatApi(), cfg.token, cfg.channel);
            }
            const hash = await fingerprint({...payload,profile:undefined});
            check();
            if (generation !== version) { repeat = true; return; }
            // Every enter pauses generation until an authorized snapshot is confirmed.
            const parts = await Promise.all(targets.map(async t => ({ id: t.id, hash: await fingerprint(t) })));
            check();
            if (generation !== version) { repeat = true; return; }
            const changedTargets = targets.filter((t, i) => response.parts?.[t.id] !== parts[i].hash);
            await request(cfg, 'sync', { ...payload, targets: changedTargets, parts, hash, lease: response.lease });
            check();
            if (generation !== version) { repeat = true; return; }
            status(targets.length ? '已同步 · ' + new Date().toLocaleTimeString() + (response.error ? ' · 上次模型请求失败' : '') : '没有可托管的微信窗口，已暂停');
        } catch (err) {
            if (current()) {
                status('同步失败，将自动重试。' + (err.message || '').slice(0, 70));
                schedule(30000);
            } else if (identity === key() && start === epoch) schedule(3000);
        } finally {
            running = false;
            if (repeat) { repeat = false; schedule(); }
        }
    }
    async function stop() {
        const identity = key(), cfg = config();
        if (!cfg) return true;
        if (stoppingChannel) return false;
        stoppingChannel = cfg.channel;
        try {
            sharedConnection(cfg);
            const {ids, interval, limit} = cfg;
            localStorage.setItem('yzp.offline.draft.' + identity, JSON.stringify({ids, interval, limit, timing:cfg.timing || 'fixed', source:cfg.source || 'cloud'}));
            await request(cfg, 'stop');
            if (key() !== identity) return false;
            localStorage.removeItem(localKey(identity));
            await storage.remove('wechat_host_channel');
            reset();
            return true;
        } catch {
            status('停用未确认，请检查网络后重试');
            return false;
        } finally {
            stoppingChannel = null;
        }
    }
    async function bind(root) {
        const panel = root?.querySelector('[data-yzp-host]');
        if (!panel || panel.dataset.bound) return;
        panel.dataset.bound = '1';
        statusElement = panel.querySelector('[data-yzp-host-status]');
        const identity = key(), cfg = config(), start = epoch;
        const field = name => panel.querySelector('[data-host-' + name + ']');
        const button = field('toggle');
        const lamp = field('lamp');
        if (!identity) {
            button.disabled = true;
            status('尚未识别到酒馆会话。进入角色或群聊后会自动重试。');
            const retry = () => {
                if (!panel.isConnected || panel.dataset.bound !== 'waiting') return;
                if (!key()) { setTimeout(retry, 1000); return; }
                panel.dataset.bound = '';
                bind(root);
            };
            panel.dataset.bound = 'waiting';
            setTimeout(retry, 500);
            return;
        }
        field('form').hidden = false;
        field('summary').textContent = '';
        button.textContent = cfg ? '关闭托管并清除云端数据' : '启用离线托管';
        if (cfg) panel.open = true;
        const secret = field('token');
        const reveal = field('reveal');
        const showToken = visible => {
            secret.type = visible ? 'text' : 'password';
            reveal.querySelector('i').className = visible ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
            reveal.setAttribute('aria-label', visible ? '隐藏连接密钥' : '显示连接密钥');
        };
        reveal.onclick = () => showToken(secret.type === 'password');
        showToken(false);
        status(cfg ? lastStatus || '等待同步' : '');
        // Drafts never authorize a connection or replace an active channel.
        const draftKey = 'yzp.offline.draft.' + identity;
        const address = field('url');
        const intervalField = field('interval'), limitField = field('limit');
        const source = field('source');
        const timing = field('timing');
        const showTiming = value => {
            timing.value = value === 'random' ? 'random' : 'fixed';
            const random = timing.value === 'random';
            field('interval-row').hidden = random;
            field('random-note').hidden = !random;
            intervalField.disabled = random;
        };
        const describe = () => {
            field('source-note').textContent = source.value === 'phone'
                ? '微信独立 API 的地址、模型和密钥将加密同步至自建服务。'
                : '使用 Worker 中的 API_URL、MODEL 和 API_KEY。';
        };
        let ids = [];
        try {
            const draft = cfg || JSON.parse(localStorage.getItem(draftKey) || 'null');
            source.value = cfg ? (cfg.source || 'cloud') : (draft?.source || 'phone');
            describe();
            const shared = sharedConnection(draft);
            const connection = cfg || shared;
            address.value = connection?.url || '';
            secret.value = connection?.token || '';
            showTiming(draft?.timing);
            intervalField.value = draft?.interval ?? '30';
            limitField.value = draft?.limit ?? '12';
            ids = Array.isArray(draft?.ids) ? draft.ids : [];
        } catch { status('无法读取本机草稿，请检查浏览器存储权限'); }
        for (const input of [address,secret,intervalField,limitField]) input.readOnly = !!cfg;
        field('generate').hidden = !!cfg;
        field('generate').disabled = !!cfg;
        const updateSummary = () => {
            field('summary').textContent = cfg && !ids.length ? '未选择微信窗口，暂停托管。勾选后自动恢复。' : '';
            lamp.setAttribute('data-enabled', String(!!cfg && !!ids.length));
            lamp.title = cfg ? (ids.length ? '已启用' : '已暂停') : '未启用';
            lamp.setAttribute('aria-label', lamp.title);
        };
        updateSummary();
        const saveDraft = (credentials = false) => {
            if (identity !== key() || start !== epoch || config()) return;
            try {
                if (credentials === true) saveConnection({url:address.value, token:secret.value});
                localStorage.setItem(draftKey, JSON.stringify({source:source.value, timing:timing.value,
                    interval:intervalField.value, limit:limitField.value, ids}));
                if (!button.disabled) status('');
            } catch { status('本机保存失败，请检查浏览器存储权限'); }
        };
        timing.onchange = async () => {
            showTiming(timing.value);
            if (!cfg) return saveDraft();
            if (identity !== key() || start !== epoch || config()?.channel !== cfg.channel) return;
            timing.disabled = true;
            try {
                if (timing.value === 'random') {
                    const current = config();
                    const result = await request(current,'check',{source:current.source});
                    if (!result.randomTiming) throw Error('随机时间需要先更新 Cloudflare 托管服务');
                }
                if (identity !== key() || start !== epoch || config()?.channel !== cfg.channel) return;
                localStorage.setItem(localKey(identity),JSON.stringify({...config(),timing:timing.value}));
                changed();
            } catch (err) { status(err.message); }
            finally {
                showTiming(config()?.timing);
                timing.disabled = false;
            }
        };
        source.onchange = async () => {
            describe();
            if (!cfg) return saveDraft();
            if (identity !== key() || start !== epoch || config()?.channel !== cfg.channel) return;
            source.disabled = true;
            try {
                if (!await authorize({...config(),source:source.value})) return;
                if (identity !== key() || start !== epoch || config()?.channel !== cfg.channel) return;
                localStorage.setItem(localKey(identity),JSON.stringify({...config(),source:source.value}));
                changed();
            } catch (err) { status(err.message); }
            finally {
                source.value = config()?.source || 'cloud';
                describe();
                source.disabled = false;
            }
        };
        address.oninput = address.onchange = () => {
            if (cfg || identity !== key() || start !== epoch) return;
            try {
                const old = sharedConnection(null);
                if (old?.url && old.token && old.token === secret.value && old.url !== address.value) {
                    let same = false;
                    try { same = new URL(old.url).origin === new URL(address.value).origin; } catch {}
                    if (!same) { secret.value = ''; showToken(false); }
                }
                saveDraft(true);
            } catch { status('本机保存失败，请检查浏览器存储权限'); }
        };
        secret.oninput = secret.onchange = () => saveDraft(true);
        intervalField.oninput = intervalField.onchange = limitField.oninput = limitField.onchange = saveDraft;
        field('targets').onchange = () => {
            ids = Array.from(field('targets').querySelectorAll('input:checked'), el => el.value);
            if (!cfg) return saveDraft();
            const current = config();
            if (identity !== key() || start !== epoch || current?.channel !== cfg.channel) return;
            try {
                localStorage.setItem(localKey(identity), JSON.stringify({...current, ids}));
                updateSummary();
                changed();
            } catch {
                refreshTargets?.(current.ids);
                status('无法保存托管窗口');
            }
        };
        field('generate').onclick = () => {
            if (secret.value && !window.confirm('替换当前输入的连接密钥？云端密钥需要另行更新。')) return;
            showToken(false);
            secret.value = generateHostingToken();
            saveDraft(true);
        };
        field('copy').onclick = async () => {
            if (!secret.value) return status('请先生成或填写连接密钥');
            try {
                await navigator.clipboard.writeText(secret.value);
                status('已复制连接密钥');
            } catch {
                secret.focus();
                secret.select();
                status('浏览器未允许自动复制，请手动复制');
            }
        };
        button.onclick = null;
        button.disabled = !cfg;
        refreshTargets = selected => {
            if (identity !== key() || start !== epoch) return;
            ids = selected;
            updateSummary();
            field('targets').replaceChildren();
            if (panel.open) panel.ontoggle();
        };
        panel.ontoggle = async () => {
            if (!panel.open || identity !== key() || start !== epoch) return;
            const app = await prepare();
            if (start !== epoch || identity !== key() || !panel.open) return;
            if (!app) { status('微信加载失败，请收起并重新展开离线托管'); return; }
            const chats = app.wechatData.getChatList();
            pruneTargets(chats);
            field('targets').replaceChildren();
            for (const chat of chats) {
                if (app.chatView._isBlockedSingleChat(chat)) continue;
                const label = document.createElement('label');
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.value = String(chat.id);
                input.checked = ids.includes(input.value);
                input.className = 'wechat-group-contact-checkbox';
                label.append(input, document.createTextNode(' ' + chat.name));
                field('targets').append(label);
            }
            if (cfg) return;
            button.disabled = !field('targets').childElementCount;
            status(button.disabled ? '当前没有可选的微信窗口，请先在微信中建立聊天。' : '');
        };
        if (panel.open) panel.ontoggle();
        if (cfg) {
            button.onclick = async () => {
                if (identity !== key() || start !== epoch) return;
                button.disabled = true;
                if (!window.confirm('确定停止托管并删除云端未领取消息？')) { button.disabled = false; return; }
                await stop();
                button.disabled = false;
                if (identity === key() && !config()) {
                    panel.dataset.bound = '';
                    field('targets').replaceChildren();
                    field('form').hidden = false;
                    field('summary').textContent = '';
                    bind(root);
                }
            };
            return;
        }
        button.onclick = async () => {
            if (!active() || start !== epoch || identity !== key()) return;
            button.disabled = true;
            try {
                let url;
                try { url = new URL(address.value.trim()); } catch { throw Error('请填写有效的 HTTPS 服务地址'); }
                const token = field('token').value.trim();
                const ids = Array.from(field('targets').querySelectorAll('input:checked'), el => el.value);
                let interval = Number(intervalField.value);
                if (timing.value === 'random' && (!Number.isInteger(interval) || interval < 1 || interval > 1440)) interval = 30;
                const limit = Number(field('limit').value);
                if (url.protocol !== 'https:' || url.href !== url.origin + '/') throw Error('请填写 HTTPS 根地址，不含路径或参数');
                if (token.length < 32) throw Error('ACCESS_TOKEN 至少需要 32 位');
                if (!Number.isInteger(interval) || interval < 1 || interval > 1440) throw Error('请求间隔须为 1～1440 分钟的整数');
                if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Error('每日请求上限须为 1～100 的整数');
                if (!ids.length) throw Error('请至少勾选一个微信窗口');
                const entry = { timing:timing.value, source:source.value, url: url.origin, token, ids, interval, limit, channel: crypto.randomUUID() };
                const shared = sharedConnection(null);
                if (shared?.url && shared.token && token === shared.token && url.origin !== new URL(shared.url).origin) {
                    throw Error('服务地址已变更，请重新填写对应的 ACCESS_TOKEN');
                }
                if (!await authorize(entry)) return;
                if (identity !== key() || start !== epoch || !active()) return;
                saveConnection(entry);
                localStorage.setItem(localKey(identity), JSON.stringify(entry));
                await storage.set('wechat_host_channel', entry.channel);
                if (identity !== key() || start !== epoch) return;
                if (config()?.channel !== entry.channel) throw Error('无法保存本机会话设置');
                localStorage.removeItem(draftKey);
                secret.value = '';
                showToken(false);
                reset();
                panel.dataset.bound = '';
                panel.ontoggle = null;
                bind(root);
            } catch (err) { status(err.message); }
            finally { button.disabled = false; }
        };
    }
    function start() {
        window.addEventListener('yzm-memory-context-updated', changed);
        window.addEventListener('online', changed);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (timer) schedule(0);
            } else schedule(0);
        });
        setInterval(() => {
            if (Date.now() - lastBeat >= 120000 && key() && config()) schedule(0);
        }, 30000);
        reset();
    }
    return { start, reset, changed, bind, stop, config, sync, pruneTargets };
}
