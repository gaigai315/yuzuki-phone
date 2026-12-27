/* ========================================================
 *  柚月小手机 (Yuzuki's Little Phone)
 *  作者 (Author): yuzuki
 * 
 * ⚠️ 版权声明 (Copyright Notice):
 * 1. 禁止商业化：本项目仅供交流学习，严禁任何形式的倒卖、盈利等商业行为。
 * 2. 禁止二改发布：严禁未经授权修改代码后作为独立项目二次发布或分发。
 * 3. 禁止抄袭：严禁盗用本项目的核心逻辑、UI设计与相关原代码。
 * 
 * Copyright (c) yuzuki. All rights reserved.
 * ======================================================== */
// ========================================
// 统一 API 管理器 (ApiManager)
// 负责接管手机插件内所有的 AI 请求
// 支持：独立API / 代理直连 / 流式解析 / 原生兜底
// ========================================

import { getMemoryTagFilterInfo } from './tag-filter.js';

const OPENCODE_GO_PROVIDER = 'opencode_go';
const OPENCODE_GO_BASE_URL = 'https://opencode.ai/zen/go/v1';
const OPENCODE_SESSION_SALT_STORAGE_KEY = 'yzp_phone_opencode_session_salt';

export class ApiManager {
    constructor(storage) {
        this.storage = storage;
        this.cachedCsrfToken = null;
        this.csrfTokenCacheTime = 0;
        this.proxyRouteHints = new Map();
        this._activeRequestCount = 0;
        this._tavernSettingsCache = null;
        this._tavernSettingsCacheAt = 0;
        this._tavernSettingsCacheTTL = 30000;
        this._cachedOpenCodeSessionSalt = '';
    }

    getActiveRequestCount() {
        return Math.max(0, parseInt(this._activeRequestCount, 10) || 0);
    }

    isBusy() {
        return this.getActiveRequestCount() > 0;
    }

    _isOfficialOpenCodeGoUrl(apiUrl = '') {
        try {
            const url = new URL(String(apiUrl || '').trim());
            const path = url.pathname.replace(/\/+$/, '').toLowerCase();
            return url.protocol === 'https:'
                && url.hostname.toLowerCase() === 'opencode.ai'
                && (path === '/zen/go' || path.startsWith('/zen/go/'));
        } catch (_error) {
            return false;
        }
    }

    _isSupportedOpenCodeGoBaseUrl(apiUrl = '') {
        if (!this._isOfficialOpenCodeGoUrl(apiUrl)) return false;
        try {
            const path = new URL(apiUrl).pathname.replace(/\/+$/, '').toLowerCase();
            return path === '/zen/go/v1' || path === '/zen/go/v1/chat/completions';
        } catch (_error) {
            return false;
        }
    }

    _isOfficialGeminiApiUrl(apiUrl = '') {
        try {
            return new URL(String(apiUrl || '').trim()).hostname.toLowerCase() === 'generativelanguage.googleapis.com';
        } catch (_error) {
            return false;
        }
    }

    _buildOfficialGeminiModelsUrl(apiUrl = '') {
        const url = new URL(String(apiUrl || '').trim());
        let path = url.pathname.replace(/\/+$/, '');
        path = path.replace(/\/models(?:\/[^/:]+(?::(?:stream)?generateContent)?)?$/i, '');
        if (!/\/v1(?:beta)?$/i.test(path)) path = `${path}/v1beta`;
        url.pathname = `${path}/models`.replace(/\/{2,}/g, '/');
        return url.toString();
    }

    _buildOfficialGeminiGenerateUrl(apiUrl = '', model = '', stream = false) {
        const url = new URL(this._buildOfficialGeminiModelsUrl(apiUrl));
        const normalizedModel = String(model || '').trim().replace(/^models\//i, '');
        const method = stream ? 'streamGenerateContent' : 'generateContent';
        url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodeURIComponent(normalizedModel)}:${method}`;
        if (stream) url.searchParams.set('alt', 'sse');
        return url.toString();
    }

    _stripChatCompletionsPath(apiUrl = '') {
        return String(apiUrl || '').trim().replace(/\/chat\/completions\/?$/i, '').replace(/\/+$/, '');
    }

    _createRandomHex(byteLength = 16) {
        const bytes = new Uint8Array(byteLength);
        const cryptoApi = typeof window !== 'undefined' ? window.crypto : globalThis.crypto;
        if (typeof cryptoApi?.getRandomValues === 'function') {
            cryptoApi.getRandomValues(bytes);
        } else {
            for (let index = 0; index < bytes.length; index += 1) {
                bytes[index] = Math.floor(Math.random() * 256);
            }
        }
        return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
    }

    _getOpenCodeSessionSalt() {
        if (this._cachedOpenCodeSessionSalt) return this._cachedOpenCodeSessionSalt;
        try {
            const stored = String(localStorage.getItem(OPENCODE_SESSION_SALT_STORAGE_KEY) || '').trim();
            if (/^[a-f0-9]{32,128}$/i.test(stored)) {
                this._cachedOpenCodeSessionSalt = stored.toLowerCase();
                return this._cachedOpenCodeSessionSalt;
            }
        } catch (_error) {
            // localStorage 不可用时，本次页面会话仍保持同一个随机盐。
        }

        this._cachedOpenCodeSessionSalt = this._createRandomHex(24);
        try {
            localStorage.setItem(OPENCODE_SESSION_SALT_STORAGE_KEY, this._cachedOpenCodeSessionSalt);
        } catch (_error) {
            // ignore
        }
        return this._cachedOpenCodeSessionSalt;
    }

    _hashOpaqueSession(value = '') {
        const source = String(value || '');
        let h1 = 1779033703;
        let h2 = 3144134277;
        let h3 = 1013904242;
        let h4 = 2773480762;
        for (let index = 0; index < source.length; index += 1) {
            const code = source.charCodeAt(index);
            h1 = Math.imul(h1 ^ code, 597399067);
            h2 = Math.imul(h2 ^ code, 2869860233);
            h3 = Math.imul(h3 ^ code, 951274213);
            h4 = Math.imul(h4 ^ code, 2716044179);
        }
        h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
        h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
        h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
        h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
        h1 ^= h2 ^ h3 ^ h4;
        h2 ^= h1;
        h3 ^= h1;
        h4 ^= h1;
        const hex = [h1, h2, h3, h4]
            .map((part) => (part >>> 0).toString(16).padStart(8, '0'))
            .join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    _getOpenCodeSessionIdentity() {
        try {
            const memorySessionId = String(window.YuzukiMemory?.Storage?.getCurrentSessionId?.() || '').trim();
            if (memorySessionId) return memorySessionId;
        } catch (_error) {
            // 记忆插件未加载时使用小手机自己的酒馆会话标识。
        }

        let context = null;
        try {
            context = this.storage?.getContext?.()
                || ((typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function')
                    ? SillyTavern.getContext()
                    : null);
        } catch (_error) {
            context = null;
        }
        const chatId = String(context?.chatMetadata?.file_name || context?.chatId || context?.chat?.file_name || '').trim();
        if (!chatId) return 'no-active-chat';

        const groupId = String(context?.groupId ?? context?.group?.id ?? '').trim();
        if (groupId) return `group:${groupId}:${chatId}`;

        const character = Array.isArray(context?.characters) ? context.characters[context.characterId] : null;
        const characterId = [
            context?.characterId,
            character?.avatar,
            character?.name,
            context?.name2,
            context?.characterName
        ].map((value) => String(value ?? '').trim()).find(Boolean) || 'unknown-character';
        return `char:${characterId}:${chatId}`;
    }

    _getOpenCodeSessionId() {
        return this._hashOpaqueSession(`${this._getOpenCodeSessionSalt()}\u0000${this._getOpenCodeSessionIdentity()}`);
    }

    _isCommandCodeUrl(apiUrl) {
        try {
            const url = new URL(apiUrl);
            return url.origin === 'https://api.commandcode.ai'
                && ['/provider/v1', '/provider/v1/chat/completions'].includes(url.pathname.replace(/\/+$/, ''));
        } catch {
            return false;
        }
    }

    _getCommandCodeSessionId() {
        return this._hashOpaqueSession('commandcode:' + this._getOpenCodeSessionId());
    }

    _buildIndependentUpstreamHeaders(provider, authHeader = '', apiUrl = '') {
        const headers = { 'Content-Type': 'application/json' };
        if (authHeader) headers.Authorization = authHeader;
        if (provider === OPENCODE_GO_PROVIDER) {
            headers['x-opencode-session'] = this._getOpenCodeSessionId();
        } else if (this._isCommandCodeUrl(apiUrl)) {
            headers['CommandCode-Session-Id'] = this._getCommandCodeSessionId();
        }
        return headers;
    }

    _getProxyHintKey(provider, apiUrl) {
        const normalized = String(apiUrl || '').trim().replace(/\/+$/, '');
        return `${provider}::${normalized}`;
    }

    _getProxyRouteHint(provider, apiUrl) {
        return this.proxyRouteHints.get(this._getProxyHintKey(provider, apiUrl)) || '';
    }

    _setProxyRouteHint(provider, apiUrl, source) {
        if (!provider || !apiUrl || !source) return;
        this.proxyRouteHints.set(this._getProxyHintKey(provider, apiUrl), source);
    }

    _formatError(error, fallback = '未知错误') {
        if (error === undefined || error === null) return fallback;
        if (typeof error === 'string') return error || fallback;
        if (typeof error === 'number' || typeof error === 'boolean') return String(error);

        const parts = [];
        const name = String(error?.name || '').trim();
        const message = String(error?.message || '').trim();
        const status = error?.status || error?.statusCode || error?.code || '';
        const statusText = String(error?.statusText || '').trim();

        if (name) parts.push(name);
        if (message) parts.push(message);
        if (status || statusText) parts.push(`status=${status || '?'}${statusText ? ` ${statusText}` : ''}`);

        try {
            const json = JSON.stringify(error);
            if (json && json !== '{}' && !parts.includes(json)) parts.push(json);
        } catch (_e) {
            // ignore
        }

        const causeText = error?.cause ? this._formatError(error.cause, '') : '';
        if (causeText) parts.push(`cause=${causeText}`);

        return parts.filter(Boolean).join(' | ') || fallback;
    }

    _formatHttpFailureBody(status, rawBody = '') {
        const body = String(rawBody || '').trim();
        const statusMessages = {
            500: '上游服务内部错误',
            502: '上游网关返回无效响应',
            503: '上游服务暂时不可用',
            504: '上游网关响应超时',
            520: '上游源站异常（Cloudflare 520）',
            521: '上游源站拒绝连接（Cloudflare 521）',
            522: '连接上游源站超时（Cloudflare 522）',
            523: '上游源站不可达（Cloudflare 523）',
            524: '上游生成或响应超时（Cloudflare 524）',
            525: '上游 SSL 握手失败（Cloudflare 525）',
            526: '上游 SSL 证书无效（Cloudflare 526）'
        };
        const isHtml = /<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]/i.test(body);
        if (isHtml) return statusMessages[status] || '上游返回了 HTML 错误页';

        if (body) {
            try {
                const parsed = JSON.parse(body);
                const message = parsed?.error?.message || parsed?.message || parsed?.detail || parsed?.error;
                if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 1000);
            } catch (_e) {
                // 不是 JSON 时保留纯文本错误。
            }
            return body.replace(/\s+/g, ' ').slice(0, 1000);
        }
        return statusMessages[status] || '响应体为空';
    }

    _isRouteFallbackFailure(status, rawBody = '') {
        // 只在请求根本未进入生成、且很可能是协议或路由不匹配时换路由。
        // Cloudflare 52x 和普通服务端 5xx 都可能已经进入生成，重发会造成重复调用。
        if ([400, 404, 405, 415, 422].includes(Number(status))) return true;
        return Number(status) === 502
            && !/<!doctype\s+html|<html[\s>]/i.test(String(rawBody || ''))
            && /invalid\s+url|err_invalid_url|failed\s+to\s+parse\s+(?:the\s+)?url|cannot\s+parse\s+url/i.test(String(rawBody || ''));
    }

    _resolvePhoneApiConfig(rawConfig, appId = '') {
        if (!rawConfig || typeof rawConfig !== 'object') return rawConfig;

        const config = { ...rawConfig };
        const profiles = Array.isArray(config.profiles) ? config.profiles : [];
        const routes = (config.appProfileRoutes && typeof config.appProfileRoutes === 'object')
            ? config.appProfileRoutes
            : {};
        const routedName = String(routes[String(appId || '').trim()] || '').trim();
        const activeName = routedName || String(config.activeProfileName || '').trim();
        const activeProfile = activeName
            ? profiles.find((p) => p && String(p.name || '').trim() === activeName)
            : null;

        if (!activeProfile) return config;
        // 全局开关是总闸门：关闭后即使预设里为 true，也必须走酒馆原生 API。
        const globalEnabled = config.useIndependentAPI === true;
        const profileEnabled = activeProfile.useIndependentAPI !== false;

        return {
            ...config,
            useIndependentAPI: globalEnabled && profileEnabled,
            provider: activeProfile.provider || config.provider || 'openai',
            // 预设显式留空时，不能借用其他预设的地址、密钥或模型。
            apiUrl: activeProfile.apiUrl ?? activeProfile.url ?? config.apiUrl ?? '',
            apiKey: activeProfile.apiKey ?? activeProfile.key ?? config.apiKey ?? '',
            model: activeProfile.model ?? config.model ?? '',
            maxTokens: parseInt(activeProfile.maxTokens, 10) || parseInt(config.maxTokens, 10) || 8192,
            temperature: Number.isFinite(Number.parseFloat(activeProfile.temperature))
                ? Number.parseFloat(activeProfile.temperature)
                : (Number.isFinite(Number.parseFloat(config.temperature)) ? Number.parseFloat(config.temperature) : undefined),
            useStream: activeProfile.useStream !== false
        };
    }

    _normalizeRuntimeApiConfig(config) {
        if (!config || typeof config !== 'object') return config;
        return {
            ...config,
            provider: config.provider || 'openai',
            apiUrl: String(config.apiUrl ?? config.url ?? '').trim(),
            apiKey: String(config.apiKey ?? config.key ?? '').trim(),
            model: String(config.model || ''),
            maxTokens: parseInt(config.maxTokens, 10) || 8192,
            temperature: Number.isFinite(Number.parseFloat(config.temperature)) ? Number.parseFloat(config.temperature) : undefined,
            useStream: config.useStream !== false
        };
    }

    _supportsAssistantPrefill(config = {}) {
        const provider = String(config.provider || config.source || '').trim().toLowerCase();
        const model = String(config.model || '').trim().toLowerCase();
        if (!model.includes('gemini')) return true;

        const apiUrl = String(config.apiUrl || config.baseUrl || config.reverseProxy || '').trim();
        const usesOpenAiCompatibility = /\/openai(?:\/|$|[?#])/i.test(apiUrl);
        let usesGeminiNativeApi = provider === 'makersuite' || provider === 'vertexai';
        if (provider === 'gemini' && !usesOpenAiCompatibility) {
            try {
                usesGeminiNativeApi = new URL(apiUrl).hostname.toLowerCase() === 'generativelanguage.googleapis.com';
            } catch (_error) {
                usesGeminiNativeApi = !/\/v1(?:\/|$|[?#])/i.test(apiUrl);
            }
            if (!usesGeminiNativeApi) {
                usesGeminiNativeApi = !/\/v1(?:\/|$|[?#])/i.test(apiUrl);
            }
        }

        if (usesGeminiNativeApi) return false;
        if (model.includes('flash')) return false;
        return true;
    }

    _removeUnsupportedAssistantPrefill(messages, config = {}) {
        if (!Array.isArray(messages) || messages.length === 0 || this._supportsAssistantPrefill(config)) {
            return messages;
        }

        const prefill = messages[messages.length - 1];
        if (prefill?.role !== 'assistant') return messages;

        const normalized = messages.length === 1
            ? [{ ...prefill }]
            : messages.slice(0, -1);
        let lastMessage = normalized[normalized.length - 1];

        // A lone assistant message may be history rather than an artificial prefill.
        // Preserve its content, but move phone metadata to the final user message.
        if (messages.length === 1) {
            delete lastMessage.gaigaiPhoneSignal;
            delete lastMessage.isPhoneMessage;
            delete lastMessage.isVirtualPhoneApiCall;
        }

        if (!lastMessage || lastMessage.role !== 'user') {
            lastMessage = {
                role: 'user',
                content: '请根据以上上下文继续完成当前请求，并直接输出结果。'
            };
            normalized.push(lastMessage);
        }

        if (prefill.gaigaiPhoneSignal) lastMessage.gaigaiPhoneSignal = prefill.gaigaiPhoneSignal;
        if (prefill.isPhoneMessage) lastMessage.isPhoneMessage = true;
        if (prefill.isVirtualPhoneApiCall) lastMessage.isVirtualPhoneApiCall = true;

        console.info(`ℹ️ [ApiManager] ${config.model || 'Gemini'} 不支持 assistant 结尾，已规范化末条请求消息`);
        return normalized;
    }

    _normalizeMessageContentForText(content) {
        if (Array.isArray(content)) {
            return content
                .map((part) => {
                    if (typeof part === 'string') return part;
                    if (part?.type === 'text') return String(part.text || '');
                    if (part?.type === 'image_url') return '[图片]';
                    return '';
                })
                .join('');
        }
        return String(content || '');
    }

    _replacePhoneImageTokens(content, options = {}) {
        const consume = options.consume !== false;
        const pendingImages = (typeof window !== 'undefined' && window.VirtualPhone?._pendingImages)
            ? window.VirtualPhone._pendingImages
            : null;

        if (Array.isArray(content)) return content;
        const text = String(content || '');
        if (!text.includes('__ST_PHONE_IMAGE_')) return text;

        const parts = text.split(/(__ST_PHONE_IMAGE_\d+_[a-z0-9]+__)/g);
        const nextContent = [];
        let replaced = false;

        parts.forEach((part) => {
            if (!part) return;
            if (part.startsWith('__ST_PHONE_IMAGE_') && pendingImages?.[part]) {
                const pendingImage = pendingImages[part];
                const imageUrl = typeof pendingImage === 'string'
                    ? pendingImage
                    : String(pendingImage?.url || pendingImage?.imageUrl || '');
                const imageLabel = typeof pendingImage === 'string'
                    ? ''
                    : String(pendingImage?.label || pendingImage?.name || pendingImage?.description || '').trim();
                if (imageUrl) {
                    const imagePart = { type: 'image_url', image_url: { url: imageUrl } };
                    if (imageLabel) imagePart.phoneImageLabel = imageLabel;
                    nextContent.push(imagePart);
                } else if (imageLabel) {
                    nextContent.push({ type: 'text', text: imageLabel });
                }
                if (consume) delete pendingImages[part];
                replaced = true;
                return;
            }
            if (part.trim()) {
                nextContent.push({ type: 'text', text: part });
            }
        });

        return replaced ? nextContent : text;
    }

    _getImagePartMimeType(part) {
        const url = String(part?.image_url?.url || part?.image_url || '').trim();
        const match = /^data:([^;,]+)[;,]/i.exec(url);
        return match ? match[1].toLowerCase() : '';
    }

    _sanitizeContentForModel(content, options = {}) {
        if (!Array.isArray(content)) return content;

        const unsupportedImageTypes = new Set(['image/gif']);

        return content.flatMap((part) => {
            if (!part || typeof part !== 'object' || part.type !== 'image_url') return [part];

            const mimeType = this._getImagePartMimeType(part);
            if (unsupportedImageTypes.has(mimeType)) {
                const label = String(part.phoneImageLabel || part.imageLabel || part.name || part.description || '').trim();
                return [{ type: 'text', text: label || '[动图/GIF表情]' }];
            }
            return [part];
        });
    }

    _contentToGeminiParts(content) {
        if (!Array.isArray(content)) {
            return [{ text: String(content || '') }];
        }

        const parts = [];
        content.forEach((part) => {
            if (typeof part === 'string') {
                if (part) parts.push({ text: part });
                return;
            }
            if (part?.type === 'text') {
                const text = String(part.text || '');
                if (text) parts.push({ text });
                return;
            }
            if (part?.type === 'image_url') {
                const url = String(part.image_url?.url || '');
                const match = /^data:([^;,]+);base64,(.+)$/i.exec(url);
                const mimeType = String(match?.[1] || '').toLowerCase();
                if (match && mimeType !== 'image/gif') {
                    parts.push({
                        inline_data: {
                            mime_type: match[1],
                            data: match[2]
                        }
                    });
                } else if (match && mimeType === 'image/gif') {
                    const label = String(part.phoneImageLabel || part.imageLabel || part.name || part.description || '').trim();
                    parts.push({ text: label || '[动图/GIF表情]' });
                }
            }
        });

        return parts.length > 0 ? parts : [{ text: '' }];
    }

    _updateGaigaiLastRequestData(messages, meta = {}) {
        try {
            if (!Array.isArray(messages)) return;

            const gaigaiTargets = [];
            if (typeof window !== 'undefined') {
                if (window.Gaigai) gaigaiTargets.push(window.Gaigai);
                try {
                    if (window.top && window.top !== window && window.top.Gaigai) {
                        gaigaiTargets.push(window.top.Gaigai);
                    }
                } catch (e) {
                    // 跨域或不可访问时忽略
                }
            }
            if (gaigaiTargets.length === 0) return;

            const debugChat = messages
                .map((m) => {
                    const role = (m?.role === 'system' || m?.role === 'assistant') ? m.role : 'user';
                    const hasSignal = !!m?.gaigaiPhoneSignal;
                    const content = this._normalizeMessageContentForText(m?.content).trim();

                    // 某些预设会在发送阶段合并/清空内容，必须保留带权限信号的壳消息给记忆插件兜底识别。
                    if (!content && !hasSignal) return null;

                    const item = { role, content: content || '[PHONE_SIGNAL]' };
                    if (m?.name) item.name = m.name;
                    if (m?.isPhoneMessage) item.isPhoneMessage = true;
                    if (hasSignal) item.gaigaiPhoneSignal = m.gaigaiPhoneSignal;
                    return item;
                })
                .filter(Boolean);

            const payload = {
                chat: debugChat,
                timestamp: Date.now(),
                model: meta.model || 'Unknown',
                source: `virtual-phone:${meta.appId || 'phone_online'}`
            };
            gaigaiTargets.forEach((gaigai) => {
                gaigai.lastRequestData = payload;
            });
        } catch (e) {
            console.warn('⚠️ [ApiManager] 同步 lastRequestData 失败:', e);
        }
    }

    _clearGaigaiPhoneSignalFromProbe() {
        try {
            const gaigaiTargets = [];
            if (typeof window !== 'undefined') {
                if (window.Gaigai) gaigaiTargets.push(window.Gaigai);
                try {
                    if (window.top && window.top !== window && window.top.Gaigai) {
                        gaigaiTargets.push(window.top.Gaigai);
                    }
                } catch (e) {
                    // ignore
                }
            }
            if (gaigaiTargets.length === 0) return;

            gaigaiTargets.forEach((gaigai) => {
                const probe = gaigai?.lastRequestData;
                if (!probe || !Array.isArray(probe.chat)) return;
                probe.chat.forEach((msg) => {
                    if (!msg || typeof msg !== 'object') return;
                    if (Object.prototype.hasOwnProperty.call(msg, 'gaigaiPhoneSignal')) {
                        delete msg.gaigaiPhoneSignal;
                    }
                });
            });
        } catch (e) {
            console.warn('⚠️ [ApiManager] 清理手机权限信号失败:', e);
        }
    }

    _hasMemorySignalBridge() {
        try {
            const memoryInfo = getMemoryTagFilterInfo();
            const requestProbe = (typeof window !== 'undefined')
                ? window.YuzukiMemory?.RequestProbe
                : null;
            const hasYuzukiMemoryBridge = memoryInfo.hasYuzukiMemory
                && requestProbe?.installed === true
                && typeof requestProbe.processFetchArgs === 'function'
                && typeof requestProbe.stripTransportMessageMetadata === 'function';

            // 旧版记忆插件通过 Gaigai 全局对象接收同一套手机权限信号。
            return hasYuzukiMemoryBridge || memoryInfo.hasGaigai;
        } catch (e) {
            console.warn('⚠️ [ApiManager] 检测记忆插件失败，本次不发送手机权限信号:', e);
            return false;
        }
    }

    _createPhoneRequestSignal(appId = 'phone_online') {
        try {
            const rawPerms = this.storage.get('phone_memory_permissions');
            const allPerms = rawPerms ? (typeof rawPerms === 'string' ? JSON.parse(rawPerms) : rawPerms) : {};

            const basePerms = { allowSummary: false, allowTable: false, allowVector: false };
            const defaultPermsByApp = {
                wechat: { allowSummary: true, allowVector: true },
                weibo: { allowSummary: true, allowVector: true },
                x: { allowSummary: false, allowTable: false, allowVector: false },
                diary: { allowSummary: true, allowVector: true },
                wangxiang: { allowSummary: true, allowTable: true, allowVector: true },
            story: { allowSummary: false, allowTable: true, allowVector: true },
                games: { allowSummary: false, allowTable: false, allowVector: false },
                honey: { allowSummary: false, allowTable: false, allowVector: false },
                phone_online: { allowSummary: false, allowTable: false, allowVector: false }
            };
            const defaultPerms = { ...basePerms, ...(defaultPermsByApp[appId] || {}) };
            const currentPerms = { ...defaultPerms, ...(allPerms?.[appId] || {}) };

            return {
                appName: appId,
                allowSummary: currentPerms.allowSummary === true,
                allowTable: currentPerms.allowTable === true,
                allowVector: currentPerms.allowVector === true,
                allowPrompt: false
            };
        } catch (e) {
            console.warn('⚠️ [ApiManager] 读取记忆插件权限失败，已回退默认禁用:', e);
            return {
                appName: appId,
                allowSummary: false,
                allowTable: false,
                allowVector: false,
                allowPrompt: false
            };
        }
    }

    _attachPhoneSignalToPayload(payload, phoneSignal = null) {
        if (!payload || typeof payload !== 'object' || !phoneSignal) return payload;
        payload.gaigaiPhoneSignal = phoneSignal;
        payload.isPhoneMessage = true;
        payload.isVirtualPhoneApiCall = true;
        return payload;
    }

    // ========================================
    // 🌐 核心暴露接口
    // ========================================
    /**
     * @param {Array} messages - 构建好的对话数组
     * @param {Object} options - 额外参数（如 signal、temperature）
     * @returns {Promise<Object>} { success: boolean, summary: string, error: string }
     */
    async callAI(messages, options = {}) {
        this._activeRequestCount += 1;
        try {
        // 获取当前调用 AI 的 App 标识，默认 phone_online
        const appId = options.appId || 'phone_online';
        const phoneSignal = this._hasMemorySignalBridge()
            ? this._createPhoneRequestSignal(appId)
            : null;

        // 给最后一条消息打上通行证标记
        if (Array.isArray(messages) && messages.length > 0) {
            const lastMessage = messages[messages.length - 1];
            if (phoneSignal) {
                lastMessage.gaigaiPhoneSignal = phoneSignal;
                lastMessage.isPhoneMessage = true;
                lastMessage.isVirtualPhoneApiCall = true; // 🔥 绝杀：专门贴上手机API专用标签
            } else {
                // 防止调用方复用曾经打过标记的消息对象，把内部元数据带到模型上游。
                delete lastMessage.gaigaiPhoneSignal;
                delete lastMessage.isPhoneMessage;
                delete lastMessage.isVirtualPhoneApiCall;
            }
        }

        // 1. 获取 API 配置 (优先读取 options 中传入的临时配置，用于测试按钮)
        let apiConfig = this._normalizeRuntimeApiConfig(options.overrideApiConfig || null);

        if (!apiConfig) {
            try {
                const phoneConfigRaw = this.storage.get('phone_api_config');
                if (phoneConfigRaw) {
                    const parsed = typeof phoneConfigRaw === 'string' ? JSON.parse(phoneConfigRaw) : phoneConfigRaw;
                    apiConfig = this._normalizeRuntimeApiConfig(this._resolvePhoneApiConfig(parsed, appId));
                } else {
                    const rawConfig = localStorage.getItem('gg_api');
                    if (rawConfig) apiConfig = this._normalizeRuntimeApiConfig(JSON.parse(rawConfig));
                }
            } catch (e) {
                console.warn('⚠️ [ApiManager] 获取API配置失败', e);
            }
        }

        // 📡 同步到记忆插件探针：确保“最后发送内容”可见手机内部请求（微博/微信/日记等）
        this._updateGaigaiLastRequestData(messages, {
            appId,
            model: apiConfig?.model || 'Unknown'
        });

        // 2. 判断是否启用独立 API
        const useIndependentAPI = apiConfig && apiConfig.useIndependentAPI === true;
        const requestStreamEnabled = options.stream !== false && apiConfig?.useStream !== false;
        if (useIndependentAPI) {
            console.log(`🚀 [ApiManager] 智能路由 -> 走向独立 API (流式: ${requestStreamEnabled ? '开' : '关'})`);
            return await this._callIndependentAPI(messages, options, apiConfig, phoneSignal);
        } else {
            console.log(`🔄 [ApiManager] 智能路由 -> 走向酒馆原生 API (流式: ${requestStreamEnabled ? '开' : '关'})`);
            return await this._callTavernAPI(messages, options, phoneSignal, apiConfig);
        }
        } catch (error) {
            console.error('[ApiManager] callAI 异常详情:', {
                name: error?.name,
                message: error?.message,
                status: error?.status || error?.statusCode || error?.code,
                stack: error?.stack,
                raw: error
            });
            return { success: false, error: this._formatError(error, 'API 调用异常') };
        } finally {
            this._activeRequestCount = Math.max(0, this._activeRequestCount - 1);
            // 仅在所有手机请求都结束后，清理探针里的 gaigaiPhoneSignal，
            // 避免后续酒馆正文请求被记忆插件误判为“手机请求”。
            if (this._activeRequestCount === 0) {
                this._clearGaigaiPhoneSignalFromProbe();
            }

            if (window.VirtualPhone) window.VirtualPhone._isInternalRequest = false;
        }
    }

    async _getCachedTavernSettings() {
        const now = Date.now();
        if (this._tavernSettingsCache && now - this._tavernSettingsCacheAt < this._tavernSettingsCacheTTL) {
            return this._tavernSettingsCache;
        }

        const settingsRes = await fetch('/api/settings/get', {
            method: 'POST',
            headers: await this._getJsonRequestHeaders(),
            credentials: 'include',
            body: JSON.stringify({})
        });

        if (!settingsRes.ok) {
            const errText = await settingsRes.text().catch(() => '');
            throw new Error(`无法读取酒馆配置: ${settingsRes.status} ${errText}`.trim());
        }

        const serverData = await settingsRes.json();
        const parsedSettings = typeof serverData?.settings === 'string'
            ? JSON.parse(serverData.settings || '{}')
            : (serverData?.settings || serverData || {});
        this._tavernSettingsCache = parsedSettings;
        this._tavernSettingsCacheAt = now;
        return parsedSettings;
    }

    // ========================================
    // 酒馆原生与独立 API 后端代理共用的流式发送入口
    // ========================================
    // sendRequest 只暴露累计正文，不提供原始分片、结束原因或工具调用。
    async _tryTavernRequestService(payload, options) {
        if (!payload.stream || options.onResponseChunk || options.onStreamEnd || payload.tools?.length) return null;
        let service;
        try {
            service = globalThis.SillyTavern?.getContext?.()?.ChatCompletionService;
        } catch {
            return null;
        }
        if (typeof service?.sendRequest !== 'function') return null;
        const route = JSON.stringify([payload.chat_completion_source, payload.custom_url, payload.reverse_proxy, payload.model]);
        if (this._legacyStreamRoutes?.has(route)) return null;
        const started = Date.now();
        const signal = options.signal;
        let accepted = false;
        let count = 0;
        let text = '';
        let sawThought = false;
        try {
            signal?.throwIfAborted?.();
            console.log('[ApiManager] 使用酒馆 ChatCompletionService.sendRequest', payload.chat_completion_source);
            // 传入已经附加手机隔离标记、预填内容和独立线路参数的最终请求，不套用酒馆预设。
            const stream = await service.sendRequest(payload, false, signal);
            accepted = true;
            console.log('[ApiManager] 酒馆请求服务返回流，等待毫秒数', Date.now() - started);
            const events = typeof stream === 'function' ? stream() : stream;
            if (!events?.[Symbol.asyncIterator]) throw new TypeError('酒馆未返回可迭代的流');
            for await (const event of events) {
                signal?.throwIfAborted?.();
                if (typeof event?.text !== 'string') throw new TypeError('酒馆流分片格式不兼容');
                count++;
                if (!sawThought && event.state?.reasoning) {
                    sawThought = true;
                    console.log('[ApiManager] 首个思考分片，等待毫秒数', Date.now() - started);
                }
                if (!text && event.text) console.log('[ApiManager] 首个正文分片，等待毫秒数', Date.now() - started);
                text = event.text;
            }
            signal?.throwIfAborted?.();
            const summary = text.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
            if (!summary) throw new Error(sawThought ? '酒馆流只返回了思考内容' : '酒馆流未返回正文');
            return { success: true, summary, parsedChunkCount: count, streamCompletedAt: Date.now(), streamEndReason: '酒馆请求服务结束' };
        } catch (error) {
            if (signal?.aborted) return { success: false, aborted: true, error: '已中断发送' };
            // 仅在明确拒绝请求时交回旧路径。502、网络中断或已接收的生成都不能重发。
            const status = Number(/^Got response status (\d{3})$/.exec(error?.message)?.[1]);
            if (!accepted && (status === 401 || status === 403 || this._isRouteFallbackFailure(status))) return null;
            if (accepted && (error instanceof SyntaxError || error instanceof TypeError || (!text && !sawThought))) {
                this._legacyStreamRoutes ??= new Set();
                this._legacyStreamRoutes.add(route);
                console.warn('[ApiManager] 酒馆流格式不兼容，本会话该线路后续请求使用手机解析器');
            }
            console.warn('[ApiManager] 酒馆流式请求失败', { status: status || undefined, accepted, count, elapsedMs: Date.now() - started });
            return { success: false, error: '酒馆流式请求失败: ' + this._formatError(error, '未知错误') };
        }
    }

    async _callTavernAPI(messages, options = {}, phoneSignal = null, apiConfig = null) {
        const enableStream = options.stream !== false && apiConfig?.useStream !== false;
        const isAbortLike = (err = null) => {
            const msg = String(err?.message || err || '').toLowerCase();
            return err?.name === 'AbortError' || err?.statusText === 'abort' || msg.includes('abort');
        };

        try {
            const sourceMessages = Array.isArray(messages) ? messages : [];
            let cleanMessages = sourceMessages
                .map((m, idx) => {
                    const role = m?.role === 'system' || m?.role === 'assistant' ? m.role : 'user';
                    const content = this._replacePhoneImageTokens(m?.content, { consume: true });
                    const textContent = this._normalizeMessageContentForText(content).trim();
                    if (!textContent && (!Array.isArray(content) || content.length === 0)) return null;
                    const normalized = { role, content };
                    if (idx === sourceMessages.length - 1 && m?.gaigaiPhoneSignal) normalized.gaigaiPhoneSignal = m.gaigaiPhoneSignal;
                    if (m?.isPhoneMessage) normalized.isPhoneMessage = true;
                    if (m?.isVirtualPhoneApiCall) normalized.isVirtualPhoneApiCall = true;
                    return normalized;
                })
                .filter(Boolean);

            if (cleanMessages.length === 0) throw new Error('消息数组为空');

            // 🌟 1. 核心修复：向后端请求配置，并正确进行 JSON.parse()
            let parsedSettings = {};
            try {
                parsedSettings = await this._getCachedTavernSettings();
            } catch (settingsError) {
                console.warn('[ApiManager] 读取酒馆配置失败，回退 generateRaw:', this._formatError(settingsError, 'settings/get 失败'));
                return await this._callTavernGenerateRawFallback(
                    cleanMessages,
                    this._resolveResponseLength(null),
                    options,
                    phoneSignal,
                    enableStream,
                    apiConfig
                );
            }
            
            // 兼容不同版本的酒馆设置结构
            let oai = parsedSettings.oai_settings || parsedSettings;
            // 酒馆设置有保存防抖，本地缓存也可能滞后；优先使用当前页面的实时设置。
            try {
                const context = typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null;
                if (context?.chatCompletionSettings) {
                    oai = { ...oai, ...context.chatCompletionSettings };
                }
            } catch (_error) {
                // 旧版酒馆未暴露实时设置时继续使用已保存配置和 DOM。
            }
            const readSetting = (key, elementId = key, fallback = '') =>
                document.getElementById(elementId)?.value ?? oai[key] ?? fallback;
            const readCheckbox = (key, elementId = key) =>
                document.getElementById(elementId)?.checked ?? oai[key] ?? false;

            // 🌟 2. 提取最真实的 Secret ID 和 URL（无视 DOM 掩码）
            const chatSource = document.getElementById('chat_completion_source')?.value || oai.chat_completion_source || 'custom';

            let model = '';
            let reverseProxy = '';
            let apiKey = ''; // 这将装载真实的 Secret ID

            if (chatSource === 'custom') {
                model = oai.custom_model || document.getElementById('custom_model')?.value;
                reverseProxy = oai.custom_url || document.getElementById('custom_url')?.value;
                apiKey = oai.custom_key; 
            } else if (chatSource === 'openrouter') {
                model = oai.openrouter_model || document.getElementById('model_openrouter')?.value;
                reverseProxy = 'https://openrouter.ai/api/v1';
                apiKey = oai.openrouter_key;
            } else if (chatSource === 'claude') {
                model = oai.claude_model || document.getElementById('model_claude')?.value;
                reverseProxy = oai.claude_reverse_proxy || document.getElementById('claude_reverse_proxy')?.value;
                apiKey = oai.claude_key;
            } else if (chatSource === 'vertexai' || chatSource === 'makersuite') {
                model = chatSource === 'makersuite'
                    ? readSetting('google_model', 'model_google_select')
                    : readSetting('vertexai_model', 'model_vertexai_select');
                reverseProxy = readSetting('reverse_proxy', 'openai_reverse_proxy');
                // 服务账号/API Key 由酒馆后端读取；反代只接收专用代理密码。
                apiKey = reverseProxy ? readSetting('proxy_password', 'openai_proxy_access_key') : '';
            } else {
                model = oai.openai_model || document.getElementById('model_openai')?.value;
                reverseProxy = oai.reverse_proxy || document.getElementById('openai_reverse_proxy')?.value;
                apiKey = oai.openai_key;
            }

            const assistantPrefillConfig = {
                provider: chatSource,
                model,
                apiUrl: reverseProxy
            };
            cleanMessages = this._removeUnsupportedAssistantPrefill(cleanMessages, assistantPrefillConfig);

            // 跟随酒馆时只使用酒馆当前响应长度，不接受业务调用覆盖。
            const maxTokens = this._resolveResponseLength({ ...parsedSettings, oai_settings: oai });
            // 🌟 修复：精准读取 OpenAI/Custom 专属的高级参数滑块和后台数据
            const tempCandidates = [document.getElementById('temp_openai')?.value, oai.temp_openai, document.getElementById('temp')?.value, parsedSettings.temp];
            const temperature = tempCandidates.map(v => Number.parseFloat(v)).find(v => Number.isFinite(v)) ?? 1.0;

            const freqPenCandidates = [document.getElementById('freq_pen_openai')?.value, oai.freq_pen_openai];
            const frequency_penalty = freqPenCandidates.map(v => Number.parseFloat(v)).find(v => Number.isFinite(v));

            const presPenCandidates = [document.getElementById('pres_pen_openai')?.value, oai.pres_pen_openai];
            const presence_penalty = presPenCandidates.map(v => Number.parseFloat(v)).find(v => Number.isFinite(v));

            const topPCandidates = [document.getElementById('top_p_openai')?.value, oai.top_p_openai];
            const top_p = topPCandidates.map(v => Number.parseFloat(v)).find(v => Number.isFinite(v));

            // 🌟 3. 组装给后端的 Payload
            const payload = {
                chat_completion_source: chatSource,
                messages: cleanMessages,
                temperature: temperature,
                max_tokens: maxTokens,
                stream: enableStream
            };
            this._attachPhoneSignalToPayload(payload, phoneSignal);

            // 将读取到的高级参数加入 Payload
            if (frequency_penalty !== undefined) payload.frequency_penalty = frequency_penalty;
            if (presence_penalty !== undefined) payload.presence_penalty = presence_penalty;
            if (top_p !== undefined) payload.top_p = top_p;

            if (chatSource === 'makersuite' || chatSource === 'vertexai') {
                payload.include_reasoning = Boolean(readCheckbox('show_thoughts', 'openai_show_thoughts'));
                payload.reasoning_effort = readSetting('reasoning_effort', 'openai_reasoning_effort', 'auto');
            }
            if (chatSource === 'vertexai') {
                // 缺少 auth_mode 时酒馆默认 express，会把 Service Account 误判为缺少 API Key。
                payload.vertexai_auth_mode = readSetting('vertexai_auth_mode', 'vertexai_auth_mode', 'express');
                payload.vertexai_region = readSetting('vertexai_region', 'vertexai_region', 'us-central1');
                payload.vertexai_express_project_id = readSetting('vertexai_express_project_id');
                payload.use_sysprompt = Boolean(readCheckbox('use_sysprompt'));
                payload.custom_prompt_post_processing = readSetting('custom_prompt_post_processing');
                const topK = Number.parseFloat(readSetting('top_k_openai'));
                if (Number.isFinite(topK)) payload.top_k = topK;
                const seed = Number.parseInt(readSetting('seed', 'seed_openai'), 10);
                if (Number.isFinite(seed) && seed >= 0) payload.seed = seed;
            }

            if (model) payload.model = model;
            
            if (reverseProxy) {
                payload.reverse_proxy = reverseProxy;
                if (chatSource === 'custom' && this._isCommandCodeUrl(reverseProxy)) {
                    payload.custom_include_headers = JSON.stringify({ 'CommandCode-Session-Id': this._getCommandCodeSessionId() });
                }
                payload.custom_url = reverseProxy; // 兼容旧版字段
            }
            
            // 注入真实的 Secret ID (如: 87a6c5a1-ba67...)
            if (apiKey) {
                payload.proxy_password = apiKey;
            }

            const requestMessages = cleanMessages.map((message) => ({
                ...message,
                content: this._sanitizeContentForModel(message.content, { provider: chatSource, model })
            }));
            payload.messages = requestMessages;

            console.log(`🚀 [ApiManager] 触发原生 API (模式: ${chatSource}, 模型: ${model || '未指定'}, 代理: ${reverseProxy || '默认'}, 流式: ${enableStream ? '开' : '关'})`);

            const serviceResult = await this._tryTavernRequestService(payload, options);
            if (serviceResult) return serviceResult;

            // 🌟 4. 发送到正确的官方路由
            const endpoint = '/api/backends/chat-completions/generate';
            
            const sendGenerateRequest = async (forceRefresh = false) => fetch(endpoint, {
                method: 'POST',
                headers: await this._getJsonRequestHeaders({ forceRefresh }),
                credentials: 'include',
                body: JSON.stringify(payload),
                signal: options.signal
            });

            let response = await sendGenerateRequest(false);

            if (!response.ok) {
                let errText = await response.text();
                if (this._isUnauthorizedResponse(response.status, errText)) {
                    console.warn('⚠️ [ApiManager] 原生 API 鉴权失败，刷新 CSRF 后重试一次');
                    response = await sendGenerateRequest(true);
                    if (response.ok) {
                        if (enableStream && response.body) {
                            return await this._readUniversalStream(response.body, '[酒馆原生流式]', options.onResponseChunk, options.onStreamEnd, chatSource);
                        }
                        const text = await response.text();
                        options.onResponseChunk?.(text);
                        return this._parseApiResponse(text);
                    }
                    errText = await response.text();
                }
                options.onResponseChunk?.(errText);
                console.error('[ApiManager] 后端返回错误:', response.status, errText);
                if (
                    response.status === 502 &&
                    /invalid url|err_invalid_url|\/chat\/completions/i.test(String(errText || ''))
                ) {
                    console.warn('⚠️ [ApiManager] 检测到后端 URL 解析失败，自动回退到 generateRaw 兜底');
                    return await this._callTavernGenerateRawFallback(cleanMessages, maxTokens, options, phoneSignal, enableStream, assistantPrefillConfig);
                }
                if (this._isUnauthorizedResponse(response.status, errText)) {
                    console.warn('⚠️ [ApiManager] 原生 API 鉴权仍失败，回退 generateRaw');
                    return await this._callTavernGenerateRawFallback(cleanMessages, maxTokens, options, phoneSignal, enableStream, assistantPrefillConfig);
                }
                return { success: false, error: `原生 API 失败: ${response.status} ${errText || ''}`.trim() };
            }

            if (enableStream && response.body) {
                return await this._readUniversalStream(response.body, '[酒馆原生流式]', options.onResponseChunk, options.onStreamEnd, chatSource);
            }

            const responseText = await response.text();
            options.onResponseChunk?.(responseText);
            if (!responseText) return { success: false, error: '原生 API 失败: 响应体为空' };
            return this._parseApiResponse(responseText);

        } catch (e) {
            if (options?.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
            if (isAbortLike(e)) return { success: false, error: '请求被其他插件中断' };
            console.error('[ApiManager] 请求异常:', {
                message: this._formatError(e, '请求异常'),
                stack: e?.stack,
                raw: e
            });
            return { success: false, error: `原生 API 失败: ${this._formatError(e, '请求异常')}` };
        }
    }

    async _callTavernGenerateRawFallback(cleanMessages, maxTokens, options = {}, phoneSignal = null, useStream = true, apiConfig = null) {
        try {
            const resolvedMaxTokens = Number.parseInt(maxTokens, 10);
            if (!Number.isFinite(resolvedMaxTokens) || resolvedMaxTokens <= 0) {
                return { success: false, error: '原生 API 失败: 无法读取酒馆最大回复长度设置' };
            }
            const context = (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function')
                ? SillyTavern.getContext()
                : null;
            if (!context || typeof context.generateRaw !== 'function') {
                return { success: false, error: '原生 API 失败: 无可用 generateRaw 兜底' };
            }

            const normalizedMessages = this._removeUnsupportedAssistantPrefill(cleanMessages, apiConfig || {});
            const safeMessages = Array.isArray(normalizedMessages)
                ? normalizedMessages.map((message) => ({
                    ...message,
                    content: this._sanitizeContentForModel(message.content, { forceGifText: true })
                }))
                : [];

            const generateParams = {
                prompt: safeMessages,
                images: [],
                quiet: true,
                dryRun: false,
                skip_save: true,
                stream: useStream !== false,
                include_world_info: false,
                include_jailbreak: false,
                include_character_card: false,
                include_names: false,
                max_tokens: resolvedMaxTokens,
                length: resolvedMaxTokens,
                stop: [],
                stop_sequence: []
            };
            this._attachPhoneSignalToPayload(generateParams, phoneSignal);

            const result = await context.generateRaw(generateParams);
            let summary = '';
            if (typeof result === 'string') {
                summary = result;
            } else if (result && typeof result === 'object') {
                if (result.error) {
                    const errorMsg = typeof result.error === 'string' ? result.error : JSON.stringify(result.error);
                    return { success: false, error: `原生 API 失败: ${errorMsg}` };
                }
                summary =
                    result?.choices?.[0]?.message?.content ||
                    result?.results?.[0]?.text ||
                    result?.text ||
                    result?.content ||
                    result?.body?.text ||
                    result?.message ||
                    '';
            }

            summary = String(summary || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
            if (!summary) {
                return { success: false, error: '原生 API 失败: generateRaw 返回为空' };
            }
            return { success: true, summary };
        } catch (e) {
            if (options?.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
            return { success: false, error: `原生 API 失败: ${this._formatError(e, 'generateRaw 异常')}` };
        }
    }

    async _callIndependentAPI(messages, options = {}, apiConfig = {}, phoneSignal = null) {
        const model = apiConfig.model || 'gpt-3.5-turbo';
        const provider = apiConfig.provider || 'openai';
        const modelLower = String(model || '').toLowerCase();
        let apiUrl = this._processApiUrl(apiConfig.apiUrl || '', provider);
        const isCommandCode = this._isCommandCodeUrl(apiUrl);
        if (isCommandCode) apiUrl = this._stripChatCompletionsPath(apiUrl);
        const apiKey = String(apiConfig.apiKey || '').trim();
        const configMaxTokens = Number.parseInt(apiConfig?.maxTokens, 10);
        // 独立 API 只使用小手机独立预设中的长度，不接受业务调用覆盖。
        const maxTokens = Number.isFinite(configMaxTokens) && configMaxTokens > 0
            ? configMaxTokens
            : 8192;
        const optionTemperature = Number.parseFloat(options?.temperature);
        const configTemperature = Number.parseFloat(apiConfig?.temperature);
        const temperature = Number.isFinite(optionTemperature)
            ? optionTemperature
            : (Number.isFinite(configTemperature) ? configTemperature : 1.0);
        const enableStream = options.stream !== false && apiConfig.useStream !== false;
        const isOfficialGemini = provider === 'gemini' && this._isOfficialGeminiApiUrl(apiUrl);

        if (provider === OPENCODE_GO_PROVIDER) {
            if (!this._isOfficialOpenCodeGoUrl(apiUrl)) {
                return { success: false, error: `OpenCode Go 类型仅支持官方地址 ${OPENCODE_GO_BASE_URL}。` };
            }
            if (!this._isSupportedOpenCodeGoBaseUrl(apiUrl)) {
                return { success: false, error: `OpenCode Go 仅支持 /chat/completions 协议，Base URL 请填写 ${OPENCODE_GO_BASE_URL}。` };
            }
        }

        const sourceMessages = Array.isArray(messages)
            ? messages
            : [{ role: 'user', content: String(messages || '') }];
        const preserveSystem = ['openai', 'deepseek', 'claude', 'gemini', 'siliconflow', 'proxy_only', 'compatible', OPENCODE_GO_PROVIDER].includes(provider);
        let cleanMessages = sourceMessages.map((m, idx) => {
            const rawContent = this._replacePhoneImageTokens(m?.content, { consume: true });
            const sanitizedRawContent = this._sanitizeContentForModel(rawContent, { provider, model });
            const content = preserveSystem
                ? sanitizedRawContent
                : (m?.role === 'system' ? `[System]: ${this._normalizeMessageContentForText(sanitizedRawContent)}` : sanitizedRawContent);
            const normalized = {
                role: preserveSystem ? (m?.role === 'system' ? 'system' : (m?.role === 'assistant' ? 'assistant' : 'user')) : (m?.role === 'system' ? 'user' : (m?.role || 'user')),
                content
            };

            // 独立 API 路径也必须透传手机权限信号，避免记忆插件误判为“无信号请求”后回退到全注入。
            const isLast = idx === sourceMessages.length - 1;
            if (isLast && m?.gaigaiPhoneSignal) {
                normalized.gaigaiPhoneSignal = m.gaigaiPhoneSignal;
            }
            if (m?.isPhoneMessage) {
                normalized.isPhoneMessage = true;
            }
            if (m?.isVirtualPhoneApiCall) {
                normalized.isVirtualPhoneApiCall = true;
            }
            return normalized;
        });
        cleanMessages = this._removeUnsupportedAssistantPrefill(cleanMessages, apiConfig);

        let authHeader;
        if (apiKey) {
            authHeader = apiKey.startsWith('Bearer ') ? apiKey : `Bearer ${apiKey}`;
        }
        if (isOfficialGemini) {
            authHeader = undefined;
        }

        const parseProxyResponse = async (response, requestStream, label, source) => {
            if (!response.ok) {
                const errText = await response.text();
                options.onResponseChunk?.(errText);
                const tip = response.status === 401
                    ? ' (鉴权失败，请检查 API Key / Bearer 前缀)'
                    : response.status === 404
                        ? ' (后端路由不存在)'
                        : response.status === 500
                            ? ' (后端内部错误)'
                            : '';
                const detail = this._formatHttpFailureBody(response.status, errText);
                const error = new Error(`${label} 失败 ${response.status}${tip}: ${detail}`);
                error.status = response.status;
                error.phoneRetryableRoute = this._isRouteFallbackFailure(response.status, errText);
                throw error;
            }
            // 酒馆的 forwardFetchResponse 只转发响应体和状态码，部分版本不会保留
            // 上游的 text/event-stream 响应头。请求既然明确启用了 stream，就应直接
            // 按流读取，否则 response.text() 会一直等待上游物理断开连接。
            try {
                if (requestStream && response.body) {
                    return await this._readUniversalStream(response.body, `[${label}]`, options.onResponseChunk, options.onStreamEnd, source);
                }
                const text = await response.text();
                options.onResponseChunk?.(text);
                const chunkedResult = this._parseChunkedApiText(text);
                if (chunkedResult) return chunkedResult;
                return this._parseApiResponse(text);
            } catch (error) {
                // HTTP 200 说明上游已经接受并可能完成了生成。此时禁止换路由重发，
                // 否则一次手机操作会产生多次模型请求。
                error.phoneResponseAccepted = true;
                throw error;
            }
        };

        const fetchProxyWithAuthRetry = async (payload, label) => {
            const endpoint = '/api/backends/chat-completions/generate';
            const send = async (forceRefresh = false) => {
                const startedAt = Date.now();
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: await this._getJsonRequestHeaders({ forceRefresh }),
                    body: JSON.stringify(payload),
                    credentials: 'include',
                    signal: options.signal
                });
                console.log(`⏱️ [ApiManager][${label}] 收到响应头: ${response.status}，等待 ${Date.now() - startedAt}ms`);
                return response;
            };

            let response = await send(false);
            if (!response.ok) {
                const clone = response.clone();
                const errText = await clone.text().catch(() => '');
                if (this._isUnauthorizedResponse(response.status, errText)) {
                    console.warn(`⚠️ [ApiManager][${label}] 后端代理鉴权失败，刷新 CSRF 后重试一次`);
                    response = await send(true);
                }
            }
            return response;
        };

        const buildSafetyConfig = () => ([
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'BLOCK_NONE' }
        ]);

        let proxyError = null;
        // Google 官方 Gemini 直接使用其原生 REST 接口。酒馆的 makersuite
        // 代理会改写鉴权与路径，无法可靠兼容新版 authorization API key。
        const useProxy = ['local', 'openai', 'claude', 'proxy_only', 'deepseek', 'siliconflow', 'compatible', 'gemini', OPENCODE_GO_PROVIDER].includes(provider)
            && !isOfficialGemini;
        if (useProxy) {
            try {
                const apiUrlLower = apiUrl.toLowerCase();
                const useProxyGeminiCompat = provider === 'proxy_only'
                    && modelLower.includes('gemini')
                    && !apiUrlLower.includes('127.0.0.1')
                    && !apiUrlLower.includes('localhost')
                    && !apiUrlLower.includes('/v1');
                let targetSource = 'openai';
                if (provider === 'claude') targetSource = 'claude';
                if (provider === 'gemini') targetSource = 'makersuite';
                if (provider === 'proxy_only' || provider === 'local' || provider === OPENCODE_GO_PROVIDER) targetSource = 'custom';
                if (useProxyGeminiCompat) targetSource = 'makersuite';
                if (provider === 'proxy_only' || provider === 'compatible') {
                    const hinted = this._getProxyRouteHint(provider, apiUrl);
                    if (!useProxyGeminiCompat && (hinted === 'custom' || hinted === 'openai')) {
                        targetSource = hinted;
                    }
                }

                if (isCommandCode) targetSource = 'custom';
                let cleanBaseUrl = apiUrl;
                if (provider === OPENCODE_GO_PROVIDER) {
                    cleanBaseUrl = this._stripChatCompletionsPath(cleanBaseUrl);
                }
                if (targetSource === 'openai' && cleanBaseUrl.endsWith('/chat/completions')) {
                    cleanBaseUrl = cleanBaseUrl.replace(/\/chat\/completions\/?$/, '');
                }
                if (targetSource === 'makersuite') {
                    cleanBaseUrl = cleanBaseUrl.replace(/\/chat\/completions\/?$/, '').replace(/\/+$/, '');
                }

                const proxyPayload = {
                    chat_completion_source: targetSource,
                    reverse_proxy: cleanBaseUrl,
                    custom_url: provider === OPENCODE_GO_PROVIDER ? cleanBaseUrl : apiUrl,
                    proxy_password: apiKey,
                    model,
                    messages: cleanMessages,
                    temperature,
                    max_tokens: maxTokens,
                    stream: enableStream,
                    mode: 'chat',
                    instruction_mode: 'chat'
                };
                if (targetSource === 'makersuite') {
                    proxyPayload.maxOutputTokens = maxTokens;
                    proxyPayload.custom_prompt_post_processing = 'strict';
                    proxyPayload.use_makersuite_sysprompt = true;
                }
                this._attachPhoneSignalToPayload(proxyPayload, phoneSignal);

                // 酒馆的 OpenAI 兼容路由会根据 proxy_password 生成鉴权头；
                // custom_include_headers 只属于 custom 路由，并且酒馆后端要求它是 YAML 字符串。
                // JSON 是合法 YAML；直接传对象会被 yaml.parse 静默忽略，导致 Authorization 丢失。
                if (targetSource === 'custom') {
                    proxyPayload.custom_include_headers = JSON.stringify(
                        this._buildIndependentUpstreamHeaders(provider, authHeader, apiUrl)
                    );
                }
                if (modelLower.includes('gemini')) {
                    const safetyConfig = buildSafetyConfig();
                    proxyPayload.gemini_safety_settings = safetyConfig;
                    proxyPayload.safety_settings = safetyConfig;
                    proxyPayload.safetySettings = safetyConfig;
                }

                console.log(`🌐 [ApiManager][后端代理] 目标: ${apiUrl} | 模式: ${targetSource} | 模型: ${model || '未指定'} | 流式: ${enableStream ? '开' : '关'}`);
                let proxyResult = await this._tryTavernRequestService(proxyPayload, options);
                if (!proxyResult) {
                    const proxyResponse = await fetchProxyWithAuthRetry(proxyPayload, '后端代理');
                    proxyResult = await parseProxyResponse(proxyResponse, proxyPayload.stream && enableStream, '后端代理', proxyPayload.chat_completion_source);
                }
                if (proxyResult.success && (provider === 'proxy_only' || provider === 'compatible')) {
                    this._setProxyRouteHint(provider, apiUrl, targetSource);
                }
                return proxyResult;
            } catch (err) {
                proxyError = err;
                if (options.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
            }

            if (proxyError?.phoneResponseAccepted || proxyError?.phoneRetryableRoute === false) {
                return {
                    success: false,
                    error: proxyError?.phoneResponseAccepted
                        ? `独立 API 响应解析失败: ${proxyError.message || '未知错误'}`
                        : `独立 API 请求失败: ${proxyError.message || '未知错误'}`
                };
            }

            // 针对 proxy_only/compatible 做 OpenAI 协议降级重试（兼容 OP/Build 端口）
            if (!isCommandCode && (provider === 'proxy_only' || provider === 'compatible')) {
                if (provider === 'compatible') {
                    try {
                        const customPayload = {
                            chat_completion_source: 'custom',
                            reverse_proxy: apiUrl,
                            custom_url: apiUrl,
                            proxy_password: apiKey,
                            custom_include_headers: JSON.stringify(
                                this._buildIndependentUpstreamHeaders(provider, authHeader, apiUrl)
                            ),
                            model,
                            messages: cleanMessages,
                            temperature,
                            max_tokens: maxTokens,
                            stream: enableStream,
                            mode: 'chat',
                            instruction_mode: 'chat'
                        };
                        this._attachPhoneSignalToPayload(customPayload, phoneSignal);
                        if (modelLower.includes('gemini')) {
                            const safetyConfig = buildSafetyConfig();
                            customPayload.gemini_safety_settings = safetyConfig;
                            customPayload.safety_settings = safetyConfig;
                            customPayload.safetySettings = safetyConfig;
                        }

                        console.log(`🌐 [ApiManager][后端代理-降级Custom] 目标: ${apiUrl} | 模型: ${model || '未指定'} | 流式: ${enableStream ? '开' : '关'}`);
                        const customResponse = await fetchProxyWithAuthRetry(customPayload, '后端代理-降级Custom');
                        const customResult = await parseProxyResponse(customResponse, customPayload.stream && enableStream, '后端代理-降级Custom', customPayload.chat_completion_source);
                        this._setProxyRouteHint(provider, apiUrl, 'custom');
                        return customResult;
                    } catch (customErr) {
                        proxyError = customErr;
                        if (options.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
                    }
                }

                try {
                    // 1. 修正 URL，确保有 /v1
                    let v1Url = apiUrl;
                    if (!v1Url.includes('/v1') && !v1Url.includes('/chat')) {
                        v1Url = `${v1Url.replace(/\/+$/, '')}/v1`;
                    }

                    // 2. 构建标准 OpenAI Payload (移除所有 custom_include_headers 和 authHeader 的手动注入)
                    // 因为 chat_completion_source 为 'openai' 时，酒馆后端会自动处理 proxy_password 生成正确的 Header
                    const retryPayload = {
                        chat_completion_source: 'openai',
                        reverse_proxy: v1Url,
                        proxy_password: apiKey,
                        model: model,
                        messages: cleanMessages,
                        temperature: temperature,
                        max_tokens: maxTokens,
                        stream: enableStream
                    };
                    this._attachPhoneSignalToPayload(retryPayload, phoneSignal);

                    console.log(`🌐 [ApiManager][后端代理-降级OpenAI] 目标: ${v1Url} | 模型: ${model || '未指定'} | 流式: ${enableStream ? '开' : '关'}`);
                    const retryResponse = await fetchProxyWithAuthRetry(retryPayload, '后端代理-降级OpenAI');
                    const retryResult = await parseProxyResponse(retryResponse, retryPayload.stream && enableStream, '后端代理-降级OpenAI', retryPayload.chat_completion_source);
                    this._setProxyRouteHint(provider, apiUrl, 'openai');
                    return retryResult;
                } catch (retryErr) {
                    proxyError = retryErr;
                    if (options.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
                }
            }
        }

        if (useProxy) {
            return {
                success: false,
                error: `酒馆后端代理失败: ${proxyError?.message || '未返回可用响应'}`
            };
        }

        const attemptDirectRequest = async (streamEnabled) => {
            const isGeminiOfficial = isOfficialGemini;
            let directUrl = isGeminiOfficial
                ? this._buildOfficialGeminiGenerateUrl(apiUrl, model, streamEnabled)
                : apiUrl;

            if (!isGeminiOfficial && !directUrl.includes('/chat/completions')) {
                directUrl += '/chat/completions';
            }

            const headers = this._buildIndependentUpstreamHeaders(provider, authHeader, apiUrl);
            if (isGeminiOfficial && apiKey) headers['x-goog-api-key'] = apiKey;

            let requestBody;
            if (isGeminiOfficial) {
                const systemText = cleanMessages
                    .filter((message) => message.role === 'system')
                    .map((message) => this._normalizeMessageContentForText(message.content))
                    .filter(Boolean)
                    .join('\n\n');
                requestBody = {
                    ...(systemText ? { system_instruction: { parts: [{ text: systemText }] } } : {}),
                    contents: cleanMessages.filter((message) => message.role !== 'system').map((m) => ({
                        role: m.role === 'user' ? 'user' : 'model',
                        parts: this._contentToGeminiParts(m.content)
                    })),
                    generationConfig: {
                        temperature,
                        maxOutputTokens: maxTokens
                    },
                    safetySettings: buildSafetyConfig()
                };
            } else {
                requestBody = {
                    model,
                    messages: cleanMessages,
                    temperature,
                    max_tokens: maxTokens,
                    stream: streamEnabled,
                    stop: []
                };
                if (modelLower.includes('gemini')) {
                    requestBody.safety_settings = buildSafetyConfig();
                    requestBody.safetySettings = buildSafetyConfig();
                }
            }
            // Google 会拒绝未声明的顶层/contents 字段；手机权限信号只用于酒馆代理请求。
            if (!isGeminiOfficial) this._attachPhoneSignalToPayload(requestBody, phoneSignal);

            const directResponse = await fetch(directUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(requestBody),
                signal: options.signal
            });

            if (!directResponse.ok) {
                const errText = await directResponse.text();
                options.onResponseChunk?.(errText);
                let statusTip = '';
                if (directResponse.status === 401) statusTip = ' (API密钥无效)';
                else if (directResponse.status === 404) statusTip = ' (接口地址错误)';
                else if (directResponse.status === 429) statusTip = ' (请求被限流)';
                else if (directResponse.status === 502) statusTip = ' (上游网关错误)';
                else if (directResponse.status === 504) statusTip = ' (请求超时)';
                throw new Error(`直连请求失败 ${directResponse.status}${statusTip}: ${errText.substring(0, 1000)}`);
            }

            if (streamEnabled && directResponse.body) {
                return await this._readUniversalStream(directResponse.body, '[浏览器直连]', options.onResponseChunk, options.onStreamEnd);
            }

            const text = await directResponse.text();
            options.onResponseChunk?.(text);
            return this._parseApiResponse(text);
        };

        try {
            if (!enableStream) {
                return await attemptDirectRequest(false);
            }
            try {
                return await attemptDirectRequest(true);
            } catch (streamErr) {
                const shouldRetryAsNonStream =
                    String(streamErr.message || '').includes('流式') ||
                    String(streamErr.message || '').includes('SSE') ||
                    String(streamErr.message || '').includes('Stream');
                if (!shouldRetryAsNonStream) throw streamErr;
                return await attemptDirectRequest(false);
            }
        } catch (directErr) {
            if (options.signal?.aborted) return { success: false, error: '已中断发送', aborted: true };
            const detail = proxyError ? `后端代理: ${proxyError.message}\n直连: ${directErr.message}` : directErr.message;
            return { success: false, error: detail };
        }
    }

    // ========================================
    // 🔧 工具函数库
    // ========================================
    _processApiUrl(url, provider, forModelFetch = false) {
        if (!url) return '';

        if (provider === 'proxy_only') {
            const cleaned = String(url).trim().replace(/\/+$/, '');
            const isLocalUrl = cleaned.includes('127.0.0.1') || cleaned.includes('localhost') || cleaned.includes('0.0.0.0');
            if (isLocalUrl || forModelFetch) {
                return cleaned.replace(/0\.0\.0\.0/g, '127.0.0.1');
            }
            return cleaned.replace(/0\.0\.0\.0/g, '127.0.0.1');
        }

        let normalized = String(url).trim().replace(/\/+$/, '');
        normalized = normalized.replace(/0\.0\.0\.0/g, '127.0.0.1');
        if (provider === OPENCODE_GO_PROVIDER && this._isOfficialOpenCodeGoUrl(normalized)) {
            try {
                const openCodeUrl = new URL(normalized);
                if (openCodeUrl.pathname.replace(/\/+$/, '').toLowerCase() === '/zen/go') {
                    openCodeUrl.pathname = `${openCodeUrl.pathname.replace(/\/+$/, '')}/v1`;
                    normalized = openCodeUrl.href.replace(/\/+$/, '');
                }
            } catch (_error) {
                // 后续由 OpenCode Go 专属校验返回明确错误。
            }
        }
        if (provider !== 'gemini' && provider !== 'claude' && provider !== 'local') {
            const urlParts = normalized.split('/');
            const isRootDomain = urlParts.length <= 3;
            if (!normalized.includes('/v1') && !normalized.includes('/chat') && !normalized.includes('/models') && isRootDomain) {
                normalized += '/v1';
            }
        }
        return normalized;
    }

    _normalizeStreamTextValue(value) {
        if (typeof value === 'string') return value;
        if (typeof value === 'number') return String(value);
        if (Array.isArray(value)) {
            return value.map(part => this._normalizeStreamTextValue(
                part?.text ?? part?.content ?? part?.value ?? part
            )).join('');
        }
        if (value && typeof value === 'object') {
            return this._normalizeStreamTextValue(
                value.text ?? value.content ?? value.value ?? value.parts ?? ''
            );
        }
        return '';
    }

    _extractStreamContent(chunk, readTavernChunk = null) {
        if (!chunk || typeof chunk !== 'object') {
            return {
                content: '',
                contentMode: 'delta',
                reasoning: '',
                reasoningMode: 'delta',
                finishReason: '',
                terminal: false,
                error: null,
                toolCalls: []
            };
        }
        const payload = chunk?.data && typeof chunk.data === 'object'
            && (chunk.data.choices || chunk.data.candidates || chunk.data.error || chunk.data.delta || chunk.data.type)
            ? chunk.data
            : chunk;
        if (payload.error) {
            const errMsg = payload.error.message || JSON.stringify(payload.error);
            return {
                content: '',
                contentMode: 'delta',
                reasoning: '',
                reasoningMode: 'delta',
                finishReason: 'error',
                terminal: true,
                error: errMsg,
                toolCalls: []
            };
        }

        const choice = payload.choices?.[0];
        const candidate = payload.candidates?.[0];
        const finishReason = choice?.finish_reason
            || choice?.finishReason
            || choice?.stop_reason
            || candidate?.finishReason
            || candidate?.finish_reason
            || payload.finish_reason
            || payload.finishReason
            || '';
        if (['safety', 'recitation', 'content_filter'].includes(String(finishReason).toLowerCase())) {
            return {
                content: '',
                contentMode: 'delta',
                reasoning: '',
                reasoningMode: 'delta',
                finishReason,
                terminal: true,
                error: `内容被安全策略拦截 (${finishReason})`,
                toolCalls: []
            };
        }

        const candidateParts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        // 酒馆的 Gemini 解析器只取第一个正文 part，多段正文交给原解析器完整拼接。
        const native = candidateParts.filter(part => !part?.thought && part?.text).length > 1
            ? null : readTavernChunk?.(payload);
        const contentCandidates = [
            { value: choice?.delta?.content, mode: 'delta' },
            { value: choice?.delta?.text, mode: 'delta' },
            { value: choice?.delta?.parts, mode: 'delta' },
            { value: choice?.message?.content, mode: 'snapshot' },
            { value: choice?.text, mode: 'delta' },
            { value: candidateParts.filter(part => !part?.thought), mode: 'delta' },
            { value: typeof payload.delta === 'string' ? payload.delta : payload.delta?.content, mode: 'delta' },
            { value: payload.delta?.message?.content?.text, mode: 'delta' },
            { value: payload.delta?.text, mode: 'delta' },
            { value: payload.content_block?.text, mode: 'delta' },
            { value: payload.response?.output_text, mode: 'snapshot' },
            { value: payload.output_text, mode: 'snapshot' },
            { value: payload.object !== 'chat.completion.chunk' ? payload.content : '', mode: 'snapshot' }
        ];
        const reasoningCandidates = [
            { value: choice?.delta?.reasoning_content, mode: 'delta' },
            { value: choice?.delta?.reasoning, mode: 'delta' },
            { value: choice?.message?.reasoning_content, mode: 'snapshot' },
            { value: choice?.message?.reasoning, mode: 'snapshot' },
            { value: candidateParts.filter(part => part?.thought), mode: 'delta' },
            { value: payload.delta?.thinking, mode: 'delta' }
        ];
        const contentEntry = native?.content
            ? { value: native.content, mode: choice?.message ? 'snapshot' : 'delta' }
            : contentCandidates.find(entry => this._normalizeStreamTextValue(entry.value));
        const reasoningEntry = native?.reasoning
            ? { value: native.reasoning, mode: 'delta' }
            : reasoningCandidates.find(entry => this._normalizeStreamTextValue(entry.value));
        const responseType = String(payload.type || chunk.type || '').trim().toLowerCase();
        const terminal = !!finishReason || [
            'message_stop',
            'response.completed',
            'response.done',
            'response.output_text.done',
            'done'
        ].includes(responseType);

        return {
            content: this._normalizeStreamTextValue(contentEntry?.value),
            contentMode: contentEntry?.mode || 'delta',
            reasoning: this._normalizeStreamTextValue(reasoningEntry?.value),
            reasoningMode: reasoningEntry?.mode || 'delta',
            finishReason,
            terminal,
            error: null,
            toolCalls: this._extractToolCallFragments(payload)
        };
    }

    _mergeStreamText(current = '', incoming = '', mode = 'delta') {
        const existing = String(current || '');
        const next = String(incoming || '');
        if (!next) return existing;
        if (mode !== 'snapshot' || !existing) return existing + next;
        if (existing === next || existing.endsWith(next) || existing.includes(next)) return existing;
        if (next.startsWith(existing) || next.includes(existing)) return next;

        const maxOverlap = Math.min(existing.length, next.length);
        for (let length = maxOverlap; length > 0; length -= 1) {
            if (existing.slice(-length) === next.slice(0, length)) {
                return existing + next.slice(length);
            }
        }
        return existing + next;
    }

    _isTokenLimitFinishReason(finishReason = '') {
        return /^(?:length|max[_\s-]?(?:output[_\s-]?)?tokens?)$/i.test(String(finishReason || '').trim());
    }

    _extractToolCallFragments(payload) {
        if (!payload || typeof payload !== 'object') return [];

        const fragments = [];
        const append = (calls, complete = false) => {
            if (!Array.isArray(calls)) return;
            calls.forEach((call, position) => {
                if (!call || typeof call !== 'object') return;
                const fn = call.function && typeof call.function === 'object'
                    ? call.function
                    : (call.functionCall && typeof call.functionCall === 'object' ? call.functionCall : call);
                const argsValue = fn.arguments ?? fn.args ?? call.arguments ?? call.args;
                const name = String(fn.name || call.name || '').trim();
                if (!name && argsValue === undefined) return;

                let args = '';
                if (typeof argsValue === 'string') {
                    args = argsValue;
                } else if (argsValue !== undefined && argsValue !== null) {
                    try { args = JSON.stringify(argsValue); } catch (_error) { args = String(argsValue || ''); }
                }

                fragments.push({
                    index: Number.isInteger(call.index) ? call.index : position,
                    name,
                    arguments: args,
                    complete
                });
            });
        };

        const choice = payload.choices?.[0] || payload.data?.choices?.[0];
        append(choice?.delta?.tool_calls, false);
        append(choice?.message?.tool_calls, true);
        if (choice?.delta?.function_call) append([choice.delta.function_call], false);
        if (choice?.message?.function_call) append([choice.message.function_call], true);

        const parts = Array.isArray(payload.candidates?.[0]?.content?.parts)
            ? payload.candidates[0].content.parts
            : [];
        append(parts.filter(part => part?.functionCall).map(part => part.functionCall), true);
        return fragments;
    }

    _mergeToolCallFragments(state, fragments = []) {
        fragments.forEach((fragment, position) => {
            const index = Number.isInteger(fragment?.index) ? fragment.index : position;
            const current = state.get(index) || { name: '', arguments: '' };
            const nextArgs = String(fragment?.arguments || '');
            current.name = fragment?.name || current.name;
            if (fragment?.complete) {
                if (nextArgs) current.arguments = nextArgs;
            } else if (nextArgs) {
                current.arguments += nextArgs;
            }
            state.set(index, current);
        });
    }

    _extractFinalResponseToolContent(payloadOrState) {
        const state = payloadOrState instanceof Map ? payloadOrState : new Map();
        if (!(payloadOrState instanceof Map)) {
            this._mergeToolCallFragments(state, this._extractToolCallFragments(payloadOrState));
        }

        for (const call of state.values()) {
            if (!/^emit_complete_response(?:_|$)/i.test(String(call?.name || '').trim())) continue;
            const rawArgs = String(call?.arguments || '').trim();
            if (!rawArgs) continue;
            try {
                const parsed = JSON.parse(rawArgs);
                const content = parsed?.content;
                if (typeof content === 'string' && content.trim()) return content.trim();
                if (Array.isArray(content)) {
                    const normalized = content.map(part => (
                        typeof part === 'string' ? part : String(part?.text || part?.content || '')
                    )).join('').trim();
                    if (normalized) return normalized;
                }
            } catch (_error) {
                // 流式参数尚未完整时继续等待后续分片。
            }
        }
        return '';
    }

    async _getCsrfToken(forceRefresh = false) {
        // 尝试从全局变量获取（兼容部分酒馆版本）
        if (!forceRefresh && typeof window !== 'undefined' && typeof window.getRequestHeaders === 'function') {
            const headers = window.getRequestHeaders();
            if (headers['X-CSRF-Token']) return headers['X-CSRF-Token'];
            if (headers['x-csrf-token']) return headers['x-csrf-token'];
        }

        const now = Date.now();
        if (!forceRefresh && this.cachedCsrfToken && (now - this.csrfTokenCacheTime < 60000)) return this.cachedCsrfToken;
        try {
            const response = await fetch(`/csrf-token?_=${now}`, { credentials: 'include', cache: 'no-store' });
            const data = await response.json();
            this.cachedCsrfToken = data.token;
            this.csrfTokenCacheTime = now;
            return data.token;
        } catch (error) { return ''; }
    }

    async _getJsonRequestHeaders(options = {}) {
        const forceRefresh = options?.forceRefresh === true;
        const headers = {};

        try {
            if (!forceRefresh && typeof window !== 'undefined' && typeof window.getRequestHeaders === 'function') {
                Object.assign(headers, window.getRequestHeaders() || {});
            }
        } catch (_e) {
            // ignore
        }

        headers['Content-Type'] = headers['Content-Type'] || headers['content-type'] || 'application/json';
        if (!headers['X-CSRF-Token'] && !headers['x-csrf-token']) {
            const csrfToken = await this._getCsrfToken(forceRefresh);
            if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
        }

        return headers;
    }

    _isUnauthorizedResponse(status, body = '') {
        const text = String(body || '').toLowerCase();
        return status === 401 || (status === 400 && /unauthori[sz]ed|csrf|forbidden|invalid token/.test(text));
    }

    _resolveContextLength(context, options = {}) {
        const candidates = [
            options?.max_context_length,
            options?.max_context,
            context?.max_context_length,
            context?.max_context,
            context?.maxContextLength,
            context?.maxContext
        ];
        for (const value of candidates) {
            const parsed = Number.parseInt(value, 10);
            if (Number.isFinite(parsed) && parsed > 0) return parsed;
        }
        const responseFallback = Number.parseInt(context?.max_response_length, 10);
        if (Number.isFinite(responseFallback) && responseFallback > 0) return Math.max(2048, responseFallback);
        return 8192;
    }

    _resolveResponseLength(context) {
        const root = context && typeof context === 'object' ? context : {};
        const oai = root.oai_settings && typeof root.oai_settings === 'object'
            ? root.oai_settings
            : root;
        const getDomValue = (id) => (
            typeof document !== 'undefined' ? document.getElementById(id)?.value : undefined
        );
        const configuredCandidates = [
            getDomValue('openai_max_tokens'),
            oai.openai_max_tokens,
            getDomValue('amount_gen'),
            root.amount_gen,
            oai.amount_gen,
            root.max_response_length,
            oai.max_response_length,
            root.max_length,
            root.maxLength
        ];
        for (const value of configuredCandidates) {
            const parsed = Number.parseInt(value, 10);
            if (Number.isFinite(parsed) && parsed > 0) return parsed;
        }
        throw new Error('无法读取酒馆最大回复长度设置');
    }

    _parseOpenAIModelsResponse(data) {
        if (typeof data === 'string') {
            try { data = JSON.parse(data); } catch { return []; }
        }
        if (!data) return [];

        const candidates = [];
        const queue = [{ node: data, depth: 0 }];
        while (queue.length > 0) {
            const { node, depth } = queue.shift();
            if (depth > 3) continue;
            if (Array.isArray(node)) {
                candidates.push(node);
                continue;
            }
            if (!node || typeof node !== 'object') continue;
            for (const key of Object.keys(node)) {
                if (key === 'error' || key === 'usage' || key === 'created') continue;
                queue.push({ node: node[key], depth: depth + 1 });
            }
        }

        let bestArray = [];
        let maxScore = -1;
        for (const arr of candidates) {
            if (!Array.isArray(arr) || arr.length === 0) continue;
            const sampleSize = Math.min(arr.length, 5);
            let valid = 0;
            for (let i = 0; i < sampleSize; i++) {
                const item = arr[i];
                if (typeof item === 'string') valid++;
                else if (item && typeof item === 'object' && ('id' in item || 'model' in item || 'name' in item || 'displayName' in item || 'slug' in item)) valid++;
            }
            if (!valid) continue;
            const score = (valid / sampleSize) * 1000 + arr.length;
            if (score > maxScore) {
                maxScore = score;
                bestArray = arr;
            }
        }

        try {
            bestArray = bestArray.filter((m) => {
                const methods = m && typeof m === 'object' ? m.supportedGenerationMethods : undefined;
                return Array.isArray(methods) ? methods.includes('generateContent') : true;
            });
        } catch { }

        const mapped = bestArray
            .filter((m) => m && (typeof m === 'string' || typeof m === 'object'))
            .map((m) => {
                if (typeof m === 'string') return { id: m, name: m };
                let id = m.id || m.name || m.model || m.slug || '';
                if (typeof id === 'string' && id.startsWith('models/')) id = id.replace(/^models\//, '');
                const name = m.displayName || m.name || m.id || id || undefined;
                return id ? { id, name } : null;
            })
            .filter(Boolean);

        const seen = new Set();
        const deduped = mapped.filter((m) => {
            if (seen.has(m.id)) return false;
            seen.add(m.id);
            return true;
        });
        deduped.sort((a, b) => a.id.localeCompare(b.id));
        return deduped;
    }

    _parseApiResponse(rawData) {
        let data = rawData;
        if (typeof data === 'string') {
            const chunkedResult = this._parseChunkedApiText(data);
            if (chunkedResult) return chunkedResult;
            try {
                data = JSON.parse(data);
            } catch {
                const plain = String(data || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
                if (!plain) throw new Error('API 返回内容为空');
                return { success: true, summary: plain };
            }
        }

        if (!data || typeof data !== 'object') {
            throw new Error('API 返回格式异常');
        }
        if (data.error) {
            throw new Error(data.error.message || JSON.stringify(data.error));
        }
        if (this._looksLikeStreamChunk(data)) {
            const { content, reasoning, finishReason, error, toolCalls } = this._extractStreamContent(data);
            if (error) throw new Error(error);
            const toolCallState = new Map();
            this._mergeToolCallFragments(toolCallState, toolCalls);
            const summary = String(content || this._extractFinalResponseToolContent(toolCallState) || '')
                .replace(/<think>[\s\S]*?<\/think>/gi, '')
                .replace(/^[\s\S]*?<\/think>/i, '')
                .trim();
            if (summary) {
                const truncated = this._isTokenLimitFinishReason(finishReason);
                return {
                    success: true,
                    summary: truncated
                        ? `${summary}\n\n[⚠️ 内容已因达到最大Token限制而截断]`
                        : summary,
                    truncated
                };
            }
            if (reasoning && String(reasoning).trim()) {
                const suffix = this._isTokenLimitFinishReason(finishReason)
                    ? '，可能是 max_tokens 太小，模型把输出额度用在思考过程里'
                    : '';
                throw new Error(`API 只返回了 reasoning_content，未返回正文内容${suffix}`);
            }
            throw new Error('API 返回流式分片但正文为空');
        }

        const maybeArrayContent = data?.choices?.[0]?.message?.content;
        const normalizedArrayContent = Array.isArray(maybeArrayContent)
            ? maybeArrayContent.map((part) => String(part?.text || part?.content || '')).join('')
            : '';

        let content =
            data?.choices?.[0]?.message?.content ||
            data?.choices?.[0]?.text ||
            data?.data?.choices?.[0]?.message?.content ||
            data?.data?.choices?.[0]?.text ||
            data?.candidates?.[0]?.content?.parts?.[0]?.text ||
            data?.content?.[0]?.text ||
            data?.results?.[0]?.text ||
            data?.text ||
            data?.output_text ||
            data?.response ||
            normalizedArrayContent ||
            this._extractFinalResponseToolContent(data) ||
            '';

        content = String(content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
        const finishReason = data?.choices?.[0]?.finish_reason || data?.data?.choices?.[0]?.finish_reason || data?.candidates?.[0]?.finishReason || '';
        if (!content) {
            if (finishReason === 'safety' || finishReason === 'content_filter' || finishReason === 'SAFETY') {
                throw new Error('内容被安全策略拦截');
            }
            throw new Error('API 返回内容为空');
        }
        return {
            success: true,
            summary: content,
            truncated: this._isTokenLimitFinishReason(finishReason)
        };
    }

    _looksLikeStreamChunk(data) {
        if (!data || typeof data !== 'object') return false;
        if (String(data.object || '').includes('chat.completion.chunk')) return true;
        if (data.choices?.[0] || data.data?.choices?.[0]) return true;
        if (data.candidates?.[0] || data.data?.candidates?.[0]) return true;
        return !!(data.delta || data.content_block || data.contentBlock);
    }

    _isCompleteStreamPayload(value = '') {
        const source = String(value || '').trim();
        if (!source) return false;
        if (source === '[DONE]') return true;
        try {
            JSON.parse(source);
            return true;
        } catch (_error) {
            return false;
        }
    }

    _createSseEventParser(onPayload) {
        let lineBuffer = '';
        let eventName = '';
        let dataLines = [];

        const dispatch = () => {
            if (dataLines.length || eventName) onPayload(dataLines.join('\n'), eventName);
            eventName = '';
            dataLines = [];
        };
        const processLine = (rawLine) => {
            const line = String(rawLine || '');
            if (!line) {
                dispatch();
                return;
            }
            if (line.startsWith(':')) return;

            const separator = line.indexOf(':');
            const field = (separator >= 0 ? line.slice(0, separator) : line).trim();
            let value = separator >= 0 ? line.slice(separator + 1) : '';
            if (value.startsWith(' ')) value = value.slice(1);
            if (field === 'event') {
                if (dataLines.length) dispatch();
                eventName = value.trim();
                return;
            }
            if (field === 'data') {
                if (value.trim() === '[DONE]') {
                    if (dataLines.length) dispatch();
                    onPayload('[DONE]', eventName);
                    eventName = '';
                    dataLines = [];
                    return;
                }
                const previousPayload = dataLines.join('\n');
                if (dataLines.length
                    && this._isCompleteStreamPayload(previousPayload)
                    && /^\s*(?:\{|\[|\[DONE\])/.test(value)) {
                    dispatch();
                }
                dataLines.push(value);
                return;
            }
            if (field === 'id' || field === 'retry') return;

            const plain = line.trim();
            if (/^[{[]/.test(plain)) {
                if (dataLines.length) dispatch();
                onPayload(plain, '');
            }
        };
        const feed = (value = '', flush = false) => {
            lineBuffer += String(value || '');
            let cursor = 0;
            for (let index = 0; index < lineBuffer.length; index += 1) {
                const char = lineBuffer[index];
                if (char !== '\n' && char !== '\r') continue;
                if (char === '\r' && index === lineBuffer.length - 1 && !flush) break;
                processLine(lineBuffer.slice(cursor, index));
                if (char === '\r' && lineBuffer[index + 1] === '\n') index += 1;
                cursor = index + 1;
            }
            lineBuffer = lineBuffer.slice(cursor);
            if (flush) {
                if (lineBuffer) processLine(lineBuffer);
                lineBuffer = '';
                dispatch();
            }
        };
        return { feed };
    }

    _parseStreamJsonValues(value = '') {
        const source = String(value || '').trim();
        if (!source) return { values: [], malformedCount: 0 };

        const parseSingle = (candidate) => {
            try {
                return { success: true, value: JSON.parse(candidate) };
            } catch (_error) {
                return { success: false, value: null };
            }
        };
        const direct = parseSingle(source);
        if (direct.success) return { values: [direct.value], malformedCount: 0 };

        const compact = source.includes('\n') ? source.replace(/\r?\n/g, '') : source;
        if (compact !== source) {
            const compactResult = parseSingle(compact);
            if (compactResult.success) return { values: [compactResult.value], malformedCount: 0 };
        }

        const values = [];
        let malformedCount = 0;
        let start = -1;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let index = 0; index < compact.length; index += 1) {
            const char = compact[index];
            if (inString) {
                if (escaped) escaped = false;
                else if (char === '\\') escaped = true;
                else if (char === '"') inString = false;
                continue;
            }
            if (char === '"') {
                inString = true;
                continue;
            }
            if (char === '{' || char === '[') {
                if (depth === 0) start = index;
                depth += 1;
                continue;
            }
            if (char !== '}' && char !== ']') continue;
            if (depth > 0) depth -= 1;
            if (depth !== 0 || start < 0) continue;
            const candidate = compact.slice(start, index + 1);
            start = -1;
            const parsed = parseSingle(candidate);
            if (parsed.success) values.push(parsed.value);
            else malformedCount += 1;
        }
        if (values.length === 0) malformedCount = Math.max(1, malformedCount);
        return { values, malformedCount };
    }

    _extractMalformedStreamText(value = '') {
        const raw = String(value || '').trim();
        if (!raw || raw.includes('[DONE]')) return { content: '', reasoning: '' };

        const readJsonStringField = (field) => {
            const match = raw.match(new RegExp(`"${field}"\\s*:\\s*"([^"\\\\]*(?:\\\\.[^"\\\\]*)*)"`));
            if (!match?.[1]) return '';
            try {
                return JSON.parse(`"${match[1]}"`);
            } catch (_error) {
                return match[1];
            }
        };

        const content = readJsonStringField('content') || readJsonStringField('text');
        const reasoning = readJsonStringField('reasoning_content');
        const plainText = !content && !reasoning && !/^[{[]/.test(raw) ? raw : '';
        return { content: content || plainText, reasoning };
    }

    _createStreamCollector(logPrefix = '', readTavernChunk = null) {
        const startedAt = Date.now();
        const state = {
            fullText: '',
            fullReasoning: '',
            toolCallState: new Map(),
            truncated: false,
            sawDone: false,
            sawTerminalEvent: false,
            sawPayload: false,
            finishReason: '',
            parsedChunkCount: 0,
            malformedChunkCount: 0,
            parseErrors: []
        };
        const appendChunk = (chunk) => {
            const extracted = this._extractStreamContent(chunk, readTavernChunk);
            const {
                content,
                contentMode,
                reasoning,
                reasoningMode,
                finishReason,
                terminal,
                error,
                toolCalls
            } = extracted;
            if (error) throw new Error(`${logPrefix} ${error}`.trim());
            const meaningful = this._looksLikeStreamChunk(chunk)
                || !!content
                || !!reasoning
                || !!finishReason
                || !!terminal
                || toolCalls.length > 0;
            if (!meaningful) return;

            state.sawPayload = true;
            state.parsedChunkCount += 1;
            if (finishReason) state.finishReason = String(finishReason);
            if (this._isTokenLimitFinishReason(finishReason)) state.truncated = true;
            if (terminal) state.sawTerminalEvent = true;
            if (logPrefix && reasoning && !state.fullReasoning) {
                console.log(`⏱️ [ApiManager]${logPrefix} 首个思考分片（开始读流后）: ${Date.now() - startedAt}ms`);
            }
            if (logPrefix && content && !state.fullText) {
                console.log(`⏱️ [ApiManager]${logPrefix} 首个正文分片（开始读流后）: ${Date.now() - startedAt}ms`);
            }
            state.fullText = this._mergeStreamText(state.fullText, content, contentMode);
            state.fullReasoning = this._mergeStreamText(state.fullReasoning, reasoning, reasoningMode);
            this._mergeToolCallFragments(state.toolCallState, toolCalls);
        };
        const accept = (payload = '', eventName = '') => {
            const jsonText = String(payload || '').trim();
            const normalizedEventName = String(eventName || '').trim().toLowerCase();
            if (jsonText === '[DONE]') {
                state.sawDone = true;
                return;
            }
            if (normalizedEventName === 'error') {
                throw new Error(jsonText || '流式响应返回 error 事件');
            }
            if (!jsonText) {
                if (['message_stop', 'response.completed', 'response.done', 'done'].includes(normalizedEventName)) {
                    state.sawTerminalEvent = true;
                }
                return;
            }

            const parsed = this._parseStreamJsonValues(jsonText);
            state.malformedChunkCount += parsed.malformedCount;
            if (parsed.values.length > 0) {
                try {
                    parsed.values.forEach(value => {
                        (Array.isArray(value) ? value : [value]).forEach(appendChunk);
                    });
                    return;
                } catch (error) {
                    if (/安全策略|内容被|unauthori|csrf|forbidden/i.test(String(error?.message || ''))) throw error;
                    state.parseErrors.push(String(error?.message || '无法解析流事件'));
                }
            }

            const fallback = this._extractMalformedStreamText(jsonText);
            if (fallback.content || fallback.reasoning) {
                state.sawPayload = true;
                state.fullText = this._mergeStreamText(state.fullText, fallback.content, 'delta');
                state.fullReasoning = this._mergeStreamText(state.fullReasoning, fallback.reasoning, 'delta');
                return;
            }
            state.parseErrors.push('无法解析流事件');
        };
        const result = () => ({
            fullText: state.fullText,
            fullReasoning: state.fullReasoning,
            toolContent: this._extractFinalResponseToolContent(state.toolCallState),
            truncated: state.truncated,
            sawDone: state.sawDone,
            sawTerminalEvent: state.sawTerminalEvent,
            sawPayload: state.sawPayload,
            finishReason: state.finishReason,
            parsedChunkCount: state.parsedChunkCount,
            malformedChunkCount: state.malformedChunkCount,
            parseError: state.parseErrors[0] || ''
        });
        return { accept, result, isDone: () => state.sawDone };
    }

    _parseChunkedApiText(rawText) {
        const source = String(rawText || '').trim();
        if (!source) return null;

        const collector = this._createStreamCollector();
        const parser = this._createSseEventParser(collector.accept);
        parser.feed(source, true);
        const parsed = collector.result();
        if (!parsed.sawPayload) {
            if (parsed.sawDone) throw new Error('流式传输返回为空');
            return null;
        }

        let summary = String(parsed.fullText || parsed.toolContent || '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .replace(/^[\s\S]*?<\/think>/i, '')
            .trim();
        if (summary) {
            if (parsed.truncated) summary += '\n\n[⚠️ 内容已因达到最大Token限制而截断]';
            return {
                success: true,
                summary,
                truncated: parsed.truncated,
                finishReason: parsed.finishReason,
                parsedChunkCount: parsed.parsedChunkCount,
                malformedChunkCount: parsed.malformedChunkCount,
                rawResponseLength: source.length,
                reachedProtocolEnd: parsed.sawDone,
                sawTerminalEvent: parsed.sawTerminalEvent
            };
        }
        if (parsed.fullReasoning && String(parsed.fullReasoning).trim()) {
            const suffix = parsed.truncated
                ? '，可能是 max_tokens 太小，模型把输出额度用在思考过程里'
                : '';
            throw new Error(`API 只返回了 reasoning_content，未返回正文内容${suffix}`);
        }
        throw new Error('API 返回流式分片但正文为空');
    }

    // 与酒馆正文和 ChatCompletionService 共用分片解析，保留本插件的请求、结束标记和路由降级逻辑。
    async _getTavernStreamReader(source) {
        if (!source || !globalThis.SillyTavern?.getContext) return null;
        try {
            const { getStreamingReply } = await import('../../../../openai.js');
            if (typeof getStreamingReply !== 'function') return null;
            const options = { chatCompletionSource: source, overrideShowThoughts: true };
            return payload => {
                const state = { reasoning: '', images: [], signature: '', toolSignatures: {} };
                const content = getStreamingReply(payload, state, options);
                return { content: typeof content === 'string' ? content : '', reasoning: state.reasoning };
            };
        } catch {
            return null;
        }
    }

    async _readUniversalStream(body, logPrefix = '', onResponseChunk = null, onStreamEnd = null, source = '') {
        let readChunk = await this._getTavernStreamReader(source);
        const reader = body.getReader();
        const decoder = new TextDecoder('utf-8');
        const streamReadStartedAt = Date.now();
        const collector = this._createStreamCollector(logPrefix, payload => {
            try {
                return readChunk?.(payload);
            } catch {
                // 当前流不兼容时就地回退，不能重新发起生成。
                readChunk = null;
                return null;
            }
        });
        const parser = this._createSseEventParser(collector.accept);
        let rawResponse = '';
        let sawFirstChunk = false;
        let reachedProtocolEnd = false;
        let streamEndReason = '读取失败或中断';

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (value?.byteLength && !sawFirstChunk) {
                    sawFirstChunk = true;
                    console.log(`⏱️ [ApiManager]${logPrefix} 收到首个流分片: ${Date.now() - streamReadStartedAt}ms`);
                }
                if (done) {
                    const tail = `${value ? decoder.decode(value, { stream: true }) : ''}${decoder.decode()}`;
                    if (tail) {
                        onResponseChunk?.(tail);
                        rawResponse += tail;
                    }
                    parser.feed(tail, true);
                    break;
                }

                const decoded = value ? decoder.decode(value, { stream: true }) : '';
                if (decoded) {
                    onResponseChunk?.(decoded);
                    rawResponse += decoded;
                    parser.feed(decoded, false);
                }
                if (collector.isDone()) break;
            }

            const parsed = collector.result();
            reachedProtocolEnd = parsed.sawDone;
            const isSseResponse = /(^|\r?\n)\s*(?:data:|event:)/.test(rawResponse);
            streamEndReason = reachedProtocolEnd
                ? '收到 [DONE]'
                : (parsed.sawTerminalEvent
                    ? (parsed.finishReason ? `收到结束事件 (${parsed.finishReason})` : '收到结束事件')
                    : (isSseResponse ? '响应体关闭（未收到 [DONE]）' : '响应体关闭（非 SSE 响应）'));
            onStreamEnd?.(streamEndReason);

            if (reachedProtocolEnd) {
                console.log(`⏱️ [ApiManager]${logPrefix} 收到 [DONE]: ${Date.now() - streamReadStartedAt}ms`);
            }

            let summary = String(parsed.fullText || parsed.toolContent || '')
                .replace(/<think>[\s\S]*?<\/think>/gi, '')
                .replace(/^[\s\S]*?<\/think>/i, '')
                .trim();
            if (!summary && !parsed.fullReasoning && rawResponse.trim() && !isSseResponse) {
                return {
                    ...this._parseApiResponse(rawResponse),
                    streamCompletedAt: Date.now(),
                    streamEndReason,
                    finishReason: parsed.finishReason,
                    parsedChunkCount: parsed.parsedChunkCount,
                    malformedChunkCount: parsed.malformedChunkCount,
                    rawResponseLength: rawResponse.length
                };
            }
            if (!summary && parsed.fullReasoning && String(parsed.fullReasoning).trim()) {
                throw new Error(`API 只返回了 reasoning_content，未返回正文内容${parsed.truncated ? '，可能是 max_tokens 太小，模型把输出额度用在思考过程里' : ''}`);
            }
            if (parsed.truncated && summary) {
                summary += '\n\n[⚠️ 内容已因达到最大Token限制而截断]';
            }
            if (!summary) throw new Error('流式传输返回为空');
            return {
                success: true,
                summary,
                truncated: parsed.truncated,
                streamCompletedAt: Date.now(),
                streamEndReason,
                finishReason: parsed.finishReason,
                parsedChunkCount: parsed.parsedChunkCount,
                malformedChunkCount: parsed.malformedChunkCount,
                rawResponseLength: rawResponse.length
            };
        } finally {
            if (streamEndReason === '读取失败或中断') onStreamEnd?.(streamEndReason);
            if (reachedProtocolEnd) {
                try {
                    // [DONE] 已确认协议层完成。取消仍未物理结束的响应体，通知酒馆后端
                    // 释放对应的上游流，避免连续请求耗尽浏览器连接池。
                    await reader.cancel();
                    console.log(`⏱️ [ApiManager]${logPrefix} 已释放完成的流连接`);
                } catch (_e) {
                    // 响应体可能已在 [DONE] 后自行结束，忽略重复关闭错误。
                }
            }
            reader.releaseLock();
        }
    }
}
