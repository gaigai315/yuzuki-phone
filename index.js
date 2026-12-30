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
// 虚拟手机互动系统
// SillyTavern 扩展插件
// ========================================

import { createHosting } from './config/offline-wechat.js?v=20261230-shared-connection';
import { captureWechatPaymentState, parseWechatGroupRedPacket, parseWechatPaymentAction } from './apps/wechat/payment-action.js';
import { getTavernUserAvatarCandidates } from './apps/wechat/user-avatar.js';
import { resolveOfflineWechatCallDecisions } from './apps/wechat/offline-call-decision.js?v=20261120-story-call-end';
import { tokenizeWangxiangTaskTags } from './apps/wangxiang/wangxiang-task-parser.js';
import { PhoneCallData, parseSmsMessagesFromText } from './apps/phone/phone-data.js';
import { showIncomingSmsPopup } from './apps/phone/sms-popup.js';
import {
    acceptWechatFriendRequest,
    parseWechatFriendRequests
} from './apps/wechat/friend-request.js?v=20261027-offline-friend-request';
import {
    acceptWechatGroupInvitation,
    findWechatInvitationFriend,
    findWechatInvitedGroup,
    isWechatGroupInvitationCurrent,
    parseWechatGroupInvitations
} from './apps/wechat/group-invitation.js?v=20261118-offline-group-invitation';
import {
    getPhoneFloatingEntryReceiptFile,
    PHONE_FLOATING_ENTRY_DEFAULT_STYLE,
    PhoneFloatingEntry
} from './phone/floating-entry.js';
import {
    getOfflineWechatPaymentLedgerCopy,
    markCompleteOfflineWechatPaymentBoundaries,
    parseOfflineWechatPayments,
    renderOfflineWechatPaymentReceipt
} from './apps/wechat/offline-payment.js?v=1.6.1&r=20261011-payment-boundaries-and-flexible-years';
import { parseWechatVoiceContent } from './apps/wechat/voice-text.js';
import { parseWechatFile, formatWechatFile, tokenizeWechatFiles } from './apps/wechat/file-message.js';
import { StoryImageAutoScheduler } from './apps/album/story-image-auto-scheduler.js';
import { createPublicImageAPI } from './config/public-image-api.js?v=1';
import { buildInlineReplyWechatList } from './apps/wechat/inline-reply-order.js';
import {
    combineMofoBeautifyTemplate,
    escapeMofoHtml,
    scopeMofoCss,
    splitMofoBeautifyTemplate
} from './apps/mofo/mofo-renderer.js';

const ST_PHONE_BASE_URL = new URL('./', import.meta.url).href;
const ST_PHONE_VERSION = '1.7.4';
const ST_PHONE_CSS_REVISION = '20261206-call-suspend';
const ST_PHONE_APP_SWIPE_REVISION = '20261129-worldbook-settings';
const ST_PHONE_CALL_MODULE_REVISION = '20261206-call-suspend';
const ST_PHONE_ALBUM_MODULE_REVISION = '20261201-album-bulk-delete';
const ST_PHONE_WECHAT_MODULE_REVISION = '20261230-snapshot-reopen';
const ST_PHONE_WEIBO_MODULE_REVISION = '20261129-worldbook-settings';
const ST_PHONE_X_MODULE_REVISION = '20261129-worldbook-settings';
const ST_PHONE_HONEY_ASSET_REVISION = '20261129-worldbook-settings';
const ST_PHONE_WANGXIANG_MODULE_REVISION = '20261129-worldbook-settings';
const ST_PHONE_GLOBAL_CSS_URL = new URL(`./phone.css?v=${ST_PHONE_VERSION}&r=${ST_PHONE_CSS_REVISION}`, import.meta.url).href;
const ST_PHONE_REGULAR_FONT_URL = new URL('./assets/vendor/fontawesome/fa-regular-400.woff2', import.meta.url).href;
const ST_PHONE_HONEY_MODULE_URL = new URL(`./apps/honey/honey-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_HONEY_ASSET_REVISION}`, import.meta.url).href;
const ST_PHONE_HONEY_CSS_URL = new URL(`./apps/honey/honey.css?v=${ST_PHONE_VERSION}&r=${ST_PHONE_HONEY_ASSET_REVISION}`, import.meta.url).href;
const ST_PHONE_HONEY_THEME_URL = new URL('./apps/honey/honeyzt.png', import.meta.url).href;
const ST_PHONE_GAMES_MODULE_URL = new URL(`./apps/games/games-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`, import.meta.url).href;
const ST_PHONE_GAMES_CSS_URL = new URL('./apps/games/poker/poker.css?v=1.0.2', import.meta.url).href;
const ST_PHONE_UPDATE_MANIFEST_URLS = [
    'https://raw.githubusercontent.com/gaigai315/yuzuki-phone/main/manifest.json',
    'https://raw.githubusercontent.com/gaigai315/yuzuki-phone/master/manifest.json'
];
const ST_PHONE_UPDATE_LOG_URLS = [
    'https://raw.githubusercontent.com/gaigai315/yuzuki-phone/main/update-log.json',
    'https://raw.githubusercontent.com/gaigai315/yuzuki-phone/master/update-log.json'
];
const ST_PHONE_LOCAL_UPDATE_LOG_URL = new URL('./update-log.json', import.meta.url).href;
const WECHAT_ONLINE_PROACTIVE_ENABLED_KEY = 'wechat_online_proactive_enabled';
const WECHAT_ONLINE_PROACTIVE_INTERVAL_KEY = 'wechat_online_proactive_interval_minutes';
const WECHAT_ONLINE_PROACTIVE_LAST_AT_KEY = 'wechat_online_proactive_last_trigger_at';
const WECHAT_ONLINE_PROACTIVE_PENDING_KEY = 'wechat_online_proactive_pending_at';
const WECHAT_MESSAGE_SOUND_ENABLED_KEY = 'wechat_message_sound_enabled';
const PHONE_TRIPLE_TAP_ENABLED_KEY = 'phone-triple-tap-enabled';
const STORY_IMAGE_AUTO_ENABLED_KEY = 'phone-story-image-auto-enabled';
const PHONE_PROMPT_MACRO_NAMES = Object.freeze([
    'PHONE_PROMPT',
    'PHONE_HISTORY',
    'PHONE_APP_HISTORY',
    'MOMENTS_HISTORY',
    'HONEY_HISTORY',
    'WEIBO_HISTORY',
    'MUSIC_PROMPT',
    'MOFO_PROMPT',
    'DIARY_HISTORY',
    'CALENDAR_REMINDER',
    'WANGXIANG_TASKS',
    'WANGXIANG_ORDERS'
]);
const PHONE_PROMPT_MARKER_PREFIX = '__ST_PHONE_PROMPT_VAR_';
const getPhonePromptMarker = (name) => `${PHONE_PROMPT_MARKER_PREFIX}${String(name || '').trim().toUpperCase()}__`;
const PHONE_REQUEST_MACRO_PATTERN = new RegExp(
    `(?:\\{\\{\\s*(?:${PHONE_PROMPT_MACRO_NAMES.join('|')})\\s*\\}\\}|${PHONE_PROMPT_MARKER_PREFIX}(?:${PHONE_PROMPT_MACRO_NAMES.join('|')})__)`,
    'i'
);

function stripPhonePromptPlaceholders(value) {
    let text = String(value || '');
    let changed = false;
    PHONE_PROMPT_MACRO_NAMES.forEach((name) => {
        const rawPattern = new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`, 'gi');
        const marker = getPhonePromptMarker(name);
        const next = text.replace(rawPattern, '').split(marker).join('');
        if (next !== text) {
            text = next;
            changed = true;
        }
    });
    return { text: text.trim(), changed };
}

function substitutePhoneInjectedMacros(value, context) {
    const rawContent = String(value ?? '');
    const substituteParams = context?.substituteParams;
    if (!rawContent || typeof substituteParams !== 'function') return rawContent;

    const protectedMacros = [];
    let contentForSubstitution = rawContent;
    PHONE_PROMPT_MACRO_NAMES.forEach((name) => {
        const rawPattern = new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`, 'gi');
        contentForSubstitution = contentForSubstitution.replace(rawPattern, (matchedMacro) => {
            const token = `__ST_PHONE_PROTECTED_PROMPT_MACRO_${protectedMacros.length}__`;
            protectedMacros.push({ token, matchedMacro });
            return token;
        });
    });

    try {
        const substituted = substituteParams.call(context, contentForSubstitution);
        if (substituted === undefined || substituted === null) return rawContent;

        let resolvedContent = String(substituted);
        protectedMacros.forEach(({ token, matchedMacro }) => {
            resolvedContent = resolvedContent.split(token).join(matchedMacro);
        });
        return resolvedContent;
    } catch (error) {
        console.warn('[手机插件] 酒馆宏变量替换失败，将保留注入原文:', error);
        return rawContent;
    }
}
const WECHAT_INITIAL_ENABLED_OFFLINE_KEYS = [
    'offline-wechat-prompt-enabled',
    'offline-single-chat-enabled',
    'offline-group-chat-enabled'
];
const WECHAT_OFFLINE_INJECTION_USER_SET_SUFFIX = '-user-set';
const WECHAT_OFFLINE_INTEROP_PREFERENCE_SUFFIX = '-interop-preference';
const WECHAT_MESSAGE_SOUND_URL = new URL('./assets/sounds/iphone-message-notification.mp3', ST_PHONE_BASE_URL).href;
const ST_PHONE_CURRENT_UPDATE = {
    version: ST_PHONE_VERSION,
    date: '2026-12-30',
    items: [
        "【新增】现实模式（原线上模式）支持离线托管。配置并开启后，即使关闭酒馆，AI 也能主动发微信。再次进入对应会话时，小手机会自动接收消息。",
        "【移除】旧版大厅功能。"
    ]
};

// 🔥 防重复加载检查（放在最前面，避免任何代码执行）
if (window.GGP_Loaded) {
    console.warn('⚠️ 虚拟手机已加载，跳过重复初始化');
} else {
    window.GGP_Loaded = true;
    console.log(`🚀 虚拟手机 v${ST_PHONE_VERSION} 启动`);

    const PHONE_FOREGROUND_GENERATION_TYPES = new Set(['normal', 'regenerate', 'swipe', 'continue']);
    const phoneForegroundGenerationState = {
        active: false,
        type: '',
        markedAt: 0,
        source: ''
    };
    const markPhoneForegroundGeneration = (type, source = 'unknown', isDryRun = false) => {
        const generationType = String(type || 'normal').trim().toLowerCase();
        if (isDryRun || !PHONE_FOREGROUND_GENERATION_TYPES.has(generationType)) return false;
        phoneForegroundGenerationState.active = true;
        phoneForegroundGenerationState.type = generationType;
        phoneForegroundGenerationState.markedAt = Date.now();
        phoneForegroundGenerationState.source = source;
        return true;
    };
    const clearPhoneForegroundGeneration = () => {
        phoneForegroundGenerationState.active = false;
        phoneForegroundGenerationState.type = '';
        phoneForegroundGenerationState.markedAt = 0;
        phoneForegroundGenerationState.source = '';
    };
    const isPhoneForegroundGenerationActive = () => phoneForegroundGenerationState.active
        && (Date.now() - phoneForegroundGenerationState.markedAt) < 180000;

    // 官方早期拦截链只记录本次是否属于正文生成；实际消息格式转换仍在 prompt-ready 完成。
    globalThis.yuzukiPhoneGenerateInterceptor = async function (_chat, _contextSize, _abort, type = 'normal') {
        markPhoneForegroundGeneration(type, 'generate_interceptor', false);
    };

    // 🔥 核心模块（启动时加载）- 只加载最必要的
    let APPS, PhoneStorage;
    let ApiManager = null;

    // 🔥 按需加载的模块
    let PhoneShell = null;         // 打开手机面板时加载
    let HomeScreen = null;         // 打开手机面板时加载
    let ImageUploadManager = null; // 打开手机面板时加载
    let TimeManager = null;        // 需要时加载
    let PromptManager = null;      // 发消息时加载
    let SettingsApp = null;        // 打开设置时加载
    let TtsManager = null;         // 语音管理器
    let ImageGenerationManager = null; // 生图管理器
    let WorldbookManager = null;   // 世界书选择/注入管理器

    // 🔥 三击唤醒手势状态
    let phoneTapCount = 0;
    let phoneLastTapTime = 0;
    let phonePointerSequenceStartedInside = false;

    // 🔥 延迟初始化的变量
    let phoneShell = null;
    let homeScreen = null;
    let currentApp = null;
    let totalNotifications = 0;
    let currentApps = null;
    let storage = null;
    let settings = null;
    let timeManager = null;
    let promptManager = null;
    let ttsManager = null;
    let imageGenerationManager = null;
    let worldbookManager = null;
    let phoneFloatingEntry = null;
    let storyImageAutoScheduler = null;
    let modulesLoaded = false;
    let _lastWechatConversationId = null; // 防串味：角色卡 + 酒馆聊天文件联合标识
    let _globalCssLoadingPromise = null;
    let _phoneCssIsolationObserver = null;
    let _phoneCssIsolationFrame = null;
    let _phoneStableViewportHeight = 0;
    let _phoneStableViewportWidth = 0;
    let _phoneViewportResizeTimer = null;
    let _phoneViewportSettleTimer = null;
    let _phoneViewportWatchdogTimer = null;
    let _phoneViewportWatchdogUntil = 0;
    let _phoneKeyboardLikelyOpenUntil = 0;
    let _phoneHostKeyboardOffset = 0;
    let _phoneVirtualKeyboardOffset = 0;
    let _phoneEstimatedKeyboardOffset = 0;
    let _phoneKeyboardFallbackArmedAt = 0;
    let _phoneReportedKeyboardOffset = 0;
    let _phoneVisualKeyboardViewportOpen = false;
    let _phoneKeyboardFallbackSuppressed = false;
    let _phoneTauriLayoutUnsubscribe = null;
    let _phoneTauriLayoutBindToken = 0;
    let _wechatMessageAudio = null;
    let _wechatMessageSoundLastAt = 0;
    let _honeyModulePromise = null;
    let _honeyCssPromise = null;
    let _honeyThemePromise = null;
    let _gamesModulePromise = null;
    let _gamesCssPromise = null;
    let _pendingWechatOnlineToOfflineHint = null;
    const PHONE_PANEL_DESKTOP_SIDE_KEY = 'phone-panel-desktop-side';
    const PHONE_PANEL_DESKTOP_POSITION_KEY = 'phone-panel-desktop-position';
    // 🔥 防重放护盾：仅允许被显式标记的旧楼层重新解析（用于 Swipe/Regenerate）
    const _forcedReplayFloors = new Map(); // key: `${chatId}:${floor}`, value: expireAt
    const _exactReplayFloors = new Map(); // key: `${chatId}:${floor}`, value: expireAt
    const _pendingPromptCleanupFloors = new Map(); // key: `${chatId}:${floor}`, value: expireAt
    let _mofoBubbleSyncRevision = 0;
    let _mofoMessageFormatterBound = false;
    let _paymentMessageFormatterBound = false;
    let _mofoInlinePreviewBound = false;
    let _mofoInlineTokenSequence = 0;
    const _mofoInlineRenderCache = new Map();

    function markWechatOnlineToOfflineTransferPending(payload = {}) {
        _pendingWechatOnlineToOfflineHint = {
            active: true,
            chatId: String(payload.chatId || '').trim(),
            chatName: String(payload.chatName || '').trim(),
            createdAt: Date.now()
        };
        try {
            sessionStorage.setItem('st_phone_pending_wechat_online_to_offline_hint', JSON.stringify(_pendingWechatOnlineToOfflineHint));
        } catch (e) {
            console.warn('⚠️ [微信] 写入线上转线下提示标记失败:', e);
        }
        return _pendingWechatOnlineToOfflineHint;
    }

    function getWechatOnlineToOfflineTransferPending() {
        let pending = _pendingWechatOnlineToOfflineHint;
        if (!pending?.active) {
            try {
                pending = JSON.parse(sessionStorage.getItem('st_phone_pending_wechat_online_to_offline_hint') || 'null');
            } catch (_) {
                pending = null;
            }
        }
        return pending?.active ? pending : null;
    }

    function clearWechatOnlineToOfflineTransferPending() {
        _pendingWechatOnlineToOfflineHint = null;
        try {
            sessionStorage.removeItem('st_phone_pending_wechat_online_to_offline_hint');
        } catch (_) {}
    }

    function ensureHoneyCSSPreloaded() {
        if (_honeyCssPromise) return _honeyCssPromise;
        _honeyCssPromise = new Promise(resolve => {
            const existing = document.getElementById('honey-css-link') || document.querySelector('link[href*="/apps/honey/honey.css"]');
            if (existing?.href === ST_PHONE_HONEY_CSS_URL) {
                if (existing.dataset.loaded === 'true' || existing.dataset.settled === 'true' || existing.sheet) resolve();
                else {
                    existing.addEventListener('load', resolve, { once: true });
                    existing.addEventListener('error', resolve, { once: true });
                }
                return;
            }

            const link = document.createElement('link');
            link.id = 'honey-css-link';
            link.rel = 'stylesheet';
            link.href = ST_PHONE_HONEY_CSS_URL;
            link.addEventListener('load', () => {
                link.dataset.loaded = 'true';
                link.dataset.settled = 'true';
                resolve();
            }, { once: true });
            link.addEventListener('error', () => {
                link.dataset.settled = 'true';
                resolve();
            }, { once: true });
            document.head.appendChild(link);
        });
        return _honeyCssPromise;
    }

    function loadHoneyModule() {
        if (!_honeyModulePromise) {
            _honeyModulePromise = import(ST_PHONE_HONEY_MODULE_URL).catch(error => {
                _honeyModulePromise = null;
                throw error;
            });
        }
        return _honeyModulePromise;
    }

    function ensureHoneyThemePreloaded() {
        const storedBackground = storage?.get?.('global_honey_bg_video');
        const customBackground = typeof storedBackground === 'string' ? storedBackground.trim() : '';
        if (customBackground) return Promise.resolve();
        if (_honeyThemePromise) return _honeyThemePromise;

        _honeyThemePromise = new Promise(resolve => {
            const existing = document.getElementById('honey-theme-preload');
            if (existing) {
                if (existing.dataset.settled === 'true') resolve();
                else {
                    existing.addEventListener('load', resolve, { once: true });
                    existing.addEventListener('error', resolve, { once: true });
                }
                return;
            }
            existing?.remove();

            const link = document.createElement('link');
            link.id = 'honey-theme-preload';
            link.rel = 'preload';
            link.as = 'image';
            link.href = ST_PHONE_HONEY_THEME_URL;
            link.fetchPriority = 'high';
            link.addEventListener('load', () => {
                link.dataset.settled = 'true';
                resolve();
            }, { once: true });
            link.addEventListener('error', () => {
                link.dataset.settled = 'true';
                resolve();
            }, { once: true });
            document.head.appendChild(link);
        });
        return _honeyThemePromise;
    }

    function preloadHoneyAppAssets() {
        try {
            if (!document.getElementById('honey-module-preload')) {
                const link = document.createElement('link');
                link.id = 'honey-module-preload';
                link.rel = 'modulepreload';
                link.href = ST_PHONE_HONEY_MODULE_URL;
                document.head.appendChild(link);
            }
            ensureHoneyCSSPreloaded();
            loadHoneyModule().catch(error => console.warn('⚠️ 蜜语模块预加载失败，点击时将重试:', error));
        } catch (error) {
            console.warn('⚠️ 蜜语资源预加载失败:', error);
        }
    }

    function scheduleHoneyAppPreload() {
        const run = () => preloadHoneyAppAssets();
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(run, { timeout: 2000 });
        } else {
            setTimeout(run, 800);
        }
    }

    function showHoneyLoadingView() {
        phoneShell?.setContent?.(`
            <div class="honey-app honey-loading" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:#140f13;color:#fff;font-size:13px;">
                <i class="fa-solid fa-spinner fa-spin" style="font-size:22px;color:#ff5aa5;"></i>
                <div style="font-weight:700;letter-spacing:0;">蜜语加载中...</div>
            </div>
        `, 'honey-main');
    }

    function ensureGamesCSSPreloaded() {
        if (_gamesCssPromise) return _gamesCssPromise;
        _gamesCssPromise = new Promise(resolve => {
            const existing = document.getElementById('games-css');
            if (existing) {
                if (existing.dataset.loaded === 'true' || existing.sheet) resolve();
                else {
                    existing.addEventListener('load', resolve, { once: true });
                    existing.addEventListener('error', resolve, { once: true });
                }
                return;
            }

            const link = document.createElement('link');
            link.id = 'games-css';
            link.rel = 'stylesheet';
            link.href = ST_PHONE_GAMES_CSS_URL;
            link.addEventListener('load', () => {
                link.dataset.loaded = 'true';
                resolve();
            }, { once: true });
            link.addEventListener('error', resolve, { once: true });
            document.head.appendChild(link);
        });
        return _gamesCssPromise;
    }

    function loadGamesModule() {
        if (!_gamesModulePromise) {
            _gamesModulePromise = import(ST_PHONE_GAMES_MODULE_URL).catch(error => {
                _gamesModulePromise = null;
                throw error;
            });
        }
        return _gamesModulePromise;
    }

    function preloadGamesAppAssets() {
        try {
            if (!document.getElementById('games-module-preload')) {
                const link = document.createElement('link');
                link.id = 'games-module-preload';
                link.rel = 'modulepreload';
                link.href = ST_PHONE_GAMES_MODULE_URL;
                document.head.appendChild(link);
            }
            ensureGamesCSSPreloaded();
            loadGamesModule().catch(error => console.warn('⚠️ 游戏模块预加载失败，点击时将重试:', error));
        } catch (error) {
            console.warn('⚠️ 游戏资源预加载失败:', error);
        }
    }

    function scheduleGamesAppPreload() {
        const run = () => preloadGamesAppAssets();
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(run, { timeout: 2000 });
        } else {
            setTimeout(run, 800);
        }
    }

    function _makeForcedReplayKey(floor, chatId = null) {
        const safeFloor = Number.parseInt(floor, 10);
        if (!Number.isFinite(safeFloor) || safeFloor < 0) return '';
        const ctx = getContext?.();
        const safeChatId = String(chatId || ctx?.chatId || 'default').trim() || 'default';
        return `${safeChatId}:${safeFloor}`;
    }

    function markForcedReplayFloor(floor, ttlMs = 120000, chatId = null) {
        const key = _makeForcedReplayKey(floor, chatId);
        if (!key) return;
        const expireAt = Date.now() + Math.max(5000, Number.parseInt(ttlMs, 10) || 120000);
        _forcedReplayFloors.set(key, expireAt);
    }

    function consumeForcedReplayFloor(floor, chatId = null) {
        const now = Date.now();
        for (const [k, expire] of _forcedReplayFloors.entries()) {
            if (!Number.isFinite(expire) || expire <= now) {
                _forcedReplayFloors.delete(k);
            }
        }
        const key = _makeForcedReplayKey(floor, chatId);
        if (!key) return false;
        const expireAt = _forcedReplayFloors.get(key);
        if (!Number.isFinite(expireAt) || expireAt <= now) {
            _forcedReplayFloors.delete(key);
            return false;
        }
        _forcedReplayFloors.delete(key);
        return true;
    }

    function markExactReplayFloor(floor, ttlMs = 120000, chatId = null) {
        const key = _makeForcedReplayKey(floor, chatId);
        if (!key) return;
        const expireAt = Date.now() + Math.max(5000, Number.parseInt(ttlMs, 10) || 120000);
        _exactReplayFloors.set(key, expireAt);
        markForcedReplayFloor(floor, ttlMs, chatId);
    }

    function consumeExactReplayFloor(floor, chatId = null) {
        const now = Date.now();
        for (const [k, expire] of _exactReplayFloors.entries()) {
            if (!Number.isFinite(expire) || expire <= now) {
                _exactReplayFloors.delete(k);
            }
        }
        const key = _makeForcedReplayKey(floor, chatId);
        if (!key) return false;
        const expireAt = _exactReplayFloors.get(key);
        if (!Number.isFinite(expireAt) || expireAt <= now) {
            _exactReplayFloors.delete(key);
            return false;
        }
        _exactReplayFloors.delete(key);
        return true;
    }

    function markPromptCleanupFloor(floor, ttlMs = 180000, chatId = null) {
        const key = _makeForcedReplayKey(floor, chatId);
        if (!key) return;
        const expireAt = Date.now() + Math.max(5000, Number.parseInt(ttlMs, 10) || 180000);
        _pendingPromptCleanupFloors.set(key, expireAt);
    }

    function consumePromptCleanupFloors(chatId = null) {
        const now = Date.now();
        const ctx = getContext?.();
        const safeChatId = String(chatId || ctx?.chatId || 'default').trim() || 'default';
        const prefix = `${safeChatId}:`;
        const floors = [];
        for (const [key, expire] of _pendingPromptCleanupFloors.entries()) {
            if (!Number.isFinite(expire) || expire <= now) {
                _pendingPromptCleanupFloors.delete(key);
                continue;
            }
            if (!key.startsWith(prefix)) continue;
            const floor = Number.parseInt(key.slice(prefix.length), 10);
            if (Number.isFinite(floor) && floor >= 0) floors.push(floor);
            _pendingPromptCleanupFloors.delete(key);
        }
        return Array.from(new Set(floors)).sort((a, b) => a - b);
    }

    function getLatestAssistantFloorFromContext(ctx = null) {
        const context = ctx || getContext?.();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        for (let i = chat.length - 1; i >= 0; i--) {
            const msg = chat[i];
            if (!msg || msg.is_user) continue;
            return i;
        }
        return chat.length > 0 ? chat.length - 1 : 0;
    }

    function getRegenerateTargetFloor(button = null) {
        const mesEl = button ? $(button).closest('.mes') : $();
        if (mesEl.length > 0) {
            const mesId = parseInt(mesEl.attr('mesid'), 10);
            if (!Number.isNaN(mesId)) return mesId;
        }
        return getLatestAssistantFloorFromContext();
    }

    function checkBetaLock() {
        return true;
    }

    function getRuntimeSettings() {
        if (storage && typeof storage.loadSettings === 'function') {
            const latest = storage.loadSettings();
            if (latest) settings = latest;
        }
        return settings;
    }

    function isPhoneFeatureEnabled() {
        const runtime = getRuntimeSettings();
        return !!(runtime && runtime.enabled);
    }

    function isPhoneTripleTapEnabled() {
        const raw = storage?.get?.(PHONE_TRIPLE_TAP_ENABLED_KEY);
        return raw !== false && raw !== 'false' && raw !== 0;
    }

    function isPhoneUserMessageListenerEnabled() {
        const raw = storage?.get?.('phone-user-message-listener-enabled');
        return raw !== false && raw !== 'false';
    }

    function isWechatOfflineUserReplyCleanEnabled() {
        const raw = storage?.get?.('phone-wechat-offline-clean-user-reply-enabled');
        return raw !== false && raw !== 'false';
    }

    function isPhoneInjectionVariableRequired() {
        const raw = storage?.get?.('phone-injection-require-variable-enabled');
        return raw !== false && raw !== 'false' && raw !== 0 && raw !== '0';
    }

    function hasExplicitUserReplyTag(text) {
        return /(?:<|&lt;)回复([^>&]+?)(?:>|&gt;)[\s\S]*?(?:<|&lt;)\/回复\1(?:>|&gt;)/i.test(String(text || ''));
    }

    function hasExplicitWechatTag(text) {
        const source = decodePhoneTagBoundaryEntities(maskPhoneParserReasoningBlocks(text), ['wechat']);
        return WECHAT_TAG_REGEX_SINGLE.test(source);
    }

    function getExplicitSmsTagSource(text) {
        return decodePhoneTagBoundaryEntities(maskPhoneParserReasoningBlocks(text), ['短信']);
    }

    function hasExplicitSmsTag(text) {
        return parseSmsMessagesFromText(getExplicitSmsTagSource(text)).length > 0;
    }

    function shouldUseFocusedInputKeyboardFallback() {
        const userAgent = String(navigator.userAgent || '');
        const maxTouchPoints = Number(navigator.maxTouchPoints || 0);
        const reportsMobileDevice = navigator.userAgentData?.mobile === true
            || /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(userAgent);
        const isIPadDesktopMode = navigator.platform === 'MacIntel' && maxTouchPoints > 1;
        if (reportsMobileDevice || isIPadDesktopMode) return true;

        const hasCoarsePrimaryPointer = window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches === true;
        const hasDesktopPointer = window.matchMedia?.('(any-hover: hover) and (any-pointer: fine)')?.matches === true;
        const viewportWidth = window.visualViewport?.width
            || window.innerWidth
            || document.documentElement?.clientWidth
            || 0;

        // Some mobile shells use a desktop-like UA. Limit that fallback to compact, touch-only layouts;
        // Windows touch PCs can report maxTouchPoints without having an on-screen keyboard.
        return hasCoarsePrimaryPointer && !hasDesktopPointer && viewportWidth > 0 && viewportWidth <= 900;
    }

    function isPhoneTypingTarget(target) {
        if (!(target instanceof Element)) return false;
        const field = target.closest?.('textarea, input, [contenteditable]');
        if (!field) return false;
        if (field.tagName?.toLowerCase() === 'textarea' || field.isContentEditable) return true;
        const inputType = String(field.type || 'text').toLowerCase();
        return ['text', 'search', 'password', 'email', 'number', 'url', 'tel'].includes(inputType);
    }

    function setPhoneViewportProperty(style, name, value) {
        if (style.getPropertyValue(name) === value) return;
        style.setProperty(name, value);
    }

    function updatePhonePanelViewportHeight(options = {}) {
        const panel = document.getElementById('phone-panel');
        const root = document.documentElement;
        if (!root || !panel) return;

        const viewport = window.visualViewport;
        const layoutHeight = Math.max(
            window.innerHeight || 0,
            document.documentElement?.clientHeight || 0
        );
        const visualHeight = viewport?.height || layoutHeight;
        const visualWidth = viewport?.width || window.innerWidth || document.documentElement?.clientWidth || 360;
        const visualTop = viewport?.offsetTop || 0;
        const visualLeft = viewport?.offsetLeft || 0;
        const layoutWidth = Math.max(
            window.innerWidth || 0,
            document.documentElement?.clientWidth || 0
        );
        const currentHeight = Math.max(layoutHeight, visualHeight, 320);
        const currentWidth = Math.max(layoutWidth, visualWidth, 320);
        const keyboardGap = layoutHeight && visualHeight ? layoutHeight - visualHeight : 0;
        const stableGap = _phoneStableViewportHeight ? _phoneStableViewportHeight - visualHeight : 0;
        const activeElement = document.activeElement;
        const isTypingTarget = isPhoneTypingTarget(activeElement);
        const now = Date.now();
        const hasVisualKeyboardViewportGap = keyboardGap > 120 || stableGap > 120;
        const hadVisualKeyboardViewportGap = _phoneVisualKeyboardViewportOpen;
        _phoneVisualKeyboardViewportOpen = hasVisualKeyboardViewportGap;
        const hostImeBottom = panel
            ? Math.max(0, Number.parseFloat(getComputedStyle(panel).getPropertyValue('--tt-ime-bottom')) || 0)
            : 0;
        const hostSafeBottom = Math.max(0, Number.parseFloat(getComputedStyle(root).getPropertyValue('--tt-inset-bottom')) || 0);
        const hostCssKeyboardOffset = Math.max(hostImeBottom - hostSafeBottom, 0);
        const liveVirtualKeyboardOffset = Math.max(
            0,
            Number(navigator.virtualKeyboard?.boundingRect?.height) || 0
        );
        _phoneVirtualKeyboardOffset = liveVirtualKeyboardOffset;
        const reportedKeyboardOffset = Math.max(
            _phoneHostKeyboardOffset,
            _phoneVirtualKeyboardOffset,
            hostCssKeyboardOffset
        );
        const hadReportedKeyboardInset = _phoneReportedKeyboardOffset > 120;
        const hasReportedKeyboardInset = reportedKeyboardOffset > 120;
        _phoneReportedKeyboardOffset = reportedKeyboardOffset;
        const visualKeyboardClosed = hadVisualKeyboardViewportGap && !hasVisualKeyboardViewportGap;
        const reportedKeyboardClosed = hadReportedKeyboardInset && !hasReportedKeyboardInset;
        if (visualKeyboardClosed || reportedKeyboardClosed) {
            // Mobile browsers and WebViews may keep the input focused after the IME is dismissed.
            // Do not let the focus-only fallback immediately recreate the closed keyboard inset.
            _phoneKeyboardFallbackSuppressed = true;
            _phoneEstimatedKeyboardOffset = 0;
            _phoneKeyboardFallbackArmedAt = 0;
            _phoneKeyboardLikelyOpenUntil = 0;
        }
        const isLikelyKeyboardWindow = now < _phoneKeyboardLikelyOpenUntil;
        const canEstimateKeyboardFromFocus = shouldUseFocusedInputKeyboardFallback();
        const useFocusedInputFallback = Boolean(
            isTypingTarget
            && canEstimateKeyboardFromFocus
            && !_phoneKeyboardFallbackSuppressed
            && now >= _phoneKeyboardFallbackArmedAt
            && _phoneKeyboardFallbackArmedAt > 0
            && !hasVisualKeyboardViewportGap
            && !hasReportedKeyboardInset
        );
        if (useFocusedInputFallback) {
            _phoneEstimatedKeyboardOffset = Math.min(
                Math.max(0, visualHeight - 320),
                Math.min(visualHeight * 0.48, Math.max(visualHeight * 0.34, visualWidth * 0.82))
            );
        } else if (hasVisualKeyboardViewportGap || hasReportedKeyboardInset || (!isTypingTarget && !isLikelyKeyboardWindow)) {
            _phoneEstimatedKeyboardOffset = 0;
        }
        const estimatedKeyboardOffset = (useFocusedInputFallback || isLikelyKeyboardWindow)
            ? _phoneEstimatedKeyboardOffset
            : 0;
        const effectiveKeyboardOffset = Math.max(reportedKeyboardOffset, estimatedKeyboardOffset);
        const hasKeyboardViewportGap = hasVisualKeyboardViewportGap || effectiveKeyboardOffset > 120;
        const keyboardOpen = Boolean((isTypingTarget || isLikelyKeyboardWindow) && hasKeyboardViewportGap);
        const orientationChanged = _phoneStableViewportWidth
            && Math.abs(currentWidth - _phoneStableViewportWidth) > 80;

        if (keyboardOpen && panel && !panel.classList.contains('phone-keyboard-open')) {
            const wallpaper = panel.querySelector('.phone-view-current .phone-call-wallpaper-shell');
            if (wallpaper) panel.style.setProperty('--phone-call-wallpaper-height', `${wallpaper.offsetHeight}px`);
            else panel.style.removeProperty('--phone-call-wallpaper-height');
        }
        panel?.classList.toggle('phone-keyboard-open', keyboardOpen);

        // 收起键盘时，Android 可能先触发 focusout，稍后才恢复 viewport 高度。
        // 只在视口确实恢复后更新稳定尺寸，避免把键盘态的小高度锁成面板高度。
        if (options.force || !_phoneStableViewportHeight || orientationChanged || !hasKeyboardViewportGap) {
            _phoneStableViewportHeight = currentHeight;
            _phoneStableViewportWidth = currentWidth;
        }

        const panelHeight = Math.max(_phoneStableViewportHeight || currentHeight, currentHeight);
        const panelWidth = Math.max(_phoneStableViewportWidth || currentWidth, currentWidth);
        const viewportStyle = panel.style;
        setPhoneViewportProperty(viewportStyle, '--phone-panel-vh', `${Math.round(panelHeight)}px`);
        setPhoneViewportProperty(viewportStyle, '--phone-panel-vw', `${Math.round(panelWidth)}px`);
        setPhoneViewportProperty(viewportStyle, '--phone-panel-top', '0px');
        setPhoneViewportProperty(viewportStyle, '--phone-panel-left', '0px');
        // Some Android shells keep the WebView viewport stable while exposing IME overlap separately (or not at all).
        // Only subtract a reported/estimated inset when visualViewport has not already shrunk.
        const keyboardViewportHeight = hasVisualKeyboardViewportGap
            ? visualHeight
            : visualHeight - (keyboardOpen ? effectiveKeyboardOffset : 0);
        setPhoneViewportProperty(viewportStyle, '--phone-keyboard-vh', `${Math.round(Math.max(keyboardViewportHeight, 320))}px`);
        setPhoneViewportProperty(viewportStyle, '--phone-keyboard-vw', `${Math.round(Math.max(visualWidth, 320))}px`);
        setPhoneViewportProperty(viewportStyle, '--phone-keyboard-top', `${Math.round(Math.max(visualTop, 0))}px`);
        setPhoneViewportProperty(viewportStyle, '--phone-keyboard-left', `${Math.round(Math.max(visualLeft, 0))}px`);

        if (!keyboardOpen && panel?.classList?.contains('phone-panel-open')) {
            applyPhonePanelDesktopPosition();
        }
    }

    function schedulePhonePanelViewportUpdate(options = {}) {
        const immediate = options.immediate === true;
        const delay = Number.isFinite(Number(options.delay)) ? Math.max(0, Number(options.delay)) : 60;
        const settleDelay = Number.isFinite(Number(options.settleDelay)) ? Math.max(0, Number(options.settleDelay)) : 140;

        if (immediate) {
            updatePhonePanelViewportHeight(options);
        } else if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => updatePhonePanelViewportHeight(options));
        }

        clearTimeout(_phoneViewportResizeTimer);
        _phoneViewportResizeTimer = setTimeout(() => {
            updatePhonePanelViewportHeight(options);
        }, delay);

        clearTimeout(_phoneViewportSettleTimer);
        _phoneViewportSettleTimer = setTimeout(() => {
            updatePhonePanelViewportHeight(options);
        }, settleDelay);
    }

    function stopPhonePanelViewportWatchdog() {
        clearTimeout(_phoneViewportWatchdogTimer);
        _phoneViewportWatchdogTimer = null;
        _phoneViewportWatchdogUntil = 0;
    }

    function startPhonePanelViewportWatchdog(duration = 1800) {
        _phoneViewportWatchdogUntil = Math.max(
            _phoneViewportWatchdogUntil,
            Date.now() + Math.max(600, Number(duration) || 0)
        );
        if (_phoneViewportWatchdogTimer) return;

        const tick = () => {
            _phoneViewportWatchdogTimer = null;
            const panel = document.getElementById('phone-panel');
            if (!panel?.classList?.contains('phone-panel-open')) {
                stopPhonePanelViewportWatchdog();
                return;
            }

            updatePhonePanelViewportHeight({ source: 'watchdog' });
            const keyboardOpen = panel.classList.contains('phone-keyboard-open');
            if (!keyboardOpen && Date.now() >= _phoneViewportWatchdogUntil) {
                stopPhonePanelViewportWatchdog();
                return;
            }

            // Keyboard-open polling is intentionally low frequency. It catches browsers that update
            // visualViewport values but omit the final resize event when the IME is dismissed.
            const delay = keyboardOpen
                ? (Date.now() < _phoneViewportWatchdogUntil ? 360 : 900)
                : 120;
            _phoneViewportWatchdogTimer = setTimeout(tick, delay);
        };

        _phoneViewportWatchdogTimer = setTimeout(tick, 80);
    }

    function isDesktopPhonePanelDragEnabled() {
        if (!window.matchMedia) return true;
        if (window.matchMedia('(pointer: coarse)').matches) return false;
        const hasDesktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
            || window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
        return !!hasDesktopPointer;
    }

    function getPhonePanelDesktopViewport() {
        return {
            width: Math.max(320, Math.round(document.documentElement?.clientWidth || window.innerWidth || 360)),
            height: Math.max(320, Math.round(document.documentElement?.clientHeight || window.innerHeight || 640)),
            left: 0,
            top: 0
        };
    }

    function getPhonePanelDesktopBodySize() {
        const panel = document.getElementById('phone-panel');
        const body = panel?.querySelector?.('.phone-body-panel');
        const rect = body?.getBoundingClientRect?.();
        return {
            width: Math.max(220, Math.round(rect?.width || 300)),
            height: Math.max(360, Math.round(rect?.height || 620))
        };
    }

    function clampPhonePanelDesktopPosition(position, bodySize = null) {
        const viewport = getPhonePanelDesktopViewport();
        const size = bodySize || getPhonePanelDesktopBodySize();
        const margin = 8;
        const minX = viewport.left + margin;
        const minY = viewport.top + margin;
        const maxX = viewport.left + Math.max(margin, viewport.width - size.width - margin);
        const maxY = viewport.top + Math.max(margin, viewport.height - size.height - margin);
        const rawX = Number(position?.x);
        const rawY = Number(position?.y);
        return {
            x: Math.round(Math.max(minX, Math.min(maxX, Number.isFinite(rawX) ? rawX : maxX))),
            y: Math.round(Math.max(minY, Math.min(maxY, Number.isFinite(rawY) ? rawY : Math.max(minY, (viewport.top + viewport.height - size.height) / 2))))
        };
    }

    function normalizePhonePanelDesktopSide(value) {
        return value === 'left' ? 'left' : 'right';
    }

    function readPhonePanelDesktopPositionRaw() {
        const raw = storage?.get?.(PHONE_PANEL_DESKTOP_POSITION_KEY, null);
        if (!raw) return null;
        if (typeof raw === 'object') return raw;
        try {
            return JSON.parse(String(raw));
        } catch {
            return null;
        }
    }

    function applyPhonePanelDesktopPosition(position = null) {
        const panel = document.getElementById('phone-panel');
        if (!panel) return;

        if (!isDesktopPhonePanelDragEnabled()) {
            panel.classList.remove('phone-panel-desktop-positioned', 'phone-panel-desktop-left', 'phone-panel-desktop-right');
            panel.style.removeProperty('--phone-panel-desktop-x');
            panel.style.removeProperty('--phone-panel-desktop-y');
            return;
        }

        const bodySize = getPhonePanelDesktopBodySize();
        const storedPosition = position || readPhonePanelDesktopPositionRaw();
        let nextPosition = storedPosition ? clampPhonePanelDesktopPosition(storedPosition, bodySize) : null;
        if (!nextPosition) {
            const side = loadPhonePanelDesktopSide();
            const viewport = getPhonePanelDesktopViewport();
            nextPosition = clampPhonePanelDesktopPosition({
                x: side === 'left'
                    ? viewport.left + 18
                    : viewport.left + viewport.width - bodySize.width - 18,
                y: viewport.top + Math.max(8, (viewport.height - bodySize.height) / 2)
            }, bodySize);
        }

        panel.classList.add('phone-panel-desktop-positioned');
        panel.classList.remove('phone-panel-desktop-left', 'phone-panel-desktop-right');
        panel.style.setProperty('--phone-panel-desktop-x', `${nextPosition.x}px`);
        panel.style.setProperty('--phone-panel-desktop-y', `${nextPosition.y}px`);
        panel.dataset.desktopX = String(nextPosition.x);
        panel.dataset.desktopY = String(nextPosition.y);
    }

    function loadPhonePanelDesktopSide() {
        const storedSide = storage?.get?.(PHONE_PANEL_DESKTOP_SIDE_KEY, 'right');
        return normalizePhonePanelDesktopSide(storedSide);
    }

    async function savePhonePanelDesktopPosition(position) {
        const nextPosition = clampPhonePanelDesktopPosition(position);
        applyPhonePanelDesktopPosition(nextPosition);
        try {
            await storage?.set?.(PHONE_PANEL_DESKTOP_POSITION_KEY, JSON.stringify(nextPosition));
            await storage?.set?.(PHONE_PANEL_DESKTOP_SIDE_KEY, nextPosition.x < (getPhonePanelDesktopViewport().left + getPhonePanelDesktopViewport().width / 2) ? 'left' : 'right');
        } catch (e) {
            console.warn('[PhonePanel] 保存桌面位置失败:', e);
        }
    }

    function bindPhonePanelDesktopDockDrag(panel) {
        if (!panel || panel.dataset.desktopDockDragBound === '1') return;
        panel.dataset.desktopDockDragBound = '1';

        const dragDoc = panel.ownerDocument || document;
        let pressTimer = null;
        let activePointerId = null;
        let startX = 0;
        let startY = 0;
        let currentX = 0;
        let currentY = 0;
        let isDragging = false;
        let suppressNextClick = false;
        let suppressClickUntil = 0;
        let suppressClickCleanup = null;
        let dragStartRect = null;
        let dragBodySize = null;
        let dragOriginalPosition = null;
        let activePhoneBody = null;
        let rafId = 0;
        let pendingDeltaX = 0;
        let pendingDeltaY = 0;

        const clearPressTimer = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
        };

        const cancelDragFrame = () => {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
        };

        const applyDragFrame = () => {
            rafId = 0;
            if (!dragStartRect) return;
            const nextPosition = clampPhonePanelDesktopPosition({
                x: dragStartRect.left + pendingDeltaX,
                y: dragStartRect.top + pendingDeltaY
            }, dragBodySize);
            panel.style.setProperty('--phone-panel-desktop-x', `${nextPosition.x}px`);
            panel.style.setProperty('--phone-panel-desktop-y', `${nextPosition.y}px`);
            panel.dataset.desktopX = String(nextPosition.x);
            panel.dataset.desktopY = String(nextPosition.y);
        };

        const scheduleDragFrame = (deltaX, deltaY) => {
            pendingDeltaX = deltaX;
            pendingDeltaY = deltaY;
            if (rafId) return;
            if (typeof requestAnimationFrame === 'function') {
                rafId = requestAnimationFrame(applyDragFrame);
            } else {
                applyDragFrame();
            }
        };

        const isDragHandleClick = (event) => {
            const target = event?.target;
            return !!(target && typeof target.closest === 'function' && isPhonePanelDragHandle(target));
        };

        const armNextClickSuppressor = (pointerEvent = null) => {
            suppressNextClick = true;
            suppressClickUntil = Date.now() + 350;
            if (suppressClickCleanup) suppressClickCleanup();

            const releaseX = Number(pointerEvent?.clientX);
            const releaseY = Number(pointerEvent?.clientY);
            const hasReleasePoint = Number.isFinite(releaseX) && Number.isFinite(releaseY);

            const blockClick = (event) => {
                if (Date.now() > suppressClickUntil) return;
                const clickX = Number(event?.clientX);
                const clickY = Number(event?.clientY);
                const matchesReleasePoint = hasReleasePoint
                    && Number.isFinite(clickX)
                    && Number.isFinite(clickY)
                    && Math.abs(clickX - releaseX) <= 8
                    && Math.abs(clickY - releaseY) <= 8;
                if (!matchesReleasePoint && !isDragHandleClick(event)) return;
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation?.();
                suppressNextClick = false;
                suppressClickUntil = 0;
                suppressClickCleanup?.();
            };

            const releaseForNewPress = () => {
                suppressNextClick = false;
                suppressClickUntil = 0;
                suppressClickCleanup?.();
            };

            dragDoc.addEventListener('click', blockClick, true);
            dragDoc.addEventListener('pointerdown', releaseForNewPress, true);
            const cleanupTimer = setTimeout(() => {
                suppressNextClick = false;
                suppressClickUntil = 0;
                suppressClickCleanup?.();
            }, 360);
            suppressClickCleanup = () => {
                dragDoc.removeEventListener('click', blockClick, true);
                dragDoc.removeEventListener('pointerdown', releaseForNewPress, true);
                clearTimeout(cleanupTimer);
                suppressClickCleanup = null;
            };
        };

        const resetDragState = () => {
            clearPressTimer();
            cancelDragFrame();
            activePointerId = null;
            startX = 0;
            startY = 0;
            currentX = 0;
            currentY = 0;
            isDragging = false;
            dragStartRect = null;
            dragBodySize = null;
            dragOriginalPosition = null;
            activePhoneBody = null;
        };

        const isBlockedDragTarget = (target) => {
            if (!target || typeof target.closest !== 'function') return false;
            return !!target.closest([
                'input',
                'textarea',
                'select',
                'button',
                'a',
                '[contenteditable="true"]',
                '[contenteditable="plaintext-only"]',
                '[role="button"]',
                '[data-action]',
                '.chat-input',
                '.chat-input-area textarea',
                '.chat-input-area input',
                '.honey-app',
                '.honey-live-visibility-modal'
            ].join(','));
        };

        const isPhonePanelDragHandle = (target) => {
            if (!target || typeof target.closest !== 'function') return false;
            if (target.closest('.phone-punch-hole')) return true;
            const phoneBody = target.closest('.phone-body-panel');
            return !!phoneBody && !target.closest('.phone-screen');
        };

        const isDesktopPhonePanelDragHotZone = (event, phoneBody) => {
            if (!event || !phoneBody) return false;
            const rect = phoneBody.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return false;

            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            if (x < 0 || y < 0 || x > rect.width || y > rect.height) return false;

            const edgeSize = 24;
            return (
                y <= edgeSize ||
                x >= rect.width - edgeSize ||
                y >= rect.height - edgeSize
            );
        };

        const getPhoneBodyFromEvent = (event) => {
            const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
            return path.find(el => el?.classList?.contains?.('phone-body-panel'))
                || event.target?.closest?.('.phone-body-panel')
                || null;
        };

        const bindDocumentDragEvents = () => {
            dragDoc.addEventListener('pointermove', handlePointerMove, { passive: false });
            dragDoc.addEventListener('pointerup', finishPointer);
            dragDoc.addEventListener('pointercancel', cancelPointer);
        };

        const unbindDocumentDragEvents = () => {
            dragDoc.removeEventListener('pointermove', handlePointerMove);
            dragDoc.removeEventListener('pointerup', finishPointer);
            dragDoc.removeEventListener('pointercancel', cancelPointer);
        };

        const startDragging = (event, phoneBody) => {
            if (activePointerId !== event.pointerId || !phoneBody || !isDesktopPhonePanelDragEnabled()) return;

            clearPressTimer();
            isDragging = true;
            suppressNextClick = true;
            currentX = Number.isFinite(currentX) ? currentX : event.clientX;
            currentY = Number.isFinite(currentY) ? currentY : event.clientY;
            phoneBody.style.removeProperty('transition');
            phoneBody.style.removeProperty('opacity');
            dragStartRect = phoneBody.getBoundingClientRect();
            dragBodySize = {
                width: Math.max(220, Math.round(dragStartRect.width || 300)),
                height: Math.max(360, Math.round(dragStartRect.height || 620))
            };
            dragOriginalPosition = {
                x: Number.parseFloat(panel.dataset.desktopX || '') || dragStartRect.left,
                y: Number.parseFloat(panel.dataset.desktopY || '') || dragStartRect.top
            };
            panel.classList.add('phone-panel-desktop-dragging');
            scheduleDragFrame(currentX - startX, currentY - startY);

            if (navigator.vibrate) navigator.vibrate(20);
        };

        panel.addEventListener('pointerdown', (event) => {
            if (!isDesktopPhonePanelDragEnabled()) return;
            if (event.button !== undefined && event.button !== 0) return;
            if (event.pointerType && event.pointerType !== 'mouse') return;

            const phoneBody = getPhoneBodyFromEvent(event);
            if (!phoneBody || isBlockedDragTarget(event.target)) return;
            if (!isPhonePanelDragHandle(event.target) && !isDesktopPhonePanelDragHotZone(event, phoneBody)) return;

            resetDragState();
            activePointerId = event.pointerId;
            activePhoneBody = phoneBody;
            startX = event.clientX;
            startY = event.clientY;
            currentX = startX;
            currentY = startY;
            try {
                panel.setPointerCapture?.(event.pointerId);
            } catch {}
            bindDocumentDragEvents();
        });

        const handlePointerMove = (event) => {
            if (activePointerId !== event.pointerId) return;

            const deltaX = event.clientX - startX;
            const deltaY = event.clientY - startY;

            currentX = event.clientX;
            currentY = event.clientY;

            if (!isDragging && (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10)) {
                startDragging(event, activePhoneBody);
            }
            if (!isDragging) return;

            event.preventDefault();
            event.stopPropagation();
            scheduleDragFrame(deltaX, deltaY);
        };

        const finishPointer = async (event) => {
            if (activePointerId !== event.pointerId) return;
            unbindDocumentDragEvents();

            const shouldSave = isDragging;
            const deltaX = currentX - startX;
            const deltaY = currentY - startY;
            const nextPosition = dragStartRect
                ? clampPhonePanelDesktopPosition({
                    x: dragStartRect.left + deltaX,
                    y: dragStartRect.top + deltaY
                }, dragBodySize)
                : {
                    x: currentX,
                    y: currentY
                };

            if (isDragging) {
                event.preventDefault();
                event.stopPropagation();
            }

            panel.classList.remove('phone-panel-desktop-dragging');
            try {
                panel.releasePointerCapture?.(event.pointerId);
            } catch {}
            resetDragState();

            if (shouldSave) {
                armNextClickSuppressor(event);
                savePhonePanelDesktopPosition(nextPosition);
            }
        };

        const cancelPointer = (event) => {
            if (activePointerId !== event.pointerId) return;
            unbindDocumentDragEvents();
            const restorePosition = dragOriginalPosition;
            panel.classList.remove('phone-panel-desktop-dragging');
            try {
                panel.releasePointerCapture?.(event.pointerId);
            } catch {}
            resetDragState();
            if (restorePosition) {
                applyPhonePanelDesktopPosition(restorePosition);
            }
        };

        panel.addEventListener('click', (event) => {
            if (!suppressNextClick && Date.now() > suppressClickUntil) return;
            if (!isDragHandleClick(event)) return;
            suppressNextClick = false;
            suppressClickUntil = 0;
            suppressClickCleanup?.();
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation?.();
        }, true);
    }

    function bindPhonePanelViewportGuards() {
        const shouldUpdatePhoneViewport = (target = document.activeElement) => {
            const panel = document.getElementById('phone-panel');
            if (!panel) return false;
            if (panel.classList?.contains('phone-panel-open')) return true;
            return !!(target && typeof panel.contains === 'function' && panel.contains(target));
        };
        const armPhoneKeyboardFallback = () => {
            _phoneKeyboardFallbackSuppressed = false;
            _phoneKeyboardLikelyOpenUntil = Date.now() + 700;
            _phoneKeyboardFallbackArmedAt = Date.now() + 160;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 40, settleDelay: 180 });
            startPhonePanelViewportWatchdog(2200);
        };
        const onViewportResize = () => {
            if (!shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ delay: 40, settleDelay: 160 });
            startPhonePanelViewportWatchdog(1800);
        };
        const onViewportScroll = () => {
            if (!shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 40, settleDelay: 140 });
            startPhonePanelViewportWatchdog(1200);
        };
        const onFocusIn = (event) => {
            if (!shouldUpdatePhoneViewport(event.target)) return;
            if (isPhoneTypingTarget(event.target)) armPhoneKeyboardFallback();
        };
        const onPointerDown = (event) => {
            if (!shouldUpdatePhoneViewport(event.target) || !isPhoneTypingTarget(event.target)) return;
            // A dismissed Android keyboard can leave the field focused, so focusin will not fire again.
            armPhoneKeyboardFallback();
        };
        const onInput = (event) => {
            const panel = document.getElementById('phone-panel');
            if (!panel?.contains?.(event.target) || !isPhoneTypingTarget(event.target)) return;
            if (!panel.classList.contains('phone-keyboard-open')) {
                schedulePhonePanelViewportUpdate({ immediate: true, delay: 40, settleDelay: 180 });
            }
            startPhonePanelViewportWatchdog(1600);
        };
        const onFocusOut = (event) => {
            if (!shouldUpdatePhoneViewport(event.target)) return;
            _phoneKeyboardFallbackArmedAt = 0;
            // Android 的收键盘动画可能晚于 focusout 数百毫秒完成。
            // 保持键盘态直到 viewport 恢复；900ms 复查用于兼容不补发 resize 的 WebView。
            _phoneKeyboardLikelyOpenUntil = Date.now() + 800;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 120, settleDelay: 900 });
            startPhonePanelViewportWatchdog(2400);
        };
        const onVisibilityChange = () => {
            if (document.visibilityState !== 'visible' || !shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 60, settleDelay: 300 });
            startPhonePanelViewportWatchdog(1800);
        };
        const onPageShow = () => {
            if (!shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 60, settleDelay: 300 });
            startPhonePanelViewportWatchdog(1800);
        };
        const onOrientationChange = () => {
            if (!shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 120, settleDelay: 700 });
            startPhonePanelViewportWatchdog(2600);
        };

        if (bindPhonePanelViewportGuards._handlers) {
            const prev = bindPhonePanelViewportGuards._handlers;
            window.removeEventListener('resize', prev.onViewportResize);
            if (window.visualViewport) {
                window.visualViewport.removeEventListener('resize', prev.onViewportResize);
                window.visualViewport.removeEventListener('scroll', prev.onViewportScroll);
            }
            if (prev.virtualKeyboard && prev.onVirtualKeyboardGeometry) {
                prev.virtualKeyboard.removeEventListener?.('geometrychange', prev.onVirtualKeyboardGeometry);
            }
            document.removeEventListener('focusin', prev.onFocusIn, true);
            document.removeEventListener('focusout', prev.onFocusOut, true);
            document.removeEventListener('pointerdown', prev.onPointerDown, true);
            document.removeEventListener('input', prev.onInput, true);
            document.removeEventListener('visibilitychange', prev.onVisibilityChange);
            window.removeEventListener('pageshow', prev.onPageShow);
            window.removeEventListener('orientationchange', prev.onOrientationChange);
        }

        const virtualKeyboard = navigator.virtualKeyboard || null;
        const onVirtualKeyboardGeometry = () => {
            _phoneVirtualKeyboardOffset = Math.max(0, Number(virtualKeyboard?.boundingRect?.height) || 0);
            if (!shouldUpdatePhoneViewport()) return;
            schedulePhonePanelViewportUpdate({ immediate: true, delay: 40, settleDelay: 180 });
            startPhonePanelViewportWatchdog(1800);
        };

        bindPhonePanelViewportGuards._handlers = {
            onViewportResize,
            onViewportScroll,
            onFocusIn,
            onFocusOut,
            onPointerDown,
            onInput,
            onVisibilityChange,
            onPageShow,
            onOrientationChange,
            onVirtualKeyboardGeometry,
            virtualKeyboard
        };

        window.addEventListener('resize', onViewportResize, { passive: true });

        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', onViewportResize, { passive: true });
            window.visualViewport.addEventListener('scroll', onViewportScroll, { passive: true });
        }
        virtualKeyboard?.addEventListener?.('geometrychange', onVirtualKeyboardGeometry);
        onVirtualKeyboardGeometry();

        document.addEventListener('focusin', onFocusIn, true);
        document.addEventListener('focusout', onFocusOut, true);
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('input', onInput, true);
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener('pageshow', onPageShow, { passive: true });
        window.addEventListener('orientationchange', onOrientationChange, { passive: true });
    }

    async function bindTauriTavernPhoneLayout(panel) {
        const hostReady = window.__TAURITAVERN__?.ready || window.__TAURITAVERN_MAIN_READY__;
        if (!window.__TAURITAVERN__ && !hostReady) return;

        const bindToken = ++_phoneTauriLayoutBindToken;
        panel.setAttribute('data-tt-mobile-surface', 'fullscreen-window');

        try {
            if (hostReady && typeof hostReady.then === 'function') {
                await hostReady;
            }
            if (bindToken !== _phoneTauriLayoutBindToken || panel !== document.getElementById('phone-panel')) return;

            const layout = window.__TAURITAVERN__?.api?.layout;
            if (!layout || typeof layout.subscribe !== 'function') return;

            if (typeof _phoneTauriLayoutUnsubscribe === 'function') {
                await _phoneTauriLayoutUnsubscribe();
            }
            _phoneTauriLayoutUnsubscribe = null;

            const unsubscribe = await layout.subscribe((snapshot) => {
                if (bindToken !== _phoneTauriLayoutBindToken || panel !== document.getElementById('phone-panel')) return;

                const activeSurface = snapshot?.ime?.activeSurface || null;
                const activeElement = document.activeElement;
                const targetsPhone = activeSurface === panel
                    || (activeSurface instanceof Element && panel.contains(activeSurface))
                    || (activeElement instanceof Element && panel.contains(activeElement));
                const nextOffset = targetsPhone
                    ? Math.max(0, Number(snapshot?.ime?.keyboardOffset) || 0)
                    : 0;
                const changed = Math.abs(nextOffset - _phoneHostKeyboardOffset) >= 1;
                _phoneHostKeyboardOffset = nextOffset;

                if (changed || panel.classList.contains('phone-panel-open')) {
                    schedulePhonePanelViewportUpdate({ immediate: true, delay: 40, settleDelay: 180 });
                    startPhonePanelViewportWatchdog(1800);
                }
            });

            if (bindToken !== _phoneTauriLayoutBindToken || panel !== document.getElementById('phone-panel')) {
                await unsubscribe?.();
                return;
            }
            _phoneTauriLayoutUnsubscribe = unsubscribe;
        } catch (error) {
            if (bindToken === _phoneTauriLayoutBindToken) {
                _phoneHostKeyboardOffset = 0;
            }
            console.warn('[手机插件] TauriTavern 移动布局兼容层初始化失败:', error);
        }
    }

    async function loadCoreModules() {
        if (modulesLoaded) return;

        const startTime = performance.now();
        if (!window.VirtualPhoneRawFetch && typeof window.fetch === 'function') {
            window.VirtualPhoneRawFetch = window.fetch.bind(window);
        }

        // 🔥 彻底废弃懒加载，将最核心的5个大脑模块在启动时一口气全部读入内存！
        const [
            appsModule,
            storageModule,
            apiManagerModule,
            timeManagerModule,      // 👈 新增：时间推算引擎
            promptManagerModule,    // 👈 新增：全局提示词中枢
            ttsManagerModule,
            imageGenerationManagerModule,
            worldbookManagerModule
        ] = await Promise.all([
            import('./config/apps.js'),
            import('./config/storage.js?v=20261230-host-api'),
            import('./config/api-manager.js?v=20261230-host-api'),
            import('./config/time-manager.js'),    // 👈 取消懒加载
        import('./config/prompt-manager.js?v=20261120-call-end-example'),  // 👈 取消懒加载
            import('./config/tts-manager.js?v=20260607-mimo-relay-worker'),
        import('./config/image-generation-manager.js?v=20261114-public-image-api'),
            import('./config/worldbook-manager.js?v=20261129-worldbook-entry-folds')
        ]);

        APPS = appsModule.APPS;
        PhoneStorage = storageModule.PhoneStorage;
        ApiManager = apiManagerModule.ApiManager;
        TimeManager = timeManagerModule.TimeManager;       // 👈 绑定类
        PromptManager = promptManagerModule.PromptManager; // 👈 绑定类
        TtsManager = ttsManagerModule.TtsManager;
        ImageGenerationManager = imageGenerationManagerModule.ImageGenerationManager;
        WorldbookManager = worldbookManagerModule.WorldbookManager;

        // 初始化核心对象
        currentApps = JSON.parse(JSON.stringify(APPS));
        storage = new PhoneStorage();
        ensureWechatInteractionDefaults();
        settings = storage.loadSettings();

        // 🔥 立即实例化时间和提示词，拔除任何延迟隐患！
        timeManager = new TimeManager(storage);
        promptManager = new PromptManager(storage);
        ttsManager = new TtsManager(storage);
        imageGenerationManager = new ImageGenerationManager(storage);
        worldbookManager = new WorldbookManager(storage);
        promptManager.ensureLoaded(); // 强制把所有提示词立即读入内存待命

        modulesLoaded = true;

        const endTime = performance.now();
        console.log(`✅ 虚拟手机核心模块加载完成 (${Math.round(endTime - startTime)}ms)`);
    }

    // 🔥 UI 模块加载状态
    let uiModulesLoaded = false;

    // 🔥 按需加载 UI 模块（打开手机面板时才加载）
    async function loadUIModules() {
        if (uiModulesLoaded) return;

        const startTime = performance.now();

        const [
            phoneShellModule,
            homeScreenModule,
            imageUploadModule
        ] = await Promise.all([
            import(`./phone/phone-shell.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_CSS_REVISION}-20261115-view-layer-visibility`),
            import(`./phone/home-screen.js?v=${ST_PHONE_VERSION}&r=20261119-home-persona-avatar`),
            import(`./apps/settings/image-upload.js?v=${ST_PHONE_VERSION}&r=20261201-album-bulk-delete`)
        ]);

        PhoneShell = phoneShellModule.PhoneShell;
        HomeScreen = homeScreenModule.HomeScreen;
        ImageUploadManager = imageUploadModule.ImageUploadManager;

        uiModulesLoaded = true;

        const endTime = performance.now();
        console.log(`✅ 虚拟手机 UI 模块加载完成 (${Math.round(endTime - startTime)}ms)`);
    }

    // 🔥 按需加载 TimeManager
    async function loadTimeManager() {
        if (window.VirtualPhone) window.VirtualPhone.timeManager = timeManager;
        return timeManager;
    }

    // 🔥 按需加载 PromptManager
    async function loadPromptManager() {
        if (window.VirtualPhone) window.VirtualPhone.promptManager = promptManager;
        return promptManager;
    }

    // 🔥 按需加载设置模块
    async function loadSettingsModule() {
        if (!SettingsApp) {
            const module = await import(`./apps/settings/settings-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}-20261230-shared-connection`);
            SettingsApp = module.SettingsApp;
        }
        return SettingsApp;
    }

    // 🔥 新版：轻量级XML格式微信标签（简单闭合标签，属性在内容里）
    const WECHAT_OPEN_TAG_PATTERN = '<\\s*wechat\\b[^>]*>';
    const WECHAT_CLOSE_TAG_PATTERN = '<\\s*\\/\\s*wechat\\s*>';
    const WECHAT_TAG_CONTENT_PATTERN = `((?:(?!${WECHAT_OPEN_TAG_PATTERN})[\\s\\S])*?)`;
    const WECHAT_TAG_REGEX_NEW = new RegExp(
        `${WECHAT_OPEN_TAG_PATTERN}${WECHAT_TAG_CONTENT_PATTERN}${WECHAT_CLOSE_TAG_PATTERN}`,
        'gi'
    );
    const WECHAT_TAG_REGEX_SINGLE = new RegExp(
        `${WECHAT_OPEN_TAG_PATTERN}${WECHAT_TAG_CONTENT_PATTERN}${WECHAT_CLOSE_TAG_PATTERN}`,
        'i'
    );
    const WECHAT_HTML_OPEN_TAG_PATTERN = '(?:<\\s*wechat\\b[^>]*>|&lt;\\s*wechat\\b(?:(?!&gt;)[\\s\\S])*?&gt;)';
    const WECHAT_HTML_CLOSE_TAG_PATTERN = '(?:<\\s*\\/\\s*wechat\\s*>|&lt;\\s*\\/\\s*wechat\\s*&gt;)';
    const WECHAT_HTML_TAG_REGEX = new RegExp(
        `(?:<p>|<br>\\s*)*(?:<pre><code[^>]*>)?${WECHAT_HTML_OPEN_TAG_PATTERN}`
        + `(?:(?!${WECHAT_HTML_OPEN_TAG_PATTERN})[\\s\\S])*?${WECHAT_HTML_CLOSE_TAG_PATTERN}`
        + '(?:<\\/code><\\/pre>)?(?:<\\/p>)?',
        'gi'
    );
    const WECHAT_HTML_SAFE_FALLBACK_REGEX = new RegExp(
        `(?:^|<p>|<br>\\s*)(?:<pre><code[^>]*>)?${WECHAT_HTML_OPEN_TAG_PATTERN}`
        + '\\s*(?:<!--|&lt;!--)[\\s\\S]*$',
        'i'
    );
    const WECHAT_OFFLINE_REGEX = /<wechat><\/wechat>/gi;
    const WECHAT_EMPTY_REGEX = /<wechat><\/wechat>/gi;

    // 兼容旧版标签（逐步废弃）
    const LEGACY_PHONE_TAG = /<Phone>([\s\S]*?)<\/Phone>/gi;
    const LEGACY_WECHAT_TAG = /<wechat\s+chatId="([^"]+)"\s+from="([^"]+)">((?:(?!<\s*wechat\b[^>]*>)[\s\S])*?)<\/wechat>/gi;
    const HONEY_INVITE_TAG_REGEX = /^[［\[]\s*蜜语\s*[］\]]\s*(?:[（(]\s*([^）)]*)\s*[）)])?\s*$/i;

    // 来电标签正则
    const PHONE_CALL_REGEX = /\[手机来电通话\]\s*呼叫方[：:\s]+([^<。\.\n\r]+)/i;
    const PHONE_RECIPIENT_REGEX = /(?:接听人|接收人|被叫方|recipient|receiver)\s*[:：]\s*([^<。\.\n\r]+)/i;

    // 音乐标签正则（新版完整卡片格式，兼容大小写/空格/属性）
    const MUSIC_TAG_REGEX = /<\s*music\b[^>]*>([\s\S]*?)<\/\s*music\s*>/gi;

    const _fallbackNotificationQueue = [];

    const PHONE_PARSER_REASONING_TAGS = ['think', 'thinking', 'reasoning', 'analysis', 'reflection'];

    function maskPhoneParserReasoningBlocks(text) {
        let out = String(text || '');
        PHONE_PARSER_REASONING_TAGS.forEach((tag) => {
            const blockRegex = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, 'gi');
            out = out.replace(blockRegex, block => block.replace(/[^\r\n]/g, ' '));
        });
        return out;
    }

    function stripWechatCommentWrapper(text) {
        let out = String(text || '').replace(/\r\n/g, '\n').trim();
        if (!out) return '';

        const wrappedMatch = out.match(/^<!--\s*([\s\S]*?)\s*-->$/);
        if (wrappedMatch) {
            out = String(wrappedMatch[1] || '');
        }

        return out
            .replace(/^\s*<!--\s*/i, '')
            .replace(/\s*-->\s*$/i, '')
            .replace(/^\s*<!--\s*$/gim, '')
            .replace(/^\s*-->\s*$/gim, '')
            .trim();
    }

    function extractWechatTagPayload(text) {
        const match = String(text || '').match(WECHAT_TAG_REGEX_SINGLE);
        if (!match) return '';
        return stripWechatCommentWrapper(match[1]);
    }

    function decodePhoneTagBoundaryEntities(text, tagNames = ['wechat']) {
        let out = String(text || '');
        const names = Array.isArray(tagNames) ? tagNames : [tagNames];
        names
            .map(name => String(name || '').trim())
            .filter(Boolean)
            .forEach(name => {
                const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const tagHead = /^[A-Za-z][A-Za-z0-9_-]*$/.test(name)
                    ? `${escapedName}\\b`
                    : escapedName;
                out = out
                    .replace(new RegExp(`&lt;(\\s*)(${tagHead}[\\s\\S]*?)&gt;`, 'gi'), '<$1$2>')
                    .replace(new RegExp(`&#60;(\\s*)(${tagHead}[\\s\\S]*?)&#62;`, 'gi'), '<$1$2>')
                    .replace(new RegExp(`&lt;(\\s*)/(\\s*)(${tagHead}[\\s\\S]*?)(\\s*)&gt;`, 'gi'), '<$1/$2$3$4>')
                    .replace(new RegExp(`&#60;(\\s*)/(\\s*)(${tagHead}[\\s\\S]*?)(\\s*)&#62;`, 'gi'), '<$1/$2$3$4>');
            });
        return out;
    }

    function decodeWechatTextEntities(text) {
        return String(text || '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&');
    }
    let _isFallbackNotificationShowing = false;
    let _currentFallbackNotificationData = null;
    let _currentFallbackNotificationEl = null;
    const FALLBACK_NOTIFICATION_VISIBLE_MS = 5000;
    const WEIBO_NOTIFY_AVATAR = {
        avatarText: '微',
        avatarBg: '#ff8200',
        avatarColor: '#fff'
    };

    function _isLikelyImagePath(value) {
        const v = String(value || '').trim();
        return /^(https?:\/\/|data:image\/|\/)/i.test(v);
    }

    function _normalizeWechatAvatarPath(value) {
        const raw = String(value || '').trim().replace(/\\/g, '/');
        if (!raw) return '';
        if (/^(https?:\/\/|data:image\/|\/)/i.test(raw)) return raw;

        // 兼容旧数据：male001.png / female001.png / avatars/male001.png
        const cleaned = raw
            .replace(/^(?:\.\.?\/)+/g, '')
            .replace(/^apps\/wechat\/avatars\//i, '')
            .replace(/^avatars\//i, '')
            .replace(/^\.?\//, '');

        if (!cleaned || /\s/.test(cleaned)) return '';

        if (/^(male|female)\d+$/i.test(cleaned)) {
            return new URL(`apps/wechat/avatars/${cleaned}.png`, ST_PHONE_BASE_URL).href;
        }
        if (/^(male|female)\d+\.(png|jpg|jpeg|webp|gif)$/i.test(cleaned)) {
            return new URL(`apps/wechat/avatars/${cleaned}`, ST_PHONE_BASE_URL).href;
        }
        if (/^[a-z0-9._-]+\.(png|jpg|jpeg|webp|gif)$/i.test(cleaned)) {
            return new URL(`apps/wechat/avatars/${cleaned}`, ST_PHONE_BASE_URL).href;
        }

        return '';
    }

    const _DEFAULT_WECHAT_FRIEND_AVATAR = new URL('apps/wechat/backgrounds/wxcstx.jpg', ST_PHONE_BASE_URL).href;
    const _DEFAULT_WECHAT_GROUP_AVATAR = new URL('apps/wechat/backgrounds/wxqtx.jpg', ST_PHONE_BASE_URL).href;

    function _resolveWechatNotificationAvatar(wechatData, chat, existingContact, data = {}) {
        const isGroup = (chat?.type === 'group') || String(data?.chatType || '').toLowerCase() === 'group';

        // 1) 用户自定义头像优先
        const directCandidates = [
            String(chat?.avatar || '').trim(),
            String(data?.avatar || '').trim(),
            String(existingContact?.avatar || '').trim()
        ];
        for (const candidate of directCandidates) {
            const normalized = _normalizeWechatAvatarPath(candidate);
            if (normalized) return normalized;
        }

        if (isGroup) return _DEFAULT_WECHAT_GROUP_AVATAR;
        if (!wechatData) return _DEFAULT_WECHAT_FRIEND_AVATAR;

        // 2) 自动头像映射（按 contactId/name 多键尝试）
        const keySet = new Set([
            chat?.contactId,
            existingContact?.id,
            data?.contact,
            existingContact?.name,
            chat?.name
        ].filter(Boolean).map(v => String(v).trim()));

        for (const key of keySet) {
            const autoAv = _normalizeWechatAvatarPath(wechatData.getContactAutoAvatar?.(key));
            if (autoAv) return autoAv;
        }

        // 3) 兼容旧存档：直接读 contactAutoAvatarMap 里的相对文件名
        const autoMap = (typeof wechatData.getContactAutoAvatarMap === 'function')
            ? wechatData.getContactAutoAvatarMap()
            : null;
        if (autoMap && typeof autoMap === 'object') {
            for (const key of keySet) {
                const fromMap = _normalizeWechatAvatarPath(autoMap[key]);
                if (fromMap) return fromMap;
            }
        }

        return _DEFAULT_WECHAT_FRIEND_AVATAR;
    }

    function _buildFallbackAvatarElement(meta = {}, icon = '📱') {
        const avatarEl = document.createElement('div');
        avatarEl.className = 'notification-avatar';

        if (meta.avatarBg) avatarEl.style.background = String(meta.avatarBg);
        if (meta.avatarColor) avatarEl.style.color = String(meta.avatarColor);

        const avatarRaw = String(meta.avatar || '').trim();
        if (avatarRaw && _isLikelyImagePath(avatarRaw)) {
            const img = document.createElement('img');
            img.src = avatarRaw;
            img.alt = String(meta.name || 'avatar');
            avatarEl.appendChild(img);
            return avatarEl;
        }

        const text = document.createElement('span');
        text.className = 'notification-avatar-text';
        const fallbackText = String(meta.avatarText || (meta.isGroup ? Array.from(String(meta.name || '').trim())[0] || '群' : (icon === '📱' ? '微' : '👤'))).trim();
        text.textContent = avatarRaw || fallbackText;
        avatarEl.appendChild(text);
        return avatarEl;
    }

    function _drainFallbackNotificationQueue() {
        if (_isFallbackNotificationShowing) return;
        const next = _fallbackNotificationQueue.shift();
        if (!next) return;

        _isFallbackNotificationShowing = true;

        const iconMap = {
            '📱': 'fa-solid fa-mobile-screen',
            '💬': 'fa-solid fa-comment',
            '✅': 'fa-solid fa-check',
            '❌': 'fa-solid fa-xmark',
            '⚠️': 'fa-solid fa-triangle-exclamation',
            '🎵': 'fa-solid fa-music',
            '🌐': 'fa-solid fa-globe',
            '🚧': 'fa-solid fa-wrench',
            '📞': 'fa-solid fa-phone',
            '📵': 'fa-solid fa-phone-slash',
            '📹': 'fa-solid fa-video',
            '⏳': 'fa-solid fa-hourglass-half',
            '🔄': 'fa-solid fa-rotate',
            '📋': 'fa-solid fa-clipboard',
            '🏷️': 'fa-solid fa-tag',
            '📰': 'fa-solid fa-newspaper',
            '📍': 'fa-solid fa-location-dot',
            '🧧': 'fa-solid fa-envelope',
            '🗑️': 'fa-solid fa-trash',
        };
        const faClass = iconMap[next.icon] || 'fa-solid fa-bell';

        const meta = next.meta || {};
        const useRichLayout = !!(meta.avatar || meta.avatarText || meta.name || meta.content || meta.timeText);

        const notification = document.createElement('div');
        notification.className = `phone-notification notification-current${useRichLayout ? ' phone-notification-rich' : ''}`;
        notification.style.position = 'fixed';
        notification.style.top = '56px';
        notification.style.left = '50%';
        notification.style.transform = 'translateX(-50%)';
        notification.style.zIndex = '120000';
        notification.style.pointerEvents = 'none';

        if (useRichLayout) {
            const avatarEl = _buildFallbackAvatarElement(meta, next.icon);

            const contentEl = document.createElement('div');
            contentEl.className = 'notification-content';

            const headerEl = document.createElement('div');
            headerEl.className = 'notification-header';

            const titleEl = document.createElement('div');
            titleEl.className = 'notification-title';
            titleEl.textContent = String(meta.name || next.title || '');

            const timeEl = document.createElement('div');
            timeEl.className = 'notification-time';
            timeEl.textContent = String(meta.timeText || '刚刚');

            const messageEl = document.createElement('div');
            messageEl.className = 'notification-message';
            messageEl.textContent = String(meta.content || next.message || '');

            headerEl.appendChild(titleEl);
            headerEl.appendChild(timeEl);
            contentEl.appendChild(headerEl);
            contentEl.appendChild(messageEl);
            notification.appendChild(avatarEl);
            notification.appendChild(contentEl);
        } else {
            const iconEl = document.createElement('div');
            iconEl.className = 'notification-icon';
            iconEl.innerHTML = `<i class="${faClass}"></i>`;

            const contentEl = document.createElement('div');
            contentEl.className = 'notification-content';

            const titleEl = document.createElement('div');
            titleEl.className = 'notification-title';
            titleEl.textContent = next.title;

            const messageEl = document.createElement('div');
            messageEl.className = 'notification-message';
            messageEl.textContent = next.message;

            contentEl.appendChild(titleEl);
            contentEl.appendChild(messageEl);
            notification.appendChild(iconEl);
            notification.appendChild(contentEl);
        }

        _currentFallbackNotificationData = next;
        _currentFallbackNotificationEl = notification;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.classList.add('fade-out');
            setTimeout(() => {
                notification.remove();
                _isFallbackNotificationShowing = false;
                _currentFallbackNotificationData = null;
                _currentFallbackNotificationEl = null;
                _drainFallbackNotificationQueue();
            }, 320);
        }, FALLBACK_NOTIFICATION_VISIBLE_MS);
    }

    function showUnifiedPhoneNotification(title, message, icon = '📱', options = {}) {
        const safeTitle = String(title || '系统提示');
        const safeMessage = String(message || '');
        const meta = (options && typeof options === 'object') ? options : {};
        const senderKey = String(meta.senderKey || `${safeTitle}:${safeMessage}:${icon}`);

        // 核心修复：检查手机面板是否真实可见
        const phonePanel = document.getElementById('phone-panel');
        const isPhoneOpen = phonePanel && phonePanel.classList.contains('phone-panel-open');

        // 只有当手机壳存在，且手机面板是打开状态时，才把通知渲染进手机壳里
        if (isPhoneOpen && phoneShell?.showNotification && phoneShell.container) {
            phoneShell.showNotification(safeTitle, safeMessage, icon, { ...meta, senderKey });
            return;
        }

        // 如果当前显示的是同一个 senderKey，直接热更新文字
        if (_isFallbackNotificationShowing && _currentFallbackNotificationData?.senderKey === senderKey && _currentFallbackNotificationEl) {
            const titleEl = _currentFallbackNotificationEl.querySelector('.notification-title');
            const messageEl = _currentFallbackNotificationEl.querySelector('.notification-message');
            const timeEl = _currentFallbackNotificationEl.querySelector('.notification-time');
            if (titleEl) titleEl.textContent = String(meta.name || safeTitle);
            if (messageEl) messageEl.textContent = String(meta.content || safeMessage);
            if (timeEl) timeEl.textContent = String(meta.timeText || '刚刚');
            return;
        }

        // 队列中已存在同一 senderKey，更新为最新内容
        const queuedSame = _fallbackNotificationQueue.find(item => item.senderKey === senderKey);
        if (queuedSame) {
            queuedSame.title = safeTitle;
            queuedSame.message = safeMessage;
            queuedSame.icon = icon;
            queuedSame.meta = meta;
            return;
        }

        // 兜底：即使手机面板未打开，也通过统一队列逐条显示
        _fallbackNotificationQueue.push({
            title: safeTitle,
            message: safeMessage,
            icon: icon,
            meta: meta,
            senderKey: senderKey
        });
        _drainFallbackNotificationQueue();
    }

    let _lastCalendarReminderCheckTime = null;
    let _pendingNewChatPhoneDataMigration = null;

    function clonePhoneDataForMigration(value) {
        try {
            if (typeof structuredClone === 'function') return structuredClone(value);
        } catch (e) {}
        try {
            return JSON.parse(JSON.stringify(value || {}));
        } catch (e) {
            console.warn('[ST-Phone] 复制手机数据快照失败:', e);
            return null;
        }
    }

    function getPhoneChatStoreFromContext(context = null, create = false) {
        const ctx = context || getContext();
        if (!ctx?.chatMetadata) return null;
        const namespace = storage?.NAMESPACE || 'st_virtual_phone';
        if (!ctx.chatMetadata[namespace] && create) ctx.chatMetadata[namespace] = {};
        return ctx.chatMetadata[namespace] || null;
    }

    function getCurrentTavernChatIdentity(context = null) {
        const ctx = context || getContext();
        return String(ctx?.chatMetadata?.file_name || ctx?.chatId || '').trim();
    }

    function getCurrentTavernCharacterIdentity(context = null) {
        const ctx = context || getContext();
        if (!ctx) return '';

        const groupId = String(ctx.groupId ?? ctx.group?.id ?? '').trim();
        if (groupId) return `group:${groupId}`;

        const characterId = ctx.characterId;
        const character = (characterId !== undefined && characterId !== null)
            ? (ctx.characters?.[characterId] || window.characters?.[characterId] || null)
            : null;
        const avatar = String(character?.avatar || character?.data?.avatar || '').trim();
        const name = String(character?.name || character?.data?.name || ctx.name2 || '').trim();

        if (/^SillyTavern System$/i.test(name)) return 'lobby';
        if (avatar) return `avatar:${avatar}`;
        if (characterId !== undefined && characterId !== null && String(characterId).trim()) {
            return `id:${String(characterId).trim()}|name:${name || 'character'}`;
        }
        return name ? `name:${name}` : '';
    }

    function getCurrentTavernConversationIdentity(context = null) {
        const ctx = context || getContext();
        const characterIdentity = getCurrentTavernCharacterIdentity(ctx) || 'unknown-character';
        const chatIdentity = getCurrentTavernChatIdentity(ctx) || 'unknown-chat';
        return `${characterIdentity}::${chatIdentity}`;
    }

    function capturePhoneDataForNewChatMigration() {
        const ctx = getContext();
        const sourceChatId = getCurrentTavernChatIdentity(ctx);
        const sourceStore = getPhoneChatStoreFromContext(ctx, false);
        const snapshot = clonePhoneDataForMigration(sourceStore || {});
        if (!snapshot || !Object.keys(snapshot).length) {
            _pendingNewChatPhoneDataMigration = null;
            return false;
        }

        _pendingNewChatPhoneDataMigration = {
            sourceChatId,
            sourceCharacterIdentity: getCurrentTavernCharacterIdentity(ctx),
            snapshot,
            capturedAt: Date.now()
        };
        console.log('[ST-Phone] 已暂存当前手机数据，等待新聊天确认后迁移');
        return true;
    }

    function cancelPendingPhoneDataMigration(reason = 'cancelled') {
        if (!_pendingNewChatPhoneDataMigration) return;
        console.log('[ST-Phone] 已取消手机数据迁移:', reason);
        _pendingNewChatPhoneDataMigration = null;
    }

    function applyPendingPhoneDataMigrationToCurrentChat() {
        const pending = _pendingNewChatPhoneDataMigration;
        if (!pending?.snapshot) return false;
        _pendingNewChatPhoneDataMigration = null;

        if (!pending.confirmedAt) {
            console.log('[ST-Phone] 新聊天未确认，跳过手机数据迁移');
            return false;
        }

        if (Date.now() - Number(pending.capturedAt || 0) > 120000) {
            console.warn('[ST-Phone] 手机数据迁移快照已过期，跳过');
            return false;
        }

        const ctx = getContext();
        const targetChatId = getCurrentTavernChatIdentity(ctx);
        const targetCharacterIdentity = getCurrentTavernCharacterIdentity(ctx);
        if (!pending.sourceCharacterIdentity
            || !targetCharacterIdentity
            || pending.sourceCharacterIdentity !== targetCharacterIdentity) {
            console.log('[ST-Phone] 角色卡已切换，取消继承上一角色的手机数据');
            return false;
        }
        if (pending.sourceChatId && targetChatId && pending.sourceChatId === targetChatId) {
            console.warn('[ST-Phone] 新聊天未切换，跳过手机数据迁移');
            return false;
        }

        const targetStore = getPhoneChatStoreFromContext(ctx, true);
        if (!targetStore) return false;
        const migrated = clonePhoneDataForMigration(pending.snapshot);
        if (!migrated) return false;

        Object.keys(targetStore).forEach(key => delete targetStore[key]);
        Object.assign(targetStore, migrated);

        try {
            if (typeof window.saveChatDebounced === 'function') {
                window.saveChatDebounced();
            } else if (typeof ctx?.saveChat === 'function') {
                ctx.saveChat();
            }
        } catch (e) {
            console.warn('[ST-Phone] 保存迁移后的手机数据失败:', e);
        }

        console.log('[ST-Phone] 已将当前手机数据迁移到新聊天:', targetChatId || '(unknown)');
        return true;
    }

    function isNewChatPhoneMigrationPopup(control) {
        const popup = control?.closest?.('.popup, #dialogue_popup, [data-dialogue-type]');
        if (!popup) return false;

        // TT 将确认标题译为“开始新的聊天？”，不能依赖原生酒馆的中文文案。
        // 删除旧聊天复选框和 i18n 键在不同语言/前端中保持稳定。
        if (popup.querySelector?.('#del_chat_checkbox, [data-i18n="Start new chat?"]')) return true;
        return /开始\s*新(?:的)?\s*聊天|Start new chat/i.test(String(popup.textContent || ''));
    }

    function bindNewChatPhoneDataMigration() {
        if (window.__stPhoneNewChatMigrationBound) return;
        window.__stPhoneNewChatMigrationBound = true;

        document.addEventListener('click', (event) => {
            const target = event.target;
            const startOption = target?.closest?.('#option_start_new_chat');
            if (startOption) {
                capturePhoneDataForNewChatMigration();
                return;
            }

            const confirmBtn = target?.closest?.('.popup-button-ok, #dialogue_popup_ok');
            if (confirmBtn && _pendingNewChatPhoneDataMigration && isNewChatPhoneMigrationPopup(confirmBtn)) {
                _pendingNewChatPhoneDataMigration.confirmedAt = Date.now();
                return;
            }

            const cancelBtn = target?.closest?.('.popup-button-cancel, .popup-button-close, #dialogue_popup_cancel');
            if (cancelBtn && _pendingNewChatPhoneDataMigration && isNewChatPhoneMigrationPopup(cancelBtn)) {
                cancelPendingPhoneDataMigration('new_chat_cancelled');
            }
        }, true);

        // WebKit 的返回/关闭操作通过 dialog cancel 事件取消，不一定点击取消按钮。
        document.addEventListener('cancel', (event) => {
            if (_pendingNewChatPhoneDataMigration && isNewChatPhoneMigrationPopup(event.target)) {
                cancelPendingPhoneDataMigration('new_chat_cancelled');
            }
        }, true);
    }

    async function checkCalendarScheduleReminders(currentTime = null) {
        try {
            if (!storage) return;
            const tm = timeManager || window.VirtualPhone?.timeManager || await loadTimeManager();
            const latestTime = currentTime || tm?.getCurrentStoryTime?.();
            if (!latestTime?.date || !latestTime?.time) return;

            if (!window.VirtualPhone?._calendarReminderApp) {
                const module = await import(`./apps/calendar/calendar-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`);
                window.VirtualPhone._calendarReminderApp = new module.CalendarApp(null, storage);
            }

            window.VirtualPhone._calendarReminderApp.checkScheduleReminders?.(latestTime, {
                previousTime: _lastCalendarReminderCheckTime
            });
            _lastCalendarReminderCheckTime = { ...latestTime };
        } catch (e) {
            console.warn('[Calendar] 日程提醒检测失败:', e);
        }
    }

    function playWechatMessageSound(options = {}) {
        try {
            const rawEnabled = storage?.get?.(WECHAT_MESSAGE_SOUND_ENABLED_KEY);
            if (!(rawEnabled === true || rawEnabled === 'true' || rawEnabled === 1 || rawEnabled === '1')) return false;

            const now = Date.now();
            const rawThrottleMs = Number.parseInt(options.throttleMs, 10);
            const throttleMs = Math.max(0, Number.isFinite(rawThrottleMs) ? rawThrottleMs : 450);
            if (throttleMs && now - _wechatMessageSoundLastAt < throttleMs) return false;
            _wechatMessageSoundLastAt = now;

            if (!_wechatMessageAudio) {
                _wechatMessageAudio = new Audio(WECHAT_MESSAGE_SOUND_URL);
                _wechatMessageAudio.preload = 'auto';
                _wechatMessageAudio.volume = 0.82;
            }
            _wechatMessageAudio.currentTime = 0;
            const playTask = _wechatMessageAudio.play();
            if (playTask?.catch) {
                playTask.catch(err => {
                    console.warn('⚠️ [微信提示音] 播放失败，可能被浏览器自动播放策略拦截:', err);
                });
            }
            return true;
        } catch (err) {
            console.warn('⚠️ [微信提示音] 播放异常:', err);
            return false;
        }
    }

    function escapePhoneHtml(value = '') {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    async function ensureHoneyAppReady() {
        if (window.VirtualPhone?.honeyApp) {
            window.VirtualPhone.honeyApp.attachRuntime?.(phoneShell, storage);
            return window.VirtualPhone.honeyApp;
        }
        const module = await import(`./apps/honey/honey-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_HONEY_ASSET_REVISION}`);
        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (!window.VirtualPhone.honeyApp) {
            window.VirtualPhone.honeyApp = new module.HoneyApp(phoneShell, storage);
        }
        window.VirtualPhone.honeyApp.attachRuntime?.(phoneShell, storage);
        return window.VirtualPhone.honeyApp;
    }

    async function handleWechatHoneyInviteAction({ action, contactName, chatId, message = '' } = {}) {
        const safeAction = String(action || '').trim();
        const safeContactName = String(contactName || '').trim();
        if (!safeContactName || !window.VirtualPhone?.cachedWechatData) return;
        const wechatData = window.VirtualPhone.cachedWechatData;
        if (safeAction === 'reject') {
            wechatData.recordHoneyInviteDecision?.(safeContactName, 'rejected', { message });
            phoneShell?.showNotification?.('蜜语邀约', '已拒绝，对方会在下轮知道结果', '💔');
            return;
        }
        if (safeAction !== 'accept') return;

        try {
            const honeyApp = await ensureHoneyAppReady();
            const host = honeyApp.honeyData?.ensureFollowedHostFromWechat?.(safeContactName, {
                title: '',
                intro: '你接受了微信好友发起的蜜语邀约。'
            });
            const hostName = host?.name || safeContactName;
            wechatData.recordHoneyInviteDecision?.(safeContactName, 'accepted', { message });
            if (chatId) wechatData.setHoneyHistoryInjectionForChat?.(chatId, true);
            window.dispatchEvent(new CustomEvent('phone:openApp', { detail: { appId: 'honey' } }));
            setTimeout(() => {
                const app = window.VirtualPhone?.honeyApp;
                app?.openFollowedHostLive?.(hostName, {
                    autoGenerateIfMissing: false,
                    title: `${hostName} 的直播间`,
                    intro: '微信好友主动邀请你进入蜜语直播间。',
                    inviteSource: 'friend_invite'
                });
            }, 180);
        } catch (e) {
            console.error('[微信蜜语邀约] 接受失败:', e);
            phoneShell?.showNotification?.('蜜语邀约', '打开蜜语失败：' + (e?.message || e), '⚠️');
        }
    }

    function updateWechatHoneyInviteMessageStatus({ chatId = '', messageId = '', status = '' } = {}) {
        const safeChatId = String(chatId || '').trim();
        const safeStatus = String(status || '').trim();
        if (!safeChatId || !safeStatus || !window.VirtualPhone?.cachedWechatData) return null;
        const wechatData = window.VirtualPhone.cachedWechatData;
        let safeMessageId = String(messageId || '').trim();
        if (!safeMessageId) {
            const messages = wechatData.getMessages?.(safeChatId) || [];
            const lastInvite = [...messages].reverse().find(msg => msg?.type === 'honey_invite');
            safeMessageId = String(lastInvite?.id || '').trim();
        }
        if (!safeMessageId) return null;
        const updated = wechatData.updateMessageById?.(safeChatId, safeMessageId, {
            honeyInviteStatus: safeStatus,
            content: `[蜜语]（${safeStatus}）`
        });

        const wechatApp = window.VirtualPhone?.wechatApp;
        const chatView = wechatApp?.chatView;
        if (wechatApp?.currentChat?.id === safeChatId && typeof chatView?.smartUpdateMessages === 'function') {
            const messages = wechatData.getMessages?.(safeChatId) || [];
            const userInfo = wechatData.getUserInfo?.() || {};
            chatView.smartUpdateMessages(messages, userInfo);
        }
        return updated;
    }

    function showWechatHoneyInvitePopup({ contactName, chatId, messageId, message = '' } = {}) {
        const safeContactName = String(contactName || '').trim();
        if (!safeContactName) return;
        const fingerprint = `${chatId || ''}:${messageId || ''}:${safeContactName}`;
        const old = document.getElementById('st-phone-honey-invite-modal');
        if (old?.dataset?.fingerprint === fingerprint) return;
        old?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'st-phone-honey-invite-modal';
        overlay.className = 'st-phone-honey-invite-modal honey-live-collab-modal';
        overlay.dataset.fingerprint = fingerprint;
        overlay.innerHTML = `
            <button class="st-phone-honey-invite-backdrop honey-live-collab-modal-backdrop" type="button" data-action="dismiss" aria-label="关闭蜜语邀约"></button>
            <div class="st-phone-honey-invite-panel honey-live-collab-modal-panel" role="dialog" aria-modal="true" aria-label="蜜语邀约">
                <div class="honey-live-collab-modal-head">
                    <div class="honey-live-collab-modal-title">蜜语邀请</div>
                    <button class="honey-live-collab-modal-close" type="button" data-action="dismiss" aria-label="关闭蜜语邀约">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
                <div class="st-phone-honey-invite-text">${escapePhoneHtml(safeContactName)} 邀请你进入蜜语直播间。</div>
                <div class="st-phone-honey-invite-actions">
                    <button class="st-phone-honey-invite-action is-reject" type="button" data-action="reject">拒绝</button>
                    <button class="st-phone-honey-invite-action is-accept" type="button" data-action="accept">接受</button>
                </div>
            </div>
        `;
        const host = document.querySelector('.phone-view-current .wechat-app')
            || document.querySelector('.phone-view-current')
            || document.getElementById('phone-panel')
            || document.body;
        host.appendChild(overlay);

        const close = () => overlay.remove();
        overlay.querySelectorAll('[data-action="dismiss"]').forEach(el => {
            el.addEventListener('click', close);
        });
        overlay.querySelectorAll('.st-phone-honey-invite-action[data-action]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const action = String(btn.dataset.action || '').trim();
                close();
                updateWechatHoneyInviteMessageStatus({
                    chatId,
                    messageId,
                    status: action === 'accept' ? '已接受' : '已拒绝'
                });
                await handleWechatHoneyInviteAction({ action, contactName: safeContactName, chatId, message });
            });
        });
    }

    const wechatFriendRequestPopupQueue = [];
    const seenWechatFriendRequestFingerprints = new Set();
    let wechatFriendRequestPopupActive = false;
    let activeWechatRequestItem = null;
    const acceptedWechatGroupInvitationIds = new Map();

    async function getWechatDataForFriendRequest() {
        if (!window.VirtualPhone) window.VirtualPhone = {};
        let wechatData = window.VirtualPhone.wechatApp?.wechatData
            || window.VirtualPhone.cachedWechatData
            || null;
        if (wechatData) return wechatData;
        const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
        wechatData = new module.WechatData(storage);
        window.VirtualPhone.cachedWechatData = wechatData;
        return wechatData;
    }

    function refreshWechatAfterFriendRequest() {
        const wechatApp = window.VirtualPhone?.wechatApp;
        if (!wechatApp) return;
        if (window.VirtualPhone.cachedWechatData && wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
            wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
        }
        if (!document.querySelector('.phone-view-current .call-fullscreen')) wechatApp.render?.();
    }

    function showNextWechatFriendRequestPopup() {
        // 手机面板被关闭/重绘后，旧 overlay 可能已被 DOM 一并移除；不要让 active 状态卡死队列。
        if (wechatFriendRequestPopupActive
            && !document.getElementById('st-phone-wechat-friend-request-modal')) {
            wechatFriendRequestPopupActive = false;
        }
        if (wechatFriendRequestPopupActive || wechatFriendRequestPopupQueue.length === 0) return;
        const item = wechatFriendRequestPopupQueue.shift();
        const request = item.request || {};
        const isGroupInvitation = item.kind === 'group-invitation';
        const isOutgoingResult = !isGroupInvitation && Boolean(request.verification);
        const isRejected = isOutgoingResult && request.verification === '拒绝';
        const title = isGroupInvitation ? '群聊邀请' : '好友申请';
        const description = isOutgoingResult
            ? (isRejected ? '对方已拒绝你的好友申请' : '对方已通过你的好友申请')
            : (request.reason || (isGroupInvitation ? '邀请你加入群聊' : '请求添加你为朋友'));
        if (isGroupInvitation && !isCurrentWechatGroupInvitation(item)) {
            setTimeout(showNextWechatFriendRequestPopup, 0);
            return;
        }
        activeWechatRequestItem = item;
        wechatFriendRequestPopupActive = true;
        document.getElementById('st-phone-wechat-friend-request-modal')?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'st-phone-wechat-friend-request-modal';
        overlay.className = 'st-phone-wechat-friend-request-modal';
        overlay.innerHTML = `
            <div class="st-phone-wechat-friend-request-panel" role="dialog" aria-modal="true" aria-labelledby="st-phone-wechat-friend-request-title">
                <div class="st-phone-wechat-friend-request-brand">
                    <span class="st-phone-wechat-friend-request-icon"><i class="fa-brands fa-weixin"></i></span>
                    <span>微信</span>
                </div>
                <div id="st-phone-wechat-friend-request-title" class="st-phone-wechat-friend-request-title">${isOutgoingResult ? '好友申请结果' : title}</div>
                <div class="st-phone-wechat-friend-request-profile">
                    <span class="st-phone-wechat-friend-request-avatar"><i class="fa-solid fa-user"></i></span>
                    <div class="st-phone-wechat-friend-request-identity">
                        <strong>${escapePhoneHtml(isGroupInvitation ? request.groupName : request.nickname)}</strong>
                        <span>${isGroupInvitation ? `邀请人：${escapePhoneHtml(request.inviter)}` : `${escapePhoneHtml(request.realName)} · ${escapePhoneHtml(request.gender)}`}</span>
                    </div>
                </div>
                ${isGroupInvitation ? `<div class="st-phone-wechat-group-invitation-members">群成员：${escapePhoneHtml((request.members || []).join('、'))}</div>` : ''}
                <div class="st-phone-wechat-friend-request-reason">${escapePhoneHtml(description)}</div>
                <div class="st-phone-wechat-friend-request-actions">
                    ${isOutgoingResult ? '' : '<button type="button" data-action="reject" class="st-phone-wechat-friend-request-button is-reject">拒绝</button>'}
                    <button type="button" data-action="accept" class="st-phone-wechat-friend-request-button is-accept">${isOutgoingResult ? '确定' : '接受'}</button>
                </div>
            </div>
        `;
        // 挂到 html 根节点：body/手机面板可能被主题或抽屉加 transform，
        // 会改变 fixed 的包含块并把弹窗顶到上方；根节点能保持真正的视口坐标系。
        (document.documentElement || document.body).appendChild(overlay);

        const finish = () => {
            overlay.remove();
            if (activeWechatRequestItem !== item) return;
            activeWechatRequestItem = null;
            wechatFriendRequestPopupActive = false;
            setTimeout(showNextWechatFriendRequestPopup, 80);
        };
        overlay.querySelector('[data-action="reject"]')?.addEventListener('click', finish);
        let accepting = false;
        overlay.querySelector('[data-action="accept"]')?.addEventListener('click', async () => {
            if (accepting) return;
            if (isRejected) {
                finish();
                return;
            }
            accepting = true;
            const buttons = overlay.querySelectorAll('.st-phone-wechat-friend-request-button');
            buttons.forEach(button => { button.disabled = true; });
            try {
                const wechatData = await getWechatDataForFriendRequest();
                if (isGroupInvitation) {
                    if (activeWechatRequestItem !== item || !isCurrentWechatGroupInvitation(item)) return;
                    const result = acceptWechatGroupInvitation(wechatData, request, item.source);
                    acceptedWechatGroupInvitationIds.set(item.fingerprint, result.chat.id);
                    const wechatApp = window.VirtualPhone?.wechatApp;
                    if (wechatApp && document.querySelector('.phone-view-current .wechat-app') && !wechatApp.currentChat) {
                        refreshWechatAfterFriendRequest();
                    }
                    showUnifiedPhoneNotification('微信', result.status === 'joined'
                        ? `已加入群聊：${result.chat.name}` : `你已在群聊：${result.chat.name}`, '💬');
                    return;
                }
                const result = acceptWechatFriendRequest(wechatData, request);
                if (window.VirtualPhone?.wechatApp && window.VirtualPhone.wechatApp.wechatData !== wechatData) {
                    window.VirtualPhone.wechatApp.wechatData = wechatData;
                }
                refreshWechatAfterFriendRequest();
                if (result.status === 'created') {
                    showUnifiedPhoneNotification('微信', `已添加好友：${request.nickname}`, '💬', {
                        name: '微信',
                        content: isOutgoingResult ? description : `你已通过 ${request.nickname} 的好友申请`,
                        timeText: '刚刚',
                        senderKey: `wechat:friend-request:${result.contact?.id || request.realName}`
                    });
                } else if (result.status === 'restored') {
                    showUnifiedPhoneNotification('微信', `${request.realName} 已恢复到线下好友列表`, '💬');
                } else {
                    showUnifiedPhoneNotification('微信', `${request.realName} 已经是你的好友`, '💬');
                }
            } catch (error) {
                console.error(isGroupInvitation ? '[微信群聊邀请] 接受失败:' : '[微信好友申请] 接受失败:', error);
                showUnifiedPhoneNotification('微信', `${isGroupInvitation ? '接受群聊邀请' : '接受好友申请'}失败：${error?.message || error}`, '⚠️');
            } finally {
                finish();
            }
        });
    }

    function processWechatFriendRequestTags(text, source = {}) {
        const requests = parseWechatFriendRequests(text);
        if (requests.length === 0) return 0;
        const conversationId = getCurrentTavernConversationIdentity();
        const floor = Number(source.tavernMessageIndex);
        const swipeId = Number(source.swipeId || 0);
        requests.forEach((request, index) => {
            const fingerprint = [conversationId, floor, swipeId, source.batchId || '', index, request.realName, request.nickname].join('::');
            if (seenWechatFriendRequestFingerprints.has(fingerprint)) return;
            seenWechatFriendRequestFingerprints.add(fingerprint);
            wechatFriendRequestPopupQueue.push({ request, fingerprint });
        });
        showNextWechatFriendRequestPopup();
        return requests.length;
    }

    function isCurrentWechatGroupInvitation(item) {
        return isWechatGroupInvitationCurrent(item, window.SillyTavern?.getContext?.(), getCurrentTavernConversationIdentity());
    }

    async function processWechatGroupInvitationTags(text, source = {}) {
        const conversationId = getCurrentTavernConversationIdentity();
        const scopedSource = { ...source, conversationId };
        const isSuperseded = item => item.kind === 'group-invitation'
            && item.source?.conversationId === conversationId
            && Number(item.source?.tavernMessageIndex) === Number(source.tavernMessageIndex)
            && item.source?.batchId !== source.batchId;
        for (let index = wechatFriendRequestPopupQueue.length - 1; index >= 0; index--) {
            if (isSuperseded(wechatFriendRequestPopupQueue[index])) wechatFriendRequestPopupQueue.splice(index, 1);
        }
        if (activeWechatRequestItem && isSuperseded(activeWechatRequestItem)) {
            document.getElementById('st-phone-wechat-friend-request-modal')?.remove();
            activeWechatRequestItem = null;
            wechatFriendRequestPopupActive = false;
        }
        const invitations = parseWechatGroupInvitations(text);
        if (!invitations.length) { showNextWechatFriendRequestPopup(); return; }
        const wechatData = await getWechatDataForFriendRequest();
        if (conversationId !== getCurrentTavernConversationIdentity()) return;
        invitations.forEach((request, index) => {
            const item = { kind: 'group-invitation', request, source: scopedSource };
            if (!isCurrentWechatGroupInvitation(item) || findWechatInvitedGroup(wechatData, request.groupName)
                || !findWechatInvitationFriend(wechatData, request.inviter)) return;
            const fingerprint = [conversationId, source.tavernMessageIndex, source.swipeId || 0,
                source.batchId || '', 'group-invitation', index, JSON.stringify(request)].join('::');
            const acceptedGroupId = acceptedWechatGroupInvitationIds.get(fingerprint);
            if (acceptedGroupId && !(wechatData.getChatList?.() || []).some(chat => chat.id === acceptedGroupId)) {
                // The group was removed by a timeline rollback; the same invitation can be offered again.
                seenWechatFriendRequestFingerprints.delete(fingerprint);
                acceptedWechatGroupInvitationIds.delete(fingerprint);
            }
            if (seenWechatFriendRequestFingerprints.has(fingerprint)) return;
            seenWechatFriendRequestFingerprints.add(fingerprint);
            wechatFriendRequestPopupQueue.push({ ...item, fingerprint });
        });
        showNextWechatFriendRequestPopup();
    }

    function compareSemver(a, b) {
        const parse = (value) => String(value || '')
            .replace(/^v/i, '')
            .split(/[.-]/)
            .map(part => Number.parseInt(part, 10))
            .map(num => (Number.isFinite(num) ? num : 0));
        const left = parse(a);
        const right = parse(b);
        const maxLen = Math.max(left.length, right.length, 3);
        for (let i = 0; i < maxLen; i++) {
            const diff = (left[i] || 0) - (right[i] || 0);
            if (diff !== 0) return diff > 0 ? 1 : -1;
        }
        return 0;
    }

    function getKnownUpdateNotes(version = ST_PHONE_VERSION) {
        if (String(version || '') === ST_PHONE_CURRENT_UPDATE.version) {
            return ST_PHONE_CURRENT_UPDATE;
        }
        return {
            version: String(version || '新版'),
            date: '',
            items: []
        };
    }

    function normalizeUpdateLogEntry(version, entry) {
        if (!entry || typeof entry !== 'object') return null;
        const legacyItems = Array.isArray(entry.items)
            ? entry.items.map(item => String(item || '')).filter(Boolean)
            : [];
        const updates = (Array.isArray(entry.updates) ? entry.updates : [])
            .map(group => ({
                date: String(group?.date || '').trim(),
                items: Array.isArray(group?.items)
                    ? group.items.map(item => String(item || '')).filter(Boolean)
                    : []
            }))
            .filter(group => group.items.length)
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        const latest = updates[0] || null;
        const items = latest?.items?.length ? latest.items : legacyItems;
        if (!items.length) return null;
        return {
            version: String(version || ST_PHONE_VERSION),
            date: String(latest?.date || entry.date || ''),
            items
        };
    }

    async function fetchLocalUpdateNotes(version = ST_PHONE_VERSION, cacheBust = Date.now()) {
        if (!window.fetch) return getKnownUpdateNotes(version);
        try {
            const resp = await fetch(`${ST_PHONE_LOCAL_UPDATE_LOG_URL}?_=${cacheBust}`, { cache: 'no-store' });
            if (!resp.ok) return getKnownUpdateNotes(version);
            const log = await resp.json();
            const notes = normalizeUpdateLogEntry(version, log?.versions?.[version]);
            if (notes) return notes;
        } catch (_e) {
            // 本地更新日志读取失败时使用内置兜底文案，避免影响插件启动。
        }
        return getKnownUpdateNotes(version);
    }

    function showPhoneUpdateModal(mode, updateInfo, options = {}) {
        const data = updateInfo || getKnownUpdateNotes();
        const version = String(data.version || ST_PHONE_VERSION);
        const fallbackItems = mode === 'local' ? getKnownUpdateNotes(version).items : [];
        const items = Array.isArray(data.items) && data.items.length ? data.items : fallbackItems;
        const title = options.title || (mode === 'remote' ? '发现新版本' : '已更新');
        const subtitle = mode === 'remote'
            ? `当前版本 ${ST_PHONE_VERSION}，最新版本 ${version}`
            : `版本 ${version}${data.date ? ` · ${data.date}` : ''}`;
        const primaryText = options.primaryText || (mode === 'remote' ? '知道了' : '不再显示');

        document.getElementById('st-phone-update-modal')?.remove();

        const overlay = document.createElement('div');
        const viewportController = new AbortController();
        const syncUpdateModalViewport = () => {
            const vv = window.visualViewport;
            const width = Math.max(320, Math.round(vv?.width || window.innerWidth || document.documentElement?.clientWidth || 360));
            const height = Math.max(320, Math.round(vv?.height || window.innerHeight || document.documentElement?.clientHeight || 640));
            const left = Math.round(vv?.offsetLeft || 0);
            const top = Math.round(vv?.offsetTop || 0);
            overlay.style.setProperty('--st-phone-update-vw', `${width}px`);
            overlay.style.setProperty('--st-phone-update-vh', `${height}px`);
            overlay.style.setProperty('--st-phone-update-left', `${left}px`);
            overlay.style.setProperty('--st-phone-update-top', `${top}px`);
        };

        overlay.id = 'st-phone-update-modal';
        overlay.className = 'st-phone-update-modal';
        overlay.innerHTML = `
            <div class="st-phone-update-dialog" role="dialog" aria-modal="true" aria-labelledby="st-phone-update-title">
                <div class="st-phone-update-mark">${mode === 'remote' ? '↗' : '✓'}</div>
                <div class="st-phone-update-content">
                    <div class="st-phone-update-kicker">${mode === 'remote' ? '需要手动更新' : '本次更新内容'}</div>
                    <div class="st-phone-update-title" id="st-phone-update-title">${title}</div>
                    <div class="st-phone-update-subtitle">${subtitle}</div>
                    ${items.length ? `<ul class="st-phone-update-list">
                        ${items.map(item => `<li>${String(item || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</li>`).join('')}
                    </ul>` : ''}
                    ${mode === 'remote' ? '<div class="st-phone-update-note">请在酒馆扩展管理中更新，或手动替换插件文件。</div>' : ''}
                    <div class="st-phone-update-actions">
                        <button type="button" class="st-phone-update-btn st-phone-update-btn-primary">${primaryText}</button>
                    </div>
                </div>
            </div>
        `;

        const close = async () => {
            const rememberKey = String(options.rememberKey || '');
            if (rememberKey && storage?.set) {
                await storage.set(rememberKey, String(options.rememberValue || version));
            }
            viewportController.abort();
            overlay.remove();
            if (typeof options.onClose === 'function') {
                options.onClose();
            }
        };

        overlay.querySelector('.st-phone-update-btn-primary')?.addEventListener('click', close);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay && mode === 'remote') close();
        });
        window.addEventListener('resize', syncUpdateModalViewport, { passive: true, signal: viewportController.signal });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', syncUpdateModalViewport, { passive: true, signal: viewportController.signal });
            window.visualViewport.addEventListener('scroll', syncUpdateModalViewport, { passive: true, signal: viewportController.signal });
        }
        syncUpdateModalViewport();
        document.body.appendChild(overlay);
    }

    async function showLocalUpdateAnnouncementIfNeeded(options = {}) {
        if (!storage?.get || !storage?.set) return;
        const notes = await fetchLocalUpdateNotes(ST_PHONE_VERSION);
        if (!notes?.items?.length) return false;
        const announcementId = `${ST_PHONE_VERSION}@${String(notes?.date || '').trim()}`;
        const seenAnnouncement = String(storage.get('phone-update-announcement-seen-release') || '');
        if (seenAnnouncement === announcementId) return false;
        showPhoneUpdateModal('local', notes, {
            rememberKey: 'phone-update-announcement-seen-release',
            rememberValue: announcementId,
            onClose: options.onClose
        });
        return true;
    }

    async function checkRemotePhoneUpdate() {
        if (!storage?.get || !storage?.set || !window.fetch) return;
        const lastCheckAt = Number.parseInt(storage.get('phone-update-last-check-at') || '0', 10) || 0;
        const now = Date.now();
        if (now - lastCheckAt < 60 * 60 * 1000) return;
        await storage.set('phone-update-last-check-at', String(now));

        let remoteManifest = null;
        for (const url of ST_PHONE_UPDATE_MANIFEST_URLS) {
            try {
                const resp = await fetch(`${url}?_=${now}`, { cache: 'no-store' });
                if (!resp.ok) continue;
                remoteManifest = await resp.json();
                break;
            } catch (_e) {
                // 网络不可用或仓库不可达时静默失败，不能影响插件启动。
            }
        }
        const latestVersion = String(remoteManifest?.version || '').trim();
        if (!latestVersion || compareSemver(latestVersion, ST_PHONE_VERSION) <= 0) return;

        const acknowledged = String(storage.get('phone-update-remote-ack-version') || '');
        if (acknowledged === latestVersion) return;

        const notes = await fetchRemoteUpdateNotes(latestVersion, now);
        showPhoneUpdateModal('remote', notes, {
            rememberKey: 'phone-update-remote-ack-version'
        });
    }

    async function fetchRemoteUpdateNotes(version, cacheBust = Date.now()) {
        for (const url of ST_PHONE_UPDATE_LOG_URLS) {
            try {
                const resp = await fetch(`${url}?_=${cacheBust}`, { cache: 'no-store' });
                if (!resp.ok) continue;
                const log = await resp.json();
                const notes = normalizeUpdateLogEntry(version, log?.versions?.[version]);
                if (notes) return notes;
            } catch (_e) {
                // 更新日志不可达时使用内置兜底文案。
            }
        }
        return getKnownUpdateNotes(version);
    }

    function schedulePhoneUpdateNotices() {
        setTimeout(() => {
            Promise.resolve(showLocalUpdateAnnouncementIfNeeded({ onClose: checkRemotePhoneUpdate })).then((showedLocal) => {
                if (!showedLocal) checkRemotePhoneUpdate();
            });
        }, 900);
    }

    async function getOrCreateMofoData() {
        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (window.VirtualPhone.cachedMofoData) {
            if (window.VirtualPhone.mofoApp && window.VirtualPhone.mofoApp.mofoData !== window.VirtualPhone.cachedMofoData) {
                window.VirtualPhone.mofoApp.mofoData = window.VirtualPhone.cachedMofoData;
            }
            return window.VirtualPhone.cachedMofoData;
        }

        if (window.VirtualPhone.mofoApp?.mofoData) {
            window.VirtualPhone.cachedMofoData = window.VirtualPhone.mofoApp.mofoData;
            return window.VirtualPhone.cachedMofoData;
        }

        const module = await import('./apps/mofo/mofo-data.js');
        window.VirtualPhone.cachedMofoData = new module.MofoData(storage);
        if (window.VirtualPhone.mofoApp && window.VirtualPhone.mofoApp.mofoData !== window.VirtualPhone.cachedMofoData) {
            window.VirtualPhone.mofoApp.mofoData = window.VirtualPhone.cachedMofoData;
        }
        return window.VirtualPhone.cachedMofoData;
    }

    function getMofoInlineScopeClass(item = {}) {
        const seed = String(item.id || item.tagName || item.name || 'mofo');
        let hash = 2166136261;
        for (let index = 0; index < seed.length; index += 1) {
            hash ^= seed.charCodeAt(index);
            hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        }
        const safeName = seed
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 24) || 'item';
        return `yzp-mofo-inline-scope-${safeName}-${(hash >>> 0).toString(36)}`;
    }

    function getMofoHostDocuments() {
        const documents = new Set();
        let probe = window;
        while (probe) {
            try {
                if (probe.document) documents.add(probe.document);
                if (!probe.parent || probe.parent === probe) break;
                probe = probe.parent;
            } catch (e) {
                break;
            }
        }
        return Array.from(documents);
    }

    function getMofoUserAvatarUrl() {
        // 优先读取当前 Persona 的实时绑定，不依赖头像列表是否已挂载。
        for (const doc of getMofoHostDocuments()) {
            const candidates = getTavernUserAvatarCandidates({ document: doc, context: getContext?.() });
            if (candidates.length) return candidates[0];
        }
        return '';
    }

    function getMofoRuntimeTemplateState(state = {}) {
        const safeState = (state && typeof state === 'object' && !Array.isArray(state)) ? state : {};
        const userName = String(getContext?.()?.name1 || '').trim() || '用户';
        const userAvatar = getMofoUserAvatarUrl();
        return {
            ...safeState,
            用户姓名: userName,
            用户头像: userAvatar,
            userName,
            userAvatar
        };
    }

    function createMofoInlineToken(renderedHtml = '') {
        _mofoInlineTokenSequence += 1;
        const token = `STPHONEMOFOINLINE${Date.now().toString(36).toUpperCase()}${_mofoInlineTokenSequence.toString(36).toUpperCase()}TOKEN`;
        _mofoInlineRenderCache.set(token, String(renderedHtml || ''));
        while (_mofoInlineRenderCache.size > 200) {
            const oldestKey = _mofoInlineRenderCache.keys().next().value;
            if (!oldestKey) break;
            _mofoInlineRenderCache.delete(oldestKey);
        }
        return token;
    }

    function getMofoFormattingMessageIndex(formattingContext = {}, rawText = '') {
        const directCandidates = [
            formattingContext.messageIndex,
            formattingContext.messageId,
            formattingContext.mesId,
            formattingContext.index,
            formattingContext.message?.messageIndex,
            formattingContext.message?.messageId,
            formattingContext.message?.mesId
        ];
        for (const candidate of directCandidates) {
            const parsed = Number(candidate);
            if (Number.isInteger(parsed) && parsed >= 0) return parsed;
        }

        const source = String(rawText || '').trim();
        if (!source) return null;
        const context = getContext?.();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        for (let index = chat.length - 1; index >= 0; index -= 1) {
            const message = chat[index];
            if (!message || message.is_user || message.is_system) continue;
            if (getMofoMessageText(message).trim() === source) return index;
        }
        return null;
    }

    function getMofoInlineSnapshotState(mofoData, block, rawText, formattingContext = {}) {
        if (String(block?.item?.processorMode || '').trim().toLowerCase() !== 'funds') return null;
        const messageIndex = getMofoFormattingMessageIndex(formattingContext, rawText);
        if (!Number.isInteger(messageIndex)) return null;
        const history = getMofoBubbleHistory(mofoData, block.item.id);
        const entry = history.find(candidate => candidate?.messageIndex === messageIndex);
        return entry?.state && typeof entry.state === 'object' ? entry.state : null;
    }

    function prepareMofoInlineMessage(rawText, formattingContext = {}) {
        const source = String(rawText || '');
        if (!source || formattingContext.isUser || formattingContext.isReasoning) return source;
        const mofoData = window.VirtualPhone?.cachedMofoData;
        if (!mofoData?.findTagBlocksFromText || !mofoData?.renderTagBlock) return source;

        const blocks = mofoData.findTagBlocksFromText(source);
        if (!Array.isArray(blocks) || blocks.length === 0) return source;

        let output = source;
        blocks.slice().reverse().forEach((block) => {
            if (block?.item?.inlineRenderEnabled !== true) {
                output = `${output.slice(0, block.index)}\n\n${output.slice(block.index + block.length)}`;
                return;
            }
            const snapshotState = getMofoInlineSnapshotState(mofoData, block, source, formattingContext);
            const rendered = mofoData.renderTagBlock(block, snapshotState ? { state: snapshotState } : {});
            if (!rendered?.html) return;
            const renderedHtml = typeof mofoData.renderTemplate === 'function'
                ? mofoData.renderTemplate(
                    rendered.item?.htmlTemplate || '',
                    getMofoRuntimeTemplateState(rendered.state)
                )
                : rendered.html;
            const scopeClass = getMofoInlineScopeClass(rendered.item);
            const scopedCss = scopeMofoCss(rendered.cssText || '', `.${scopeClass}`);
            const baseCss = `.${scopeClass}{display:block;width:100%;max-width:100%;margin:12px 0;isolation:isolate}`;
            const styleHtml = `<style>${baseCss}${scopedCss}</style>`;
            const itemId = escapeMofoHtml(String(rendered.item?.id || ''));
            const itemName = escapeMofoHtml(String(rendered.item?.name || ''));
            const bubbleEnabled = rendered.item?.bubbleRenderEnabled === true ? 'true' : 'false';
            const interactionCss = bubbleEnabled === 'true' ? 'cursor:pointer;' : '';
            const finalHtml = `${styleHtml}<div class="yzp-mofo-inline-render ${scopeClass}" data-mofo-id="${itemId}" data-mofo-name="${itemName}" data-mofo-bubble-enabled="${bubbleEnabled}" style="${interactionCss}">${renderedHtml}</div>`;
            const token = createMofoInlineToken(finalHtml);
            output = `${output.slice(0, block.index)}\n\n${token}\n\n${output.slice(block.index + block.length)}`;
        });
        return output;
    }

    function restoreMofoInlineMessage(renderedMessageHtml) {
        let html = String(renderedMessageHtml || '');
        if (!html || _mofoInlineRenderCache.size === 0) return html;
        Array.from(_mofoInlineRenderCache.entries()).forEach(([token, renderedHtml]) => {
            if (!html.includes(token)) return;
            const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            html = html.replace(new RegExp(`<p>\\s*${escapedToken}\\s*<\\/p>`, 'g'), renderedHtml);
            html = html.replace(new RegExp(escapedToken, 'g'), renderedHtml);
            _mofoInlineRenderCache.delete(token);
        });
        return html;
    }

    function pruneDisabledMofoInlineRenders() {
        const mofoData = window.VirtualPhone?.cachedMofoData;
        if (!mofoData?.getItemById) return 0;

        let removedCount = 0;
        getMofoHostDocuments().forEach((doc) => {
            doc.querySelectorAll?.('.yzp-mofo-inline-render[data-mofo-id]').forEach((card) => {
                const itemId = String(card.getAttribute('data-mofo-id') || '').trim();
                const item = itemId ? mofoData.getItemById(itemId) : null;
                if (item?.inlineRenderEnabled === true) return;

                const scopeClass = Array.from(card.classList || [])
                    .find(className => className.startsWith('yzp-mofo-inline-scope-'));
                const style = card.previousElementSibling;
                if (
                    style?.tagName === 'STYLE'
                    && (!scopeClass || String(style.textContent || '').includes(`.${scopeClass}`))
                ) {
                    style.remove();
                }
                card.remove();
                removedCount += 1;
            });
        });
        return removedCount;
    }

    function registerMofoInlinePreviewClick() {
        if (_mofoInlinePreviewBound) return;
        _mofoInlinePreviewBound = true;
        document.addEventListener('click', async (event) => {
            const target = event?.target;
            const inlineCard = target?.closest?.('.yzp-mofo-inline-render[data-mofo-id][data-mofo-bubble-enabled="true"]');
            if (!inlineCard) return;
            if (target.closest?.('a, button, input, textarea, select, [role="button"]')) return;
            const mofoId = String(inlineCard.getAttribute('data-mofo-id') || '').trim();
            if (!mofoId) return;

            event.preventDefault?.();
            await window.VirtualPhone?.showMofoUpdateBubble?.(mofoId);

            let hostWindow = window;
            try {
                while (hostWindow.parent && hostWindow.parent !== hostWindow && hostWindow.parent.document?.body) {
                    hostWindow = hostWindow.parent;
                }
            } catch (e) {}
            hostWindow.document?.querySelector?.('#mofo-global-bubble-root .mofo-update-bubble')?.click?.();
        });
    }

    function registerMofoMessageFormatter() {
        if (_mofoMessageFormatterBound) return true;
        const formatter = getContext()?.messageFormatter;
        if (!formatter?.addHook || !formatter?.stage) return false;

        formatter.addHook(prepareMofoInlineMessage, {
            stage: formatter.stage.BEFORE_REGEX,
            order: formatter.order?.EARLIEST ?? 0
        });
        formatter.addHook(restoreMofoInlineMessage, {
            stage: formatter.stage.AFTER_MARKDOWN,
            order: formatter.order?.LATEST ?? 100
        });
        _mofoMessageFormatterBound = true;
        registerMofoInlinePreviewClick();
        return true;
    }

    function registerPaymentMessageFormatter() {
        if (_paymentMessageFormatterBound) return true;
        const formatter = getContext()?.messageFormatter;
        if (!formatter?.addHook || !formatter?.stage) return false;

        formatter.addHook((messageText, formattingContext) => {
            if (formattingContext?.isReasoning) return messageText;
            return markCompleteOfflineWechatPaymentBoundaries(messageText);
        }, {
            stage: formatter.stage.BEFORE_REGEX,
            order: formatter.order?.EARLIEST ?? 0
        });
        _paymentMessageFormatterBound = true;
        return true;
    }

    function refreshMofoInlineMessages() {
        const context = getContext();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        const mofoData = window.VirtualPhone?.cachedMofoData;
        _mofoInlineRenderCache.clear();
        pruneDisabledMofoInlineRenders();
        if (!mofoData?.findTagBlocksFromText || typeof context?.messageFormatting !== 'function') return false;

        // Never replay the whole chat through updateMessageBlock: it destroys foreign
        // frontends and appendMediaToMessage schedules scroll adjustments afterwards.
        document.querySelectorAll('#chat > .mes').forEach((element) => {
            const rawMessageIndex = element.getAttribute('mesid');
            if (rawMessageIndex === null || rawMessageIndex.trim() === '') return;
            const messageIndex = Number(rawMessageIndex);
            const message = chat[messageIndex];
            const root = element.querySelector('.mes_text');
            if (!Number.isInteger(messageIndex) || messageIndex < 0 || !message || message.is_user || !root) return;
            // Keep focus and cursor state when an inline template contains editable controls.
            if (root.contains(document.activeElement)) return;
            const text = String(message.extra?.display_text ?? message.mes ?? '');
            try {
                if (!mofoData.findTagBlocksFromText(text)?.length) return;
                // A mixed floor belongs to its frontend renderer; never destroy its runtime.
                const foreignNodes = root.querySelectorAll('iframe, .TH-render, pre, script, form, input, textarea, select, button, audio, video, canvas, .st-phone-payment-receipt');
                if (Array.from(foreignNodes).some(node => !node.closest('.yzp-mofo-inline-render'))) return;
                const html = context.messageFormatting(text, message.name, message.is_system, message.is_user, messageIndex, {}, false);
                if (root.innerHTML !== html) root.innerHTML = html;
            } catch (e) {
                console.warn(`[Mofo] Failed to refresh inline message ${messageIndex}:`, e);
            }
        });
        pruneDisabledMofoInlineRenders();
        return true;
    }

    function insertTextToSendTextarea(text, cursorOffset = null) {
        const textarea = document.getElementById('send_textarea');
        if (!textarea) return false;

        const safeText = String(text || '');
        const startPos = textarea.selectionStart || textarea.value.length;
        const endPos = textarea.selectionEnd || textarea.value.length;
        const textBefore = textarea.value.substring(0, startPos);
        const textAfter = textarea.value.substring(endPos, textarea.value.length);

        textarea.value = textBefore + safeText + textAfter;
        const offset = Number.isInteger(cursorOffset) ? cursorOffset : safeText.length;
        const newCursorPos = startPos + Math.max(0, Math.min(offset, safeText.length));
        textarea.selectionStart = newCursorPos;
        textarea.selectionEnd = newCursorPos;
        textarea.focus();
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    }

    async function processMofoTags(rawText, { source = 'assistant', messageIndex = null, messageDateTime = null } = {}) {
        const safeText = String(rawText || '').trim();
        if (!safeText) return [];

        try {
            const mofoData = await getOrCreateMofoData();
            if (!mofoData || typeof mofoData.applyTagUpdatesFromText !== 'function') return [];
            const hasFundProcessor = Number.isInteger(messageIndex)
                && source === 'assistant'
                && typeof mofoData.rebuildProcessorSessionStateFromTextBlocks === 'function'
                && (mofoData.getItems?.() || []).some(item => item?.processorMode === 'funds');
            if (hasFundProcessor) {
                const context = getContext?.();
                const chat = Array.isArray(context?.chat) ? context.chat : [];
                const textBlocks = [];
                chat.forEach((message, index) => {
                    if (!message || message.is_user || message.is_system) return;
                    const text = getMofoMessageText(message);
                    if (!text) return;
                    textBlocks.push({
                        messageIndex: index,
                        text,
                        messageDateTime: getMofoMessageDateTime(message)
                    });
                });
                mofoData.rebuildProcessorSessionStateFromTextBlocks('funds', textBlocks, {
                    source: 'assistant_floor_rebuild'
                });
            }
            let resolvedDateTime = messageDateTime;
            if (resolvedDateTime === null && Number.isInteger(messageIndex)) {
                const context = getContext?.();
                const message = Array.isArray(context?.chat) ? context.chat[messageIndex] : null;
                resolvedDateTime = getMofoMessageDateTime(message || {});
            }
            return mofoData.applyTagUpdatesFromText(safeText, {
                source,
                messageIndex,
                messageDateTime: resolvedDateTime
            });
        } catch (e) {
            console.warn('⚠️ [魔坊] 标签解析失败:', e);
            return [];
        }
    }

    async function checkWalletCreditRepayments(currentTime = null) {
        try {
            if (!storage) return [];
            const tm = timeManager || window.VirtualPhone?.timeManager || await loadTimeManager();
            const latestTime = currentTime || tm?.getCurrentStoryTime?.();
            if (!latestTime?.date) return [];

            const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
            if (!window.VirtualPhone) window.VirtualPhone = {};
            const existingWechatData = window.VirtualPhone.wechatApp?.wechatData
                || window.VirtualPhone.cachedWechatData
                || null;
            if (!window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.cachedWechatData = existingWechatData || new module.WechatData(storage);
            }
            if (window.VirtualPhone.wechatApp
                && window.VirtualPhone.wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
            }

            const results = await window.VirtualPhone.cachedWechatData
                .checkCreditCardAutoRepayments?.(latestTime) || [];
            if (results.some(result => result.success) && document.querySelector('.wechat-wallet-ledger-page')) {
                window.VirtualPhone.wechatApp?.showWalletPage?.({ section: 'credit' });
            }
            return results;
        } catch (error) {
            console.warn('[Wechat][Wallet] 信用卡自动还款检测失败:', error);
            return [];
        }
    }

    function getMofoMessageText(message = {}) {
        const swipeIndex = Number.isInteger(message.swipe_id) ? message.swipe_id : 0;
        if (Array.isArray(message.swipes) && message.swipes.length > 0) {
            const swipeText = String(message.swipes[swipeIndex] || message.swipes[0] || '');
            if (swipeText) return swipeText;
        }
        return String(message.mes || message.content || '');
    }

    function getMofoMessageDateTime(message = {}) {
        const value = message.send_date
            ?? message.sendDate
            ?? message.createdAt
            ?? message.timestamp
            ?? message.gen_started
            ?? null;
        if (value === null || typeof value === 'undefined') return null;
        if (value instanceof Date) return value;
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        return String(value || '').trim() || null;
    }

    function getMofoBubbleHistory(mofoData, mofoId) {
        if (!mofoData || typeof mofoData.buildItemHistoryFromTextBlocks !== 'function') return [];
        const context = getContext?.();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        const textBlocks = [];
        chat.forEach((message, messageIndex) => {
            if (!message || message.is_user || message.is_system) return;
            const text = getMofoMessageText(message);
            if (!text) return;
            textBlocks.push({
                messageIndex,
                text,
                messageDateTime: getMofoMessageDateTime(message)
            });
        });
        return mofoData.buildItemHistoryFromTextBlocks(mofoId, textBlocks);
    }

    function getCurrentMofoBubbleSnapshot(expectedMessageIndex = null, expectedText = null) {
        const context = getContext?.();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        const latestIndex = chat.length - 1;
        if (latestIndex < 0) return { context, chat, latestIndex, message: null, text: '' };
        if (Number.isInteger(expectedMessageIndex) && expectedMessageIndex !== latestIndex) return null;

        const message = chat[latestIndex] || null;
        const text = getMofoMessageText(message || {});
        if (expectedText !== null && String(expectedText || '') !== text) return null;
        return { context, chat, latestIndex, message, text };
    }

    function isCurrentMofoBubbleSnapshot(snapshot) {
        if (!snapshot) return false;
        const current = getCurrentMofoBubbleSnapshot(snapshot.latestIndex, snapshot.text);
        return !!current && current.message === snapshot.message;
    }

    function invalidateMofoBubbleSync() {
        _mofoBubbleSyncRevision += 1;
        window.VirtualPhone?.hideMofoUpdateBubble?.();
    }

    async function syncMofoBubbleFromLatestMessage({ messageIndex = null, text = null, updates = null } = {}) {
        const revision = ++_mofoBubbleSyncRevision;
        const snapshot = getCurrentMofoBubbleSnapshot(messageIndex, text);
        if (!snapshot) return null;

        if (!snapshot.message || snapshot.message.is_user || snapshot.message.is_system || !isPhoneFeatureEnabled()) {
            if (revision === _mofoBubbleSyncRevision) {
                window.VirtualPhone?.hideMofoUpdateBubble?.();
            }
            return null;
        }

        const mofoData = await getOrCreateMofoData();
        if (!mofoData) {
            window.VirtualPhone?.hideMofoUpdateBubble?.();
            return null;
        }

        let matches = Array.isArray(updates)
            ? updates.filter(update => update?.id)
            : null;
        if (matches === null) {
            matches = (typeof mofoData?.findTagMatchesFromText === 'function')
                ? mofoData.findTagMatchesFromText(snapshot.text, { bubbleOnly: true })
                : [];
        }
        matches = matches.filter((update) => {
            const item = mofoData.getItemById?.(update?.id);
            return item?.bubbleRenderEnabled === true;
        });

        if (revision !== _mofoBubbleSyncRevision || !isCurrentMofoBubbleSnapshot(snapshot)) {
            return null;
        }

        const preferred = matches.find(update => update?.changed && update?.id)
            || matches.find(update => update?.id)
            || null;
        if (!preferred) {
            window.VirtualPhone?.hideMofoUpdateBubble?.();
            return null;
        }

        await window.VirtualPhone?.showMofoUpdateBubble?.(preferred.id, {
            isCurrent: () => revision === _mofoBubbleSyncRevision && isCurrentMofoBubbleSnapshot(snapshot)
        });
        return preferred;
    }

    async function rebuildMofoStateAndSyncBubble() {
        await rebuildMofoStateFromCurrentChat();
        return syncMofoBubbleFromLatestMessage();
    }

    async function syncMofoItemFromCurrentChat(itemOrId) {
        try {
            const mofoData = await getOrCreateMofoData();
            if (!mofoData || typeof mofoData.applyTagUpdatesFromText !== 'function') return null;

            const item = (itemOrId && typeof itemOrId === 'object')
                ? itemOrId
                : mofoData.getItemById?.(itemOrId);
            const tagName = String(item?.tagName || item?.name || '').trim();
            if (!tagName) return item || null;

            const ctx = getContext?.();
            const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
            if (chat.length === 0) return item || null;

            for (let index = chat.length - 1; index >= 0; index -= 1) {
                const message = chat[index] || {};
                const swipeIndex = Number.isInteger(message.swipe_id) ? message.swipe_id : null;
                const candidates = [];
                if (swipeIndex !== null && Array.isArray(message.swipes) && typeof message.swipes[swipeIndex] !== 'undefined') {
                    candidates.push(message.swipes[swipeIndex]);
                }
                candidates.push(message.mes, message.content);

                const text = candidates
                    .map(value => String(value || ''))
                    .find(value => value && mofoData.findTagBlocksFromText(value)
                        .some(block => block.item.id === item.id));
                if (!text) continue;

                mofoData.applyTagUpdatesFromText(text, { source: 'current_chat_preview', messageIndex: index });
                return mofoData.getItemById?.(item.id) || item;
            }
            return item || null;
        } catch (e) {
            console.warn('⚠️ [魔坊] 同步当前聊天标签失败:', e);
            return null;
        }
    }

    async function rebuildMofoStateFromCurrentChat() {
        try {
            const mofoData = await getOrCreateMofoData();
            if (!mofoData || typeof mofoData.rebuildSessionStateFromTextBlocks !== 'function') return [];

            const ctx = getContext?.();
            const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
            if (chat.length === 0) {
                mofoData.rebuildSessionStateFromTextBlocks([], { source: 'current_chat_rebuild', chatLength: 0 });
                return [];
            }

            const textBlocks = [];
            chat.forEach((message, messageIndex) => {
                if (!message || message.is_user) return;
                const swipeIndex = Number.isInteger(message.swipe_id) ? message.swipe_id : null;
                if (swipeIndex !== null && Array.isArray(message.swipes) && typeof message.swipes[swipeIndex] !== 'undefined') {
                    textBlocks.push({
                        messageIndex,
                        text: String(message.swipes[swipeIndex] || ''),
                        messageDateTime: getMofoMessageDateTime(message)
                    });
                    return;
                }
                textBlocks.push({
                    messageIndex,
                    text: String(message.mes || message.content || ''),
                    messageDateTime: getMofoMessageDateTime(message)
                });
            });
            return mofoData.rebuildSessionStateFromTextBlocks(textBlocks, { source: 'current_chat_rebuild', chatLength: chat.length });
        } catch (e) {
            console.warn('⚠️ [魔坊] 重建当前聊天状态失败:', e);
            return [];
        }
    }

    // ==========================================
    //  新增：魔坊动态更新气泡 & 全局速览弹窗
    // ==========================================
    if (!window.VirtualPhone) window.VirtualPhone = {};
    function ensureMofoGlobalStyles(hostDoc) {
        let style = hostDoc.getElementById('mofo-global-bubble-style');
        if (!style) {
            style = hostDoc.createElement('style');
            style.id = 'mofo-global-bubble-style';
            (hostDoc.head || hostDoc.documentElement).appendChild(style);
        }
        style.textContent = `
            #mofo-global-bubble-root {
                position: fixed;
                inset: 0;
                z-index: 2147483646;
                pointer-events: none;
                isolation: isolate;
                --mofo-bubble-accent: var(--SmartThemeShadowColor, var(--SmartThemeQuoteColor, #a1aebb));
                --mofo-bubble-text: var(--SmartThemeBodyColor, #3f3737);
                --mofo-bubble-highlight: var(--SmartThemeBlurTintColor, rgba(255,255,255,0.82));
            }
            .mofo-update-bubble {
                position: fixed;
                width: 44px;
                height: 44px;
                padding: 0;
                transform: translate(-50%, -50%) scale(0.9);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                background:
                    radial-gradient(150% 150% at 30% 30%, color-mix(in srgb, var(--mofo-bubble-highlight) 32%, transparent), rgba(255,255,255,0.02)),
                    color-mix(in srgb, var(--mofo-bubble-accent) 10%, transparent);
                box-shadow:
                    inset 6px 0 12px color-mix(in srgb, var(--mofo-bubble-accent) 30%, rgba(255,255,255,0.2)),
                    inset -6px 0 12px color-mix(in srgb, var(--mofo-bubble-accent) 18%, rgba(255,255,255,0.18)),
                    inset 0 -6px 12px color-mix(in srgb, var(--mofo-bubble-accent) 16%, rgba(255,255,255,0.14)),
                    inset 0 6px 12px color-mix(in srgb, var(--mofo-bubble-highlight) 82%, rgba(255,255,255,0.72)),
                    0 7px 14px rgba(0,0,0,0.08);
                box-sizing: border-box;
                z-index: 2147483646;
                cursor: grab;
                opacity: 0;
                pointer-events: auto;
                touch-action: none;
                user-select: none;
                transition: transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s ease, filter 0.2s ease;
            }
            .mofo-update-bubble::before {
                content: '';
                position: absolute;
                top: 22%;
                left: 30%;
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: color-mix(in srgb, var(--mofo-bubble-highlight) 92%, white);
                filter: blur(1px);
                box-shadow: 0 0 5px rgba(255,255,255,0.5);
                pointer-events: none;
            }
            .mofo-update-bubble::after {
                content: '';
                position: absolute;
                top: 38%;
                left: 20%;
                width: 3px;
                height: 3px;
                border-radius: 50%;
                background: color-mix(in srgb, var(--mofo-bubble-highlight) 80%, white);
                filter: blur(0.5px);
                pointer-events: none;
            }
            .mofo-update-bubble.show {
                transform: translate(-50%, -50%) scale(1);
                opacity: 1;
                animation: mofoBubbleFloat 3s ease-in-out infinite;
            }
            .mofo-update-bubble:hover {
                transform: translate(-50%, -50%) scale(1.025);
                filter: brightness(1.02);
            }
            .mofo-update-bubble:active { transform: translate(-50%, -50%) scale(0.98); }
            .mofo-update-bubble.is-dragging,
            .mofo-update-bubble.is-dragging:hover,
            .mofo-update-bubble.is-dragging:active {
                cursor: grabbing;
                animation: none;
                transform: translate(-50%, -50%) scale(1.025);
                transition: opacity 0.2s ease, filter 0.2s ease;
            }
            .mofo-bubble-rank-mini {
                position: relative;
                z-index: 1;
                width: 100%;
                min-width: 0;
                padding: 0 6px;
                background: transparent;
                border: 0;
                box-shadow: none;
                box-sizing: border-box;
            }
            .mofo-bubble-rank-row {
                display: flex;
                justify-content: center;
                align-items: center;
                min-width: 0;
            }
            .mofo-bubble-rank-name {
                font-size: 8px;
                line-height: 1.18;
                color: var(--mofo-bubble-text);
                white-space: normal;
                overflow: hidden;
                text-align: center;
                font-weight: 700;
                letter-spacing: 0;
                text-shadow: 0 1px 2px color-mix(in srgb, var(--mofo-bubble-highlight) 70%, transparent);
                max-width: 100%;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
                overflow-wrap: anywhere;
            }
            @media (max-width: 640px), (pointer: coarse) {
                .mofo-update-bubble {
                    width: 36px;
                    height: 36px;
                }
                .mofo-bubble-rank-mini {
                    padding: 0 5px;
                }
                .mofo-bubble-rank-name {
                    font-size: 7px;
                    line-height: 1.18;
                    letter-spacing: 0;
                }
                .mofo-update-bubble::before {
                    width: 6px;
                    height: 6px;
                }
                .mofo-update-bubble::after {
                    width: 3px;
                    height: 3px;
                }
            }
            #mofo-global-preview-overlay {
                position: fixed;
                inset: 0;
                background: rgba(0,0,0,0.4);
                z-index: 2147483647;
                opacity: 0;
                transition: opacity 0.2s ease;
                backdrop-filter: blur(3px);
                -webkit-backdrop-filter: blur(3px);
            }
            #mofo-global-preview-pop {
                position: fixed;
                left: 50%;
                top: 50%;
                transform: translate(-50%, -50%);
                max-width: min(92vw, 920px);
                max-height: 85vh;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                align-items: stretch;
                overscroll-behavior: contain;
                box-sizing: border-box;
                animation: mofoPopIn 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
            }
            #mofo-global-preview-pop .fund-mofo-shell .fund-mofo-record-count {
                display: flex;
                align-items: center;
                justify-content: flex-end;
                flex-wrap: wrap;
                gap: 4px 9px;
                white-space: nowrap;
            }
            #mofo-global-preview-pop .fund-mofo-shell .fund-mofo-record-count button[data-mofo-clear-history] {
                all: unset !important;
                box-sizing: border-box !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                min-height: 28px !important;
                padding: 0 8px !important;
                border: 1px solid var(--fund-line,#117f8b) !important;
                background: var(--fund-panel-2,#082027) !important;
                color: var(--fund-cyan,#63f5ff) !important;
                font: 600 10px/1.3 sans-serif !important;
                letter-spacing: .06em !important;
                white-space: nowrap !important;
                cursor: pointer !important;
                touch-action: manipulation !important;
            }
            #mofo-global-preview-pop .fund-mofo-shell .fund-mofo-record-count button[data-mofo-clear-history]:disabled {
                display: none !important;
            }
            #mofo-global-preview-pop .fund-mofo-shell .fund-mofo-record-count button[data-mofo-clear-history]:focus-visible {
                outline: 1px solid var(--fund-cyan) !important;
                outline-offset: 2px !important;
            }
            #mofo-global-preview-pop .fund-mofo-shell .fund-mofo-record-count button[data-mofo-clear-history]:active {
                background: var(--fund-cyan) !important;
                color: var(--fund-bg) !important;
            }
            #mofo-global-preview-pop .mofo-history-nav {
                flex: 0 0 auto;
                min-height: 44px;
                display: grid;
                grid-template-columns: minmax(76px, 1fr) auto minmax(76px, 1fr);
                align-items: center;
                gap: 8px;
                margin: 8px 0 0;
                padding: 5px;
                border: 1px solid rgba(255,255,255,0.48);
                border-radius: 8px;
                background: color-mix(in srgb, var(--SmartThemeBlurTintColor, #f7f8fa) 88%, transparent);
                box-shadow: 0 6px 18px rgba(0,0,0,0.12);
                backdrop-filter: blur(14px);
                -webkit-backdrop-filter: blur(14px);
                color: var(--SmartThemeBodyColor, #273244);
                box-sizing: border-box;
            }
            #mofo-global-preview-pop .mofo-history-nav[hidden] {
                display: none !important;
            }
            #mofo-global-preview-pop .mofo-history-button {
                min-width: 0;
                min-height: 34px;
                margin: 0;
                padding: 5px 9px;
                border: 1px solid color-mix(in srgb, var(--SmartThemeBodyColor, #273244) 20%, transparent);
                border-radius: 6px;
                background: color-mix(in srgb, var(--SmartThemeBlurTintColor, #fff) 82%, transparent);
                color: inherit;
                font: inherit;
                font-size: 12px;
                font-weight: 700;
                line-height: 1.2;
                letter-spacing: 0;
                cursor: pointer;
                white-space: nowrap;
                box-sizing: border-box;
            }
            #mofo-global-preview-pop .mofo-history-button:disabled {
                opacity: 0.35;
                cursor: default;
            }
            #mofo-global-preview-pop .mofo-history-count {
                min-width: 72px;
                font-size: 11px;
                line-height: 1.25;
                font-weight: 700;
                letter-spacing: 0;
                text-align: center;
                white-space: nowrap;
            }
            #mofo-global-preview-pop .mofo-history-content {
                min-width: 0;
                min-height: 0;
                max-width: 100%;
                overflow: auto;
                touch-action: pan-x pan-y;
                overscroll-behavior: contain;
                scrollbar-width: none;
                -ms-overflow-style: none;
                box-sizing: border-box;
            }
            #mofo-global-preview-pop .mofo-history-content::-webkit-scrollbar {
                width: 0;
                height: 0;
                display: none;
            }
            @media (max-width: 640px), (pointer: coarse) {
                #mofo-global-preview-pop .mofo-history-nav {
                    min-height: 48px;
                    grid-template-columns: minmax(68px, 1fr) auto minmax(68px, 1fr);
                    gap: 5px;
                    margin-top: 6px;
                    padding: 4px;
                }
                #mofo-global-preview-pop .mofo-history-button {
                    min-height: 40px;
                    padding: 4px 7px;
                    font-size: 12px;
                }
                #mofo-global-preview-pop .mofo-history-count {
                    min-width: 62px;
                    font-size: 10px;
                }
                #mofo-global-preview-pop .forum-mofo {
                    width: min(340px, calc(100vw - 28px)) !important;
                    max-width: calc(100vw - 28px) !important;
                }
                #mofo-global-preview-pop .forum-mofo-card {
                    border-radius: 9px !important;
                    padding: 14px 13px !important;
                    margin-bottom: 10px !important;
                }
                #mofo-global-preview-pop .forum-mofo-author-row { gap: 9px !important; }
                #mofo-global-preview-pop .forum-mofo-avatar {
                    width: 28px !important;
                    height: 28px !important;
                    flex-basis: 28px !important;
                    font-size: 10.5px !important;
                }
                #mofo-global-preview-pop .forum-mofo-author { font-size: 12px !important; }
                #mofo-global-preview-pop .forum-mofo-meta { font-size: 10px !important; }
                #mofo-global-preview-pop .forum-mofo-title {
                    margin: 12px 0 10px !important;
                    font-size: 15px !important;
                    line-height: 1.42 !important;
                }
                #mofo-global-preview-pop .forum-mofo-content,
                #mofo-global-preview-pop .forum-mofo-comment-text {
                    font-size: 11.5px !important;
                    line-height: 1.65 !important;
                }
                #mofo-global-preview-pop .forum-mofo-content p { margin-bottom: 10px !important; }
                #mofo-global-preview-pop .forum-mofo-actions {
                    gap: 14px !important;
                    margin-top: 14px !important;
                    padding-top: 10px !important;
                    font-size: 10px !important;
                }
                #mofo-global-preview-pop .forum-mofo-comments-title {
                    padding-bottom: 10px !important;
                    margin-bottom: 14px !important;
                    font-size: 12px !important;
                }
                #mofo-global-preview-pop .forum-mofo-comment {
                    gap: 9px !important;
                    margin-bottom: 18px !important;
                }
                #mofo-global-preview-pop .forum-mofo-comment-name { font-size: 11.5px !important; }
                #mofo-global-preview-pop .forum-mofo-comment-text { margin: 5px 0 !important; }
                #mofo-global-preview-pop .forum-mofo-comment-meta {
                    gap: 10px !important;
                    font-size: 9.5px !important;
                }
                #mofo-global-preview-pop .forum-mofo-nested {
                    margin-top: 8px !important;
                    padding: 8px 10px !important;
                    font-size: 10.5px !important;
                    line-height: 1.55 !important;
                }
                #mofo-global-preview-pop .forum-mofo-more { font-size: 9.5px !important; }
                #mofo-global-preview-pop .forum-mofo-empty { font-size: 10.5px !important; }
            }
            @keyframes mofoBubbleFloat {
                0%, 100% { transform: translate(-50%, -50%) scale(1); }
                50% { transform: translate(-50%, calc(-50% - 12px)) scale(1); }
            }
            @keyframes mofoPopIn { 0% { transform: translate(-50%, -50%) scale(0.94); opacity: 0; } 100% { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
        `;
    }

    function openMofoPreview(mofoData, previewItem) {
        const mofoId = previewItem.id;
        const previewChat = getContext()?.chat;
        const hostDoc = (() => {
            let hostWindow = window;
            try {
                let probe = window;
                while (probe.parent && probe.parent !== probe) {
                    const next = probe.parent;
                    if (!next.document?.body) break;
                    probe = next;
                }
                hostWindow = probe;
            } catch (e) {}
            try {
                return hostWindow.document || document;
            } catch (e) {
                return document;
            }
        })();
        const hostWin = hostDoc.defaultView || window;

        const escapeHtml = (text) => String(text ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        const sanitizePreviewHtml = (html) => String(html || '')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
            .replace(/\son[a-z]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '')
            .replace(/\s(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, ' $1="#"');

        ensureMofoGlobalStyles(hostDoc);
        const bubbleHistoryEnabled = previewItem.bubbleHistoryEnabled !== false;
        const history = bubbleHistoryEnabled ? getMofoBubbleHistory(mofoData, mofoId) : [];
        if (history.length === 0) {
            history.push({
                messageIndex: Number.isInteger(previewItem.lastMessageIndex) ? previewItem.lastMessageIndex : null,
                payload: String(previewItem.lastPayload || ''),
                state: previewItem.state || {}
            });
        }
        let activeHistoryIndex = history.length - 1;

        const htmlTemplate = String(
            previewItem.bubbleHtmlTemplate
            || previewItem.htmlTemplate
            || previewItem.templateHtml
            || previewItem['html模板']
            || ''
        ).trim();
        const renderPreviewState = (state = {}) => {
            let innerHtml = '';
            if (htmlTemplate && typeof mofoData.renderTemplate === 'function') {
                innerHtml = sanitizePreviewHtml(
                    mofoData.renderTemplate(htmlTemplate, getMofoRuntimeTemplateState(state))
                );
            }
            if (innerHtml.trim()) return innerHtml;

            const rows = Object.entries(state || {}).map(([k, v]) => `
                <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:6px; padding:8px; background:#f5f8ff; border-radius:8px;">
                    <span style="color:#3c5277; font-size:12px;">${escapeHtml(k)}</span>
                    <strong style="color:#1f2f46; font-size:12px;">${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''))}</strong>
                </div>
            `).join('');
            return `<div class="mofo-preview-card" style="padding:12px; background:#fff; border-radius:12px;">
                <div style="font-size:14px; font-weight:bold; margin-bottom:10px;">${escapeHtml(previewItem.name)}</div>
                ${rows || '<div class="mofo-runtime-empty" style="text-align:center; color:#999; padding:20px;">暂无数据</div>'}
            </div>`;
        };

        // 模板样式只作用于内容区，不影响统一的楼层翻页控件。
        const scopeClass = 'mofo-global-scope-' + Date.now();
        const cssText = scopeMofoCss(previewItem.cssText || '', `.${scopeClass}`);

        // --- 创建遮罩层与卡片 ---
        const oldOverlay = hostDoc.getElementById('mofo-global-preview-overlay');
        oldOverlay?.remove();
        const overlay = hostDoc.createElement('div');
        overlay.id = 'mofo-global-preview-overlay';

        const pop = hostDoc.createElement('div');
        pop.id = 'mofo-global-preview-pop';
        pop.className = 'mofo-global-preview-shell';

        const styleElement = hostDoc.createElement('style');
        styleElement.textContent = cssText;

        const historyNav = hostDoc.createElement('div');
        historyNav.className = 'mofo-history-nav';
        historyNav.innerHTML = `
            <button type="button" class="mofo-history-button mofo-history-prev" aria-label="查看上一楼">‹ 上一楼</button>
            <span class="mofo-history-count" aria-live="polite"></span>
            <button type="button" class="mofo-history-button mofo-history-next" aria-label="查看下一楼">下一楼 ›</button>
        `;

        const historyContent = hostDoc.createElement('div');
        historyContent.className = `mofo-history-content ${scopeClass}`;

        pop.appendChild(styleElement);
        pop.appendChild(historyContent);
        pop.appendChild(historyNav);
        overlay.appendChild(pop);
        (hostDoc.documentElement || hostDoc.body).appendChild(overlay);

        const previousButton = historyNav.querySelector('.mofo-history-prev');
        const nextButton = historyNav.querySelector('.mofo-history-next');
        const historyCount = historyNav.querySelector('.mofo-history-count');

        const positionPop = () => {
            if (!pop.isConnected) return;
            const vv = hostWin.visualViewport;
            const viewWidth = vv?.width || hostWin.innerWidth || window.innerWidth;
            const viewHeight = vv?.height || hostWin.innerHeight || window.innerHeight;
            const offsetLeft = vv?.offsetLeft || 0;
            const offsetTop = vv?.offsetTop || 0;
            pop.style.left = `${offsetLeft + (viewWidth / 2)}px`;
            pop.style.top = `${offsetTop + (viewHeight / 2)}px`;
            pop.style.maxWidth = `${Math.min(920, Math.max(240, viewWidth - 28))}px`;
            const availableHeight = Math.max(240, Math.min(viewHeight - 28, viewHeight * 0.85));
            pop.style.maxHeight = `${availableHeight}px`;
            const navHeight = historyNav.hidden ? 0 : (historyNav.offsetHeight + 8);
            historyContent.style.maxHeight = `${Math.max(180, availableHeight - navHeight)}px`;
        };

        const renderActiveHistory = () => {
            const entry = history[activeHistoryIndex] || history[history.length - 1];
            historyContent.innerHTML = renderPreviewState(entry?.state || {});
            // Older fund templates already have a record count but no action.
            const funds = previewItem.processorMode === 'funds';
            const count = historyContent.querySelector('.fund-mofo-record-count');
            if (funds && count && !historyContent.querySelector('[data-mofo-clear-history]')) {
                const button = hostDoc.createElement('button');
                button.type = 'button';
                button.dataset.mofoClearHistory = '收支记录';
                button.textContent = '清空流水';
                count.appendChild(button);
            }
            historyContent.querySelectorAll('button[data-mofo-clear-history]').forEach(button => {
                const field = button.dataset.mofoClearHistory;
                const rows = entry?.state?.[field];
                button.disabled = activeHistoryIndex !== history.length - 1 || !Array.isArray(rows) || !rows.length;
                if (button.disabled) button.style.opacity = '0.45';
                button.onclick = event => {
                    event.preventDefault();
                    const current = mofoData.getItemById(mofoId);
                    if (!Array.isArray(previewChat) || getContext()?.chat !== previewChat ||
                        JSON.stringify(current?.state) !== JSON.stringify(entry.state)) {
                        hostWin.alert('聊天或数据已变化，请重新打开页面。');
                        return;
                    }
                    const message = funds
                        ? `清空当前聊天的 ${rows.length} 条流水？累计收支将归零，保留角色档案和余额 ${current.state.当前资金显示} ${current.state.货币名称}，作为新起点。此操作无法撤销。`
                        : `清空当前聊天「${current.name}」的「${field}」共 ${rows.length} 条记录？其他字段保留。此操作无法撤销。`;
                    if (!hostWin.confirm(message)) return;
                    if (!mofoData.clearItemHistory(mofoId, field, previewChat.length - 1)) return;
                    history.splice(0, history.length, { state: mofoData.getItemById(mofoId).state });
                    activeHistoryIndex = 0;
                    renderActiveHistory();
                };
            });
            historyContent.scrollTop = 0;
            historyContent.scrollLeft = 0;
            previousButton.disabled = activeHistoryIndex <= 0;
            nextButton.disabled = activeHistoryIndex >= history.length - 1;
            historyNav.hidden = !bubbleHistoryEnabled || history.length <= 1;
            historyCount.textContent = Number.isInteger(entry?.messageIndex)
                ? `第${entry.messageIndex}楼`
                : `第${activeHistoryIndex + 1}楼`;
            positionPop();
        };

        const previewController = new AbortController();
        hostWin.addEventListener('resize', positionPop, { passive: true, signal: previewController.signal });
        if (hostWin.visualViewport) {
            hostWin.visualViewport.addEventListener('resize', positionPop, { passive: true, signal: previewController.signal });
            hostWin.visualViewport.addEventListener('scroll', positionPop, { passive: true, signal: previewController.signal });
        }
        previousButton.addEventListener('click', () => {
            if (activeHistoryIndex <= 0) return;
            activeHistoryIndex -= 1;
            renderActiveHistory();
        }, { signal: previewController.signal });
        nextButton.addEventListener('click', () => {
            if (activeHistoryIndex >= history.length - 1) return;
            activeHistoryIndex += 1;
            renderActiveHistory();
        }, { signal: previewController.signal });
        renderActiveHistory();

        // 淡入
        setTimeout(() => { overlay.style.opacity = '1'; }, 10);

        let overlayClosed = false;
        const closeOverlay = () => {
            if (overlayClosed) return;
            overlayClosed = true;
            previewController.abort();
            overlay.style.opacity = '0';
            setTimeout(() => overlay.remove(), 200);
        };

        // 点击空白处关闭
        const closeByOutside = (e) => {
            const target = e?.target;
            if (!target) return;
            if (pop.contains(target)) return;
            closeOverlay();
        };
        overlay.addEventListener('pointerdown', closeByOutside, true);
        overlay.addEventListener('mousedown', closeByOutside, true);
        overlay.addEventListener('touchstart', closeByOutside, { passive: true, capture: true });
        hostDoc.addEventListener('pointerdown', closeByOutside, { capture: true, signal: previewController.signal });
        hostDoc.addEventListener('mousedown', closeByOutside, { capture: true, signal: previewController.signal });
        hostDoc.addEventListener('touchstart', closeByOutside, { passive: true, capture: true, signal: previewController.signal });
    }

    window.VirtualPhone.showMofoUpdateBubble = async function (mofoId, options = {}) {
        const isCurrent = typeof options.isCurrent === 'function' ? options.isCurrent : () => true;
        try {
            const mofoData = await getOrCreateMofoData();
            const item = mofoData?.getItemById?.(mofoId);
            if (!item || !isCurrent()) return;
            if (item.bubbleRenderEnabled !== true) {
                window.VirtualPhone?.hideMofoUpdateBubble?.();
                return;
            }

            const hostDoc = (() => {
                let hostWindow = window;
                try {
                    let probe = window;
                    while (probe.parent && probe.parent !== probe) {
                        const next = probe.parent;
                        if (!next.document?.body) break;
                        probe = next;
                    }
                    hostWindow = probe;
                } catch (e) {}
                try {
                    return hostWindow.document || document;
                } catch (e) {
                    return document;
                }
            })();
            const hostWin = hostDoc.defaultView || window;

            const escapeHtml = (text) => String(text ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
            ensureMofoGlobalStyles(hostDoc);

            let bubbleRoot = hostDoc.getElementById('mofo-global-bubble-root');
            if (!bubbleRoot) {
                bubbleRoot = hostDoc.createElement('div');
                bubbleRoot.id = 'mofo-global-bubble-root';
                (hostDoc.documentElement || hostDoc.body).appendChild(bubbleRoot);
            }

            const oldBubble = bubbleRoot.querySelector('.mofo-update-bubble');
            if (oldBubble) oldBubble.remove();
            window.VirtualPhone._mofoBubblePositionController?.abort?.();
            window.VirtualPhone._mofoBubbleDismissController?.abort?.();

            const bubblePositionController = new AbortController();
            window.VirtualPhone._mofoBubblePositionController = bubblePositionController;
            const bubbleDismissController = new AbortController();
            window.VirtualPhone._mofoBubbleDismissController = bubbleDismissController;

            // 2. 创建气泡 DOM
            const bubble = hostDoc.createElement('div');
            bubble.className = 'mofo-update-bubble';
            bubble.innerHTML = `
                <div class="mofo-bubble-rank-mini">
                    <div class="mofo-bubble-rank-row">
                        <span class="mofo-bubble-rank-name">${escapeHtml(item.name)}</span>
                    </div>
                </div>
            `;
            bubbleRoot.appendChild(bubble);

            // Keep the manual position on this bubble instance only.
            let manualPosition = null;
            let dragPointerId = null;
            let dragStartPoint = null;
            let dragStartPosition = null;
            let didDragBubble = false;
            let suppressNextBubbleClick = false;
            let suppressBubbleClickTimer = null;
            const BUBBLE_DRAG_THRESHOLD = 6;

            const syncBubbleThemeColors = () => {
                const readPickerColor = (selector) => {
                    const picker = hostDoc.querySelector(selector);
                    const raw = String(picker?.getAttribute?.('color') || picker?.value || '').trim();
                    return raw || '';
                };
                const shadowColor = readPickerColor('#shadow-color-picker');
                const mainTextColor = readPickerColor('#main-text-color-picker');
                if (shadowColor) bubbleRoot.style.setProperty('--mofo-bubble-accent', shadowColor);
                if (mainTextColor) bubbleRoot.style.setProperty('--mofo-bubble-text', mainTextColor);
            };
            syncBubbleThemeColors();
            const ThemeMutationObserver = hostWin.MutationObserver || globalThis.MutationObserver;
            const themeObserver = ThemeMutationObserver ? new ThemeMutationObserver(syncBubbleThemeColors) : null;
            ['#shadow-color-picker', '#main-text-color-picker'].forEach((selector) => {
                const picker = hostDoc.querySelector(selector);
                if (!picker) return;
                picker.addEventListener?.('change', syncBubbleThemeColors, { signal: bubblePositionController.signal });
                picker.addEventListener?.('input', syncBubbleThemeColors, { signal: bubblePositionController.signal });
                themeObserver?.observe(picker, { attributes: true, attributeFilter: ['color', 'value', 'style'] });
            });
            themeObserver?.observe(hostDoc.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
            bubblePositionController.signal.addEventListener('abort', () => themeObserver?.disconnect(), { once: true });

            const collectBubbleAnchorElements = () => {
                const sendTextarea = hostDoc.querySelector('#send_textarea');
                return [
                    hostDoc.querySelector('#send_form'),
                    sendTextarea?.closest?.('.chat-input-container, .send_form, form'),
                    sendTextarea,
                    hostDoc.querySelector('#form_sheld')
                ].filter((element, index, elements) => element && elements.indexOf(element) === index);
            };

            const getBubbleViewportBounds = () => {
                const vv = hostWin.visualViewport;
                const viewWidth = vv?.width || hostWin.innerWidth || window.innerWidth;
                const viewHeight = vv?.height || hostWin.innerHeight || window.innerHeight;
                const offsetLeft = vv?.offsetLeft || 0;
                const offsetTop = vv?.offsetTop || 0;
                const bubbleHalfWidth = Math.max(18, (bubble.offsetWidth || 44) / 2);
                const bubbleHalfHeight = Math.max(18, (bubble.offsetHeight || 44) / 2);
                const minX = offsetLeft + bubbleHalfWidth + 8;
                const minY = offsetTop + bubbleHalfHeight + 8;
                return {
                    viewWidth,
                    viewHeight,
                    offsetLeft,
                    offsetTop,
                    bubbleHalfWidth,
                    bubbleHalfHeight,
                    minX,
                    maxX: Math.max(minX, offsetLeft + viewWidth - bubbleHalfWidth - 8),
                    minY,
                    maxY: Math.max(minY, offsetTop + viewHeight - bubbleHalfHeight - 8)
                };
            };

            const clampBubblePosition = (x, y) => {
                const bounds = getBubbleViewportBounds();
                return {
                    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
                    y: Math.max(bounds.minY, Math.min(bounds.maxY, y)),
                    bounds
                };
            };

            const applyBubblePosition = (position) => {
                bubble.style.left = `${position.x}px`;
                bubble.style.top = `${position.y}px`;
            };

            const positionBubble = () => {
                if (!bubble.isConnected) {
                    bubblePositionController.abort();
                    return;
                }
                if (manualPosition) {
                    manualPosition = clampBubblePosition(manualPosition.x, manualPosition.y);
                    applyBubblePosition(manualPosition);
                    return;
                }
                const bounds = getBubbleViewportBounds();
                const pickAnchorRect = () => {
                    for (const el of collectBubbleAnchorElements()) {
                        const rect = el.getBoundingClientRect?.();
                        if (!rect || rect.width <= 0 || rect.height <= 0) continue;
                        const style = hostWin.getComputedStyle?.(el);
                        if (style?.display === 'none' || style?.visibility === 'hidden') continue;
                        return rect;
                    }
                    return null;
                };
                const anchorRect = pickAnchorRect();
                const hasAnchor = !!anchorRect;

                let targetX = bounds.offsetLeft + (bounds.viewWidth / 2);
                let targetY = bounds.offsetTop + bounds.viewHeight - bounds.bubbleHalfHeight - 126;

                if (hasAnchor) {
                    targetX = anchorRect.left + (anchorRect.width / 2);
                    targetY = anchorRect.top - bounds.bubbleHalfHeight - 10;
                }

                applyBubblePosition(clampBubblePosition(targetX, targetY));
            };

            let bubblePositionFrame = null;
            const bubblePositionTimers = new Set();
            const clearScheduledBubblePositions = () => {
                if (bubblePositionFrame !== null && typeof hostWin.cancelAnimationFrame === 'function') {
                    hostWin.cancelAnimationFrame(bubblePositionFrame);
                }
                bubblePositionFrame = null;
                bubblePositionTimers.forEach(timer => hostWin.clearTimeout(timer));
                bubblePositionTimers.clear();
            };
            const scheduleBubblePosition = () => {
                if (bubblePositionController.signal.aborted) return;
                clearScheduledBubblePositions();
                if (typeof hostWin.requestAnimationFrame === 'function') {
                    bubblePositionFrame = hostWin.requestAnimationFrame(() => {
                        bubblePositionFrame = null;
                        positionBubble();
                    });
                } else {
                    positionBubble();
                }
                [60, 160, 320, 600].forEach((delay) => {
                    const timer = hostWin.setTimeout(() => {
                        bubblePositionTimers.delete(timer);
                        positionBubble();
                    }, delay);
                    bubblePositionTimers.add(timer);
                });
            };

            hostWin.addEventListener('resize', scheduleBubblePosition, { passive: true, signal: bubblePositionController.signal });
            if (hostWin.visualViewport) {
                hostWin.visualViewport.addEventListener('resize', scheduleBubblePosition, { passive: true, signal: bubblePositionController.signal });
                hostWin.visualViewport.addEventListener('scroll', scheduleBubblePosition, { passive: true, signal: bubblePositionController.signal });
            }
            hostDoc.addEventListener('focusin', scheduleBubblePosition, { capture: true, signal: bubblePositionController.signal });
            hostDoc.addEventListener('focusout', scheduleBubblePosition, { capture: true, signal: bubblePositionController.signal });

            const BubbleResizeObserver = hostWin.ResizeObserver || globalThis.ResizeObserver;
            const anchorResizeObserver = BubbleResizeObserver
                ? new BubbleResizeObserver(scheduleBubblePosition)
                : null;
            collectBubbleAnchorElements().forEach(element => anchorResizeObserver?.observe(element));
            bubblePositionController.signal.addEventListener('abort', () => {
                clearScheduledBubblePositions();
                anchorResizeObserver?.disconnect();
                if (suppressBubbleClickTimer !== null) {
                    hostWin.clearTimeout(suppressBubbleClickTimer);
                    suppressBubbleClickTimer = null;
                }
            }, { once: true });
            scheduleBubblePosition();

            const getStyledBubbleCenter = () => {
                const styledLeft = Number.parseFloat(bubble.style.left);
                const styledTop = Number.parseFloat(bubble.style.top);
                if (Number.isFinite(styledLeft) && Number.isFinite(styledTop)) {
                    return { x: styledLeft, y: styledTop };
                }
                const rect = bubble.getBoundingClientRect();
                return {
                    x: rect.left + (rect.width / 2),
                    y: rect.top + (rect.height / 2)
                };
            };

            const finishBubbleDrag = (event) => {
                if (dragPointerId === null || event.pointerId !== dragPointerId) return;
                try {
                    if (bubble.hasPointerCapture?.(dragPointerId)) {
                        bubble.releasePointerCapture?.(dragPointerId);
                    }
                } catch (e) {}
                dragPointerId = null;
                dragStartPoint = null;
                dragStartPosition = null;
                bubble.classList.remove('is-dragging');
                if (didDragBubble) {
                    suppressNextBubbleClick = true;
                    if (suppressBubbleClickTimer !== null) hostWin.clearTimeout(suppressBubbleClickTimer);
                    suppressBubbleClickTimer = hostWin.setTimeout(() => {
                        suppressNextBubbleClick = false;
                        suppressBubbleClickTimer = null;
                    }, 800);
                    event.preventDefault?.();
                }
                didDragBubble = false;
            };

            bubble.addEventListener('pointerdown', (event) => {
                if (event.isPrimary === false) return;
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                positionBubble();
                dragPointerId = event.pointerId;
                dragStartPoint = { x: event.clientX, y: event.clientY };
                dragStartPosition = getStyledBubbleCenter();
                didDragBubble = false;
                try {
                    bubble.setPointerCapture?.(event.pointerId);
                } catch (e) {}
                event.preventDefault?.();
            }, { signal: bubblePositionController.signal });

            bubble.addEventListener('pointermove', (event) => {
                if (dragPointerId === null || event.pointerId !== dragPointerId || !dragStartPoint || !dragStartPosition) return;
                const deltaX = event.clientX - dragStartPoint.x;
                const deltaY = event.clientY - dragStartPoint.y;
                if (!didDragBubble && Math.hypot(deltaX, deltaY) < BUBBLE_DRAG_THRESHOLD) return;
                if (!didDragBubble) {
                    didDragBubble = true;
                    bubble.classList.add('is-dragging');
                }
                manualPosition = clampBubblePosition(
                    dragStartPosition.x + deltaX,
                    dragStartPosition.y + deltaY
                );
                applyBubblePosition(manualPosition);
                event.preventDefault?.();
            }, { signal: bubblePositionController.signal });

            bubble.addEventListener('pointerup', finishBubbleDrag, { signal: bubblePositionController.signal });
            bubble.addEventListener('pointercancel', finishBubbleDrag, { signal: bubblePositionController.signal });

            // 动画滑入
            setTimeout(() => bubble.classList.add('show'), 40);

            const hideBubble = () => {
                bubble.classList.remove('show');
                setTimeout(() => {
                    bubble.remove();
                    bubblePositionController.abort();
                    bubbleDismissController.abort();
                    if (window.VirtualPhone._mofoBubblePositionController === bubblePositionController) {
                        window.VirtualPhone._mofoBubblePositionController = null;
                    }
                    if (window.VirtualPhone._mofoBubbleDismissController === bubbleDismissController) {
                        window.VirtualPhone._mofoBubbleDismissController = null;
                    }
                }, 220);
            };
            window.VirtualPhone.hideMofoUpdateBubble = hideBubble;

            // 3. 点击气泡 -> 打开全屏速览
            bubble.onclick = () => {
                if (suppressNextBubbleClick) {
                    suppressNextBubbleClick = false;
                    if (suppressBubbleClickTimer !== null) {
                        hostWin.clearTimeout(suppressBubbleClickTimer);
                        suppressBubbleClickTimer = null;
                    }
                    return;
                }
                const previewItem = mofoData?.getItemById?.(mofoId) || item;
                openMofoPreview(mofoData, previewItem);
            };
        } catch (e) {
            console.error('魔坊气泡生成失败:', e);
        }
    };

    async function buildMofoOfflinePromptContent() {
        try {
            const mofoData = await getOrCreateMofoData();
            if (!mofoData) return '';
            await rebuildMofoStateFromCurrentChat();

            const items = (typeof mofoData.getOfflinePromptItems === 'function')
                ? mofoData.getOfflinePromptItems()
                : ((typeof mofoData.getItems === 'function' ? mofoData.getItems() : []) || [])
                    .filter(item => item && item.offlinePromptEnabled !== false && String(item.promptTemplate || '').trim());

            if (!Array.isArray(items) || items.length === 0) return '';

            const stringifyState = (value) => {
                if (value === null) return 'null';
                if (typeof value === 'undefined') return '';
                if (typeof value === 'object') {
                    try { return JSON.stringify(value); } catch (e) { return '[object]'; }
                }
                return String(value);
            };
            const buildStateLines = (stateObj) => {
                const entries = Object.entries(stateObj || {});
                if (entries.length === 0) return '暂无状态';
                return entries.map(([k, v]) => `${k}: ${stringifyState(v)}`).join('\n');
            };
            const formatUpdatedAt = (ts) => {
                const n = Number(ts || 0);
                if (!Number.isFinite(n) || n <= 0) return '未知';
                const d = new Date(n);
                if (Number.isNaN(d.getTime())) return '未知';
                return d.toLocaleString('zh-CN', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            };

            const blocks = items.map(item => {
                const name = String(item?.name || '魔坊').trim() || '魔坊';
                const tagName = String(item?.tagName || name).trim() || name;
                const stateObj = (item?.state && typeof item.state === 'object' && !Array.isArray(item.state))
                    ? item.state
                    : {};
                const stateJson = (() => {
                    try { return JSON.stringify(stateObj, null, 2); } catch (e) { return '{}'; }
                })();
                const stateLines = buildStateLines(stateObj);
                const lastPayload = String(item?.lastPayload || '').trim() || '无';
                const updatedAt = formatUpdatedAt(item?.updatedAt);

                let tpl = String(item?.promptTemplate || '').trim();
                tpl = tpl
                    .replace(/\{\{mofoName\}\}/gi, name)
                    .replace(/\{\{mofoTag\}\}/gi, tagName)
                    .replace(/\{\{mofoState\}\}/gi, stateLines)
                    .replace(/\{\{mofoStateJson\}\}/gi, stateJson)
                    .replace(/\{\{mofoLastPayload\}\}/gi, lastPayload)
                    .replace(/\{\{mofoUpdatedAt\}\}/gi, updatedAt);

                return [
                    `【魔坊条目】${name}`,
                    `标签: <${tagName}>`,
                    `更新时间: ${updatedAt}`,
                    `当前状态:`,
                    stateLines,
                    `提示词模板:`,
                    tpl
                ].join('\n');
            });

            return `【魔坊线下提示词】\n${blocks.join('\n\n')}\n`;
        } catch (e) {
            console.warn('⚠️ [魔坊] 构建线下提示词失败:', e);
            return '';
        }
    }

    // 🔥 新增：在底部栏创建内嵌回复按钮（全局守护进程）
    function createInlineReplyButton() {
        const btnId = 'st-phone-inline-reply-btn';
        const legacyWrapperId = 'st-phone-inline-reply-wrapper';
        const qrScriptContainerId = 'script_container_st_phone_inline_reply';
        const qrWhitelistId = 'JSR::st_phone_inline_reply';
        const qrWhitelistItemId = 'st-phone-inline-reply-whitelist-item';
        const qrWhitelistInitKey = 'phone_inline_reply_qr_whitelist_initialized';
        const qrMenuItemId = 'st-phone-inline-reply-action-item';
        const qrExtensionGroupName = '手机插件';
        const qrExtensionButtonName = 'fa-solid fa-mobile-screen-button';
        let qrAssistantKnown = false;

        const isQrAssistantAvailable = () => !!(window.quickReplyMenu || Array.isArray(window.qrAssistantExtensionApi) || document.body?.classList?.contains('qra-enabled'));

        const registerQrAssistantButton = () => {
            if (!isQrAssistantAvailable()) return false;
            if (!Array.isArray(window.qrAssistantExtensionApi)) {
                window.qrAssistantExtensionApi = [];
            }
            let changed = false;
            const existing = window.qrAssistantExtensionApi.find(item => item?.dom_id === qrScriptContainerId);
            if (existing) {
                if (existing.group_name !== qrExtensionGroupName) {
                    existing.group_name = qrExtensionGroupName;
                    changed = true;
                }
                if (existing.button_name !== qrExtensionButtonName) {
                    existing.button_name = qrExtensionButtonName;
                    changed = true;
                }
            } else {
                window.qrAssistantExtensionApi.push({
                    dom_id: qrScriptContainerId,
                    group_name: qrExtensionGroupName,
                    button_name: qrExtensionButtonName
                });
                changed = true;
            }
            if (!qrAssistantKnown) {
                qrAssistantKnown = true;
                changed = true;
            }
            if (changed) applyQrWhitelist();
            return true;
        };

        const ensureQrManagedHideStyle = () => {
            let style = document.getElementById('st-phone-inline-reply-qr-managed-style');
            if (!style) {
                style = document.createElement('style');
                style.id = 'st-phone-inline-reply-qr-managed-style';
                document.head.appendChild(style);
            }
            style.textContent = `
                #script_container_st_phone_inline_reply.st-phone-inline-reply-qr-managed,
                #st-phone-inline-reply-wrapper.st-phone-inline-reply-qr-managed,
                .st-phone-inline-reply-wrapper.st-phone-inline-reply-qr-managed,
                #st-phone-inline-reply-btn.st-phone-inline-reply-qr-managed {
                    display: none !important;
                }
            `;
        };

        const isInlineReplyWhitelistedByQr = (qrSettings) => {
            return Array.isArray(qrSettings?.whitelist) && qrSettings.whitelist.includes(qrScriptContainerId);
        };

        // 注入基础 CSS
        if (!document.getElementById('st-phone-inline-reply-style')) {
            const style = document.createElement('style');
            style.id = 'st-phone-inline-reply-style';
            style.textContent = `
                .remote-ctrl-btn { transition: all 0.2s; flex-shrink: 0; display: flex !important; align-items: center !important; justify-content: center !important; }
                .remote-ctrl-btn .qr--button-label { display: flex !important; align-items: center !important; justify-content: center !important; width: 100%; height: 100%; }
                .remote-ctrl-btn.active { opacity: 1 !important; color: var(--qc-accent); }
                .st-phone-inline-reply-wrapper { display: flex; align-items: center; }
                .st-phone-inline-reply-wrapper.st-phone-inline-reply-qr-managed { display: none !important; }
    #phone-inline-reply-menu-pop {
    position: fixed; z-index: 2147483645;
    background: linear-gradient(180deg,
        rgba(243,248,255,0.72) 0%,
        rgba(233,240,252,0.66) 62%,
        rgba(214,226,246,0.82) 100%);
    backdrop-filter: blur(20px) saturate(135%);
    -webkit-backdrop-filter: blur(20px) saturate(135%);
    border: 1px solid rgba(255,255,255,0.52);
    border-radius: 12px;
    box-shadow: 0 14px 38px rgba(20,35,70,0.32), inset 0 1px 0 rgba(255,255,255,0.65);
    padding: 8px; 
    overflow: hidden; display: flex; flex-direction: column; gap: 6px;
    
    left: 50%;
    width: clamp(240px, 82vw, 420px); 
    height: clamp(280px, 68vh, 460px);
    max-height: calc(100dvh - 20px);
    box-sizing: border-box;

    /* 🔥 新增：移动端手势豁免，允许上下滑动，屏蔽左右滑动误触侧边栏，防止滚动穿透 */
    touch-action: pan-y !important;
    overscroll-behavior-y: contain !important;
}

#phone-inline-reply-menu-pop::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.04) 100%);
    pointer-events: none;
}

#phone-inline-reply-menu-pop::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 56px;
    border-radius: 0 0 12px 12px;
    background: linear-gradient(180deg, rgba(213,225,245,0) 0%, rgba(194,211,238,0.52) 100%);
    pointer-events: none;
}

/* 🔥 新增：用于显示真实头像的 CSS 类 */
.inline-reply-avatar {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.22);
    object-fit: cover;
    flex-shrink: 0;
}

/* 🔥 修复：让图标和 emoji 居中对齐 */
.inline-reply-menu-item > span:first-child {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid rgba(255,255,255,0.22);
    background: rgba(255,255,255,0.08);
    font-size: 16px;
}
                #phone-inline-reply-menu-pop::-webkit-scrollbar { width: 0; height: 0; }
                .inline-reply-menu-item {
                    display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 8px;
                    border: 1px solid rgba(151,171,207,0.46);
                    background: rgba(255,255,255,0.26);
                    box-shadow: inset 0 1px 0 rgba(255,255,255,0.5);
                    cursor: pointer; color: var(--phone-global-text, #1f2f46) !important; font-size: 14px;
                    transition: background 0.2s, border-color 0.2s, transform 0.12s;
                    user-select: none;
                    position: relative;
                    z-index: 1;
                }
                .inline-reply-menu-item:hover {
                    background: rgba(255,255,255,0.44);
                    border-color: rgba(126,150,194,0.7);
                }
                .inline-reply-menu-item:active { transform: translateY(1px); }
                .inline-reply-name {
                    flex: 1;
                    min-width: 0;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    color: var(--phone-global-text, #1f2f46) !important;
                }
                .inline-reply-tabbar {
                    display: flex;
                    gap: 6px;
                    margin-bottom: 8px;
                    flex-shrink: 0;
                    position: sticky;
                    top: 0;
                    z-index: 4;
                    background: linear-gradient(180deg, rgba(235,242,252,0.95), rgba(235,242,252,0.78));
                    padding-bottom: 6px;
                }
                .inline-reply-tab-btn {
                    flex: 1;
                    border: 1px solid rgba(129, 151, 192, 0.5);
                    border-radius: 8px;
                    background: rgba(255,255,255,0.35);
                    font-size: 12px;
                    color: #2e456f;
                    font-weight: 700;
                    padding: 7px 8px;
                    cursor: pointer;
                }
                .inline-reply-tab-btn.is-active {
                    background: linear-gradient(135deg, rgba(87,132,223,0.28), rgba(79,121,208,0.42));
                    border-color: rgba(66, 104, 183, 0.78);
                    color: #17315a;
                }
                .inline-reply-page {
                    display: none;
                    flex: 1;
                    min-height: 0;
                    overflow-y: auto;
                    overflow-x: hidden;
                    scrollbar-width: none;
                    -ms-overflow-style: none;
                    touch-action: pan-y !important;
                    overscroll-behavior-y: contain;
                }
                .inline-reply-page::-webkit-scrollbar { width: 0; height: 0; display: none; }
                .inline-reply-page.is-active { display: block; }
                #phone-inline-reply-menu-pop .inline-reply-page[data-tab-page="mofo"] {
                    overflow: hidden;
                }
                #phone-inline-reply-menu-pop #mofo-page-root {
                    height: 100%;
                    min-height: 0;
                }
                #phone-inline-reply-menu-pop .mofo-page-layout {
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                    min-height: 0;
                }
                #phone-inline-reply-menu-pop .mofo-page-fixed-head {
                    flex: 0 0 auto;
                    position: relative;
                    z-index: 3;
                    margin-bottom: 6px;
                    padding-top: 4px;
                    background: linear-gradient(180deg, rgba(235,242,252,0.98), rgba(235,242,252,0.9));
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                }
                #phone-inline-reply-menu-pop .mofo-page-scroll-body {
                    flex: 1 1 auto;
                    min-height: 0;
                    overflow-y: auto;
                    overflow-x: hidden;
                    scrollbar-width: none;
                    -ms-overflow-style: none;
                    touch-action: pan-y !important;
                    overscroll-behavior-y: contain;
                    padding-bottom: 2px;
                }
                #phone-inline-reply-menu-pop .mofo-page-scroll-body::-webkit-scrollbar {
                    width: 0;
                    height: 0;
                    display: none;
                }
                .inline-reply-section-title {
                    font-size: 12px;
                    color: #6b7894;
                    padding: 2px 8px 6px;
                    border-bottom: 1px solid rgba(139,160,198,0.28);
                    margin-bottom: 6px;
                    font-weight: 700;
                    text-align: center;
                    letter-spacing: 0.5px;
                }
                .mofo-toolbar {
                    display: flex;
                    gap: 6px;
                    margin-bottom: 8px;
                }
                .mofo-toolbar-btn {
                    flex: 1;
                    border: 1px solid rgba(116, 139, 184, 0.55);
                    border-radius: 8px;
                    background: rgba(255,255,255,0.34);
                    color: #264672;
                    font-size: 11px;
                    padding: 6px 8px;
                    cursor: pointer;
                    font-weight: 700;
                }
                .mofo-entry {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    border: 1px solid rgba(151,171,207,0.46);
                    border-radius: 8px;
                    background: rgba(255,255,255,0.24);
                    padding: 9px 10px;
                    margin-bottom: 6px;
                    cursor: pointer;
                }
                .mofo-entry.is-active {
                    border-color: rgba(89, 121, 187, 0.85);
                    background: rgba(125, 164, 234, 0.28);
                }
                .mofo-entry-name {
                    font-size: 13px;
                    font-weight: 700;
                    color: #21436f;
                }
                .mofo-entry-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 8px;
                }
                .mofo-entry-toggle {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    font-size: 10px;
                    color: #43618f;
                    cursor: pointer;
                    user-select: none;
                }
                .mofo-entry-toggle input {
                    margin: 0;
                    accent-color: #4f7fd5;
                    cursor: pointer;
                }
                .mofo-entry-tag {
                    font-size: 11px;
                    color: #5372a1;
                }
                .mofo-entry-status {
                    font-size: 10px;
                }
                .mofo-preview-wrap {
                    margin-top: 8px;
                    border: 1px solid rgba(116, 139, 184, 0.45);
                    border-radius: 10px;
                    background: rgba(255,255,255,0.28);
                    padding: 8px;
                }
                .mofo-preview-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 6px;
                    gap: 8px;
                }
                .mofo-preview-title {
                    font-size: 12px;
                    color: #21436f;
                    font-weight: 700;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .mofo-preview-tag {
                    font-size: 10px;
                    color: #5f7da9;
                    white-space: nowrap;
                }
                .mofo-preview-card {
                    border-radius: 9px;
                    border: 1px solid rgba(120, 141, 181, 0.35);
                    background: rgba(255,255,255,0.25);
                    padding: 8px;
                }
                .mofo-template-preview {
                    min-width: 0;
                    overflow: auto;
                    -webkit-overflow-scrolling: touch;
                    touch-action: pan-x pan-y;
                }
                .mofo-kv-row {
                    display: flex;
                    justify-content: space-between;
                    gap: 6px;
                    font-size: 11px;
                    padding: 5px 6px;
                    border-radius: 7px;
                    background: rgba(255,255,255,0.34);
                    margin-bottom: 5px;
                }
                .mofo-kv-key {
                    color: #355986;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .mofo-kv-val {
                    color: #14345b;
                    font-weight: 700;
                    max-width: 56%;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    text-align: right;
                }
                .mofo-preview-actions {
                    display: flex;
                    gap: 6px;
                    margin-top: 7px;
                }
                .mofo-action-btn {
                    flex: 1;
                    border: 1px solid rgba(116, 139, 184, 0.55);
                    border-radius: 8px;
                    background: rgba(255,255,255,0.35);
                    color: #284a76;
                    font-size: 11px;
                    padding: 6px 8px;
                    cursor: pointer;
                    font-weight: 700;
                }
                .mofo-action-btn.delete {
                    border-color: rgba(188, 92, 117, 0.7);
                    color: #a33c57;
                }
            `;
            document.head.appendChild(style);
        }

        const getInlineReplyHost = () => {
            const qrBar = document.getElementById('qr--bar');
            const isQrAssistantEnabled = !!document.body?.classList?.contains('qra-enabled');

            // QR 助手启用时：直接挂在 qr--bar 根层，避开其对子容器的白名单隐藏规则
            if (isQrAssistantEnabled && qrBar) return qrBar;

            // 优先：QR 助手启用后的可见容器
            const visibleQrHost =
                document.querySelector('#qr--bar > .qr--buttons.qrq-wrapper-visible') ||
                document.querySelector('#qr--bar > .qr--buttons:not(.qrq-hidden-by-plugin)') ||
                document.querySelector('#qr--bar .qr--buttons:not(.qrq-hidden-by-plugin)');
            if (visibleQrHost) return visibleQrHost;

            // 其次：QR 火箭按钮同级
            const rocketButton = document.getElementById('quick-reply-rocket-button');
            if (rocketButton?.parentElement) return rocketButton.parentElement;

            return null;
        };

        const getQrAssistantContext = () => {
            const stContext = window.SillyTavern?.getContext?.();
            const qrSettings = stContext?.extensionSettings?.['qr-assistant'];
            return { stContext, qrSettings };
        };

        const applyQrWhitelist = () => {
            if (window.quickReplyMenu?.applyWhitelistDOMChanges) {
                window.quickReplyMenu.applyWhitelistDOMChanges();
            }
        };

        const ensureQrWhitelistInitialized = (qrSettings, stContext) => {
            if (!storage || !qrSettings) return;

            if (!Array.isArray(qrSettings.whitelist)) {
                qrSettings.whitelist = [];
            }

            const initialized = storage.get(qrWhitelistInitKey);
            if (initialized === true || initialized === 'true') {
                return;
            }

            if (!qrSettings.whitelist.includes(qrWhitelistId)) {
                qrSettings.whitelist.push(qrWhitelistId);
                stContext?.saveSettingsDebounced?.();
                applyQrWhitelist();
            }
            storage.set(qrWhitelistInitKey, true);
        };

        const syncQrWhitelistListItem = () => {
            const { qrSettings } = getQrAssistantContext();
            if (!qrSettings) return;

            if (!Array.isArray(qrSettings.whitelist)) {
                qrSettings.whitelist = [];
            }

            const nonList = document.getElementById('qrq-non-whitelisted-list');
            const wlList = document.getElementById('qrq-whitelisted-list');
            if (!nonList || !wlList) return;

            const duplicateItems = document.querySelectorAll(`#${qrWhitelistItemId}`);
            if (duplicateItems.length > 1) {
                duplicateItems.forEach((item, idx) => {
                    if (idx > 0) item.remove();
                });
            }

            let item = document.getElementById(qrWhitelistItemId);
            if (!item) {
                item = document.createElement('div');
                item.id = qrWhitelistItemId;
                item.className = 'qrq-whitelist-item';
                item.innerHTML = '<i class="fa-solid fa-moon" title="JSSlashRunner"></i><span style="flex:1; overflow:hidden; text-overflow:ellipsis;">手机快捷回复</span>';
                item.addEventListener('click', () => {
                    const { stContext: latestContext, qrSettings: latestSettings } = getQrAssistantContext();
                    if (!latestSettings) return;

                    if (!Array.isArray(latestSettings.whitelist)) {
                        latestSettings.whitelist = [];
                    }

                    const idx = latestSettings.whitelist.indexOf(qrWhitelistId);
                    if (idx > -1) {
                        latestSettings.whitelist.splice(idx, 1);
                    } else {
                        latestSettings.whitelist.push(qrWhitelistId);
                    }

                    latestContext?.saveSettingsDebounced?.();
                    applyQrWhitelist();
                    syncQrWhitelistListItem();
                });
            }

            const targetList = qrSettings.whitelist.includes(qrWhitelistId) ? wlList : nonList;
            if (item.parentElement !== targetList) {
                targetList.appendChild(item);
            }
        };

        const syncQrMenuActionItem = (isInlineBtnEnabled, qrSettings) => {
            const actionList = document.getElementById('qr-list-left');
            const existingItem = document.getElementById(qrMenuItemId);
            const isQrAssistantEnabled = !!document.body?.classList?.contains('qra-enabled');
            const inWhitelist = Array.isArray(qrSettings?.whitelist) && qrSettings.whitelist.includes(qrWhitelistId);
            const shouldShowInMenu = isInlineBtnEnabled && isQrAssistantEnabled && !inWhitelist;

            if (!shouldShowInMenu) {
                existingItem?.remove();
                return;
            }

            if (!actionList) return;

            const removeLeftEmptyState = () => {
                const parentColumn = actionList.parentElement;
                const emptyState = parentColumn?.querySelector('.empty-state');
                if (emptyState) emptyState.remove();
                actionList.style.display = 'flex';
            };

            if (existingItem) {
                if (existingItem.parentElement !== actionList) {
                    actionList.prepend(existingItem);
                }
                removeLeftEmptyState();
                return;
            }

            const item = document.createElement('button');
            item.id = qrMenuItemId;
            item.type = 'button';
            item.className = 'action-item';
            item.dataset.label = '手机快捷回复';
            item.dataset.isStandard = 'false';
            item.dataset.setName = '手机插件';
            item.dataset.source = 'RawDomElement';
            item.dataset.domId = btnId;
            item.innerHTML = '<span>手机快捷回复</span>';
            item.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (window.quickReplyMenu?.handleQuickReplyClick) {
                    window.quickReplyMenu.handleQuickReplyClick({ currentTarget: item });
                } else {
                    document.getElementById(btnId)?.click();
                }
            });

            actionList.prepend(item);
            removeLeftEmptyState();
        };

        const inject = () => {
            if (!storage) return;
            const isEnabled = storage.get('phone_inline_reply_btn') !== false;
            let existingBtn = document.getElementById(btnId);
            const hasQrAssistantApi = registerQrAssistantButton();
            if (hasQrAssistantApi) {
                ensureQrManagedHideStyle();
            } else {
                existingBtn?.classList?.remove?.('st-phone-inline-reply-qr-managed');
                document.getElementById(qrScriptContainerId)?.classList?.remove?.('st-phone-inline-reply-qr-managed');
                document.getElementById(legacyWrapperId)?.classList?.remove?.('st-phone-inline-reply-qr-managed');
            }
            let existingWrapper =
                document.getElementById(qrScriptContainerId) ||
                document.getElementById(legacyWrapperId) ||
                existingBtn?.closest('.st-phone-inline-reply-wrapper');
            const isQrAssistantEnabled = !!document.body?.classList?.contains('qra-enabled');
            const { stContext, qrSettings } = getQrAssistantContext();
            const shouldHideInlineReplyForQr = hasQrAssistantApi && !isInlineReplyWhitelistedByQr(qrSettings);

            // 热更新兼容：旧按钮只有 click 逻辑时重建一次，避免必须整页刷新才获得移动端修复。
            if (existingBtn && existingBtn.dataset.stPhoneMobileTouchBound !== 'true') {
                existingWrapper?.remove();
                existingBtn.remove();
                existingBtn = null;
                existingWrapper = null;
            }

            if (!hasQrAssistantApi && qrSettings) {
                ensureQrWhitelistInitialized(qrSettings, stContext);
                syncQrWhitelistListItem();
            }
            if (!hasQrAssistantApi) {
                syncQrMenuActionItem(isEnabled, qrSettings);
            } else {
                document.getElementById(qrMenuItemId)?.remove();
                document.getElementById(qrWhitelistItemId)?.remove();
            }

            // 如果开关关闭，移除按钮
            if (!isEnabled) {
                document.getElementById(qrScriptContainerId)?.remove();
                document.getElementById(legacyWrapperId)?.remove();
                existingWrapper?.remove();
                existingBtn?.remove();
                return;
            }

            const host = getInlineReplyHost();

            // 没有 QR 宿主时不显示入口，并清理旧版插在发送键旁的兜底按钮
            if (!host) {
                existingWrapper?.remove();
                existingBtn?.remove();
                return;
            }

            // 已存在时做兼容修复：确保在目标容器中，交给 QR 白名单机制控制显示
            if (existingBtn) {
                const currentWrapper =
                    existingBtn.closest(`#${qrScriptContainerId}`) ||
                    existingBtn.closest(`#${legacyWrapperId}`) ||
                    existingBtn.closest('.st-phone-inline-reply-wrapper') ||
                    existingBtn.parentElement;

                if (currentWrapper) {
                    let shouldRefreshQr = false;
                    currentWrapper.id = qrScriptContainerId;
                    currentWrapper.classList.add('st-phone-inline-reply-wrapper');
                    // 小铅笔同款：保持在 qr--buttons 容器中，继承酒馆/主题的按钮样式
                    currentWrapper.classList.add('qr--buttons', 'qr--color');
                    currentWrapper.classList.remove('qr--wrapper');
                    currentWrapper.style.setProperty('--qr--color', 'rgba(0,0,0,0)');
                    currentWrapper.dataset.stPhoneInlineReply = 'true';
                    currentWrapper.classList.toggle('st-phone-inline-reply-qr-managed', shouldHideInlineReplyForQr);
                    existingBtn.classList.toggle('st-phone-inline-reply-qr-managed', shouldHideInlineReplyForQr);
                    if (!currentWrapper.dataset.stPhoneQrProxyBound) {
                        shouldRefreshQr = true;
                        currentWrapper.dataset.stPhoneQrProxyBound = 'true';
                        currentWrapper.addEventListener('click', (event) => {
                            if (event.target?.closest?.(`#${btnId}`)) return;
                            event.preventDefault();
                            event.stopPropagation();
                            currentWrapper.querySelector(`#${btnId}`)?.click?.();
                        });
                    }

                    if (!isQrAssistantEnabled) {
                        currentWrapper.classList.remove('qrq-hidden-by-plugin');
                    }

                    if (host && currentWrapper.parentElement !== host) {
                        shouldRefreshQr = true;
                        const rocketButton = document.getElementById('quick-reply-rocket-button');
                        if (rocketButton && rocketButton.parentElement === host) {
                            rocketButton.insertAdjacentElement('afterend', currentWrapper);
                        } else {
                            host.prepend(currentWrapper);
                        }
                    }
                    if (hasQrAssistantApi && shouldRefreshQr) {
                        applyQrWhitelist();
                    }
                }
                return;
            }

            // 容器不存在则跳过，等待下一轮
            if (!host) return;

            const btn = document.createElement('div');
            btn.id = btnId;
            btn.className = 'remote-ctrl-btn qr--button menu_button interactable';
            btn.dataset.stPhoneMobileTouchBound = 'true';
            btn.title = '快捷回复联系人 (手机插件)';
            btn.innerHTML = '<div class="qr--button-label"><i class="fa-solid fa-mobile-screen-button"></i></div>';

            // 🔥 防抖锁，防止多端触发两次
            let isMenuOpen = false;

            // 🛡️ 统一入口动作；移动端由 touchend 直接调用，桌面端继续走 click
            const handleAction = async (e) => {
                e.preventDefault();
                e.stopPropagation();

                if (isMenuOpen) return;
                isMenuOpen = true;
                setTimeout(() => { isMenuOpen = false; }, 300); // 300ms 防抖

                try {
                    // 🔥 核心修改：同时提取联系人、群聊、以及系统自动分配的头像映射表
                    let contacts = [];
                    let chats = [];
                    let autoAvatarMap = {}; // 新增映射表变量

                    try {
                        const rawData = storage.get('wechat_data', false);
                        if (rawData) {
                            const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                            contacts = parsed.contacts || [];
                            chats = parsed.chats || [];
                            autoAvatarMap = parsed.contactAutoAvatarMap || {}; // 提取系统分配的头像池映射
                        }
                    } catch (parseErr) {
                        console.error('📱 [手机插件] 解析微信数据失败:', parseErr);
                    }

                    // 🔥 辅助函数：智能解析真实头像（优先找自定义，其次找系统分配池）
                    const resolveAvatar = (id, customAvatar, chatType) => {
                        if (chatType === 'group') return _normalizeWechatAvatarPath(customAvatar) || _DEFAULT_WECHAT_GROUP_AVATAR;
                        // 1. 如果有用户自定义上传的图片，优先使用
                        if (customAvatar && (customAvatar.startsWith('data:image') || customAvatar.startsWith('http') || customAvatar.startsWith('/'))) {
                            return customAvatar;
                        }
                        // 2. 如果没有自定义，去系统自动分配池里找（通过联系人 ID 匹配）
                        if (id && autoAvatarMap[id]) {
                            return autoAvatarMap[id];
                        }
                        return null; // 啥都没有就返回 null，让后面降级渲染 Emoji
                    };

                    // 组合微信列表
                    const combinedList = buildInlineReplyWechatList(contacts, chats, resolveAvatar);
                    const smsConversations = getOrCreatePhoneCallData()
                        .getSmsConversations()
                        .filter(conversation => String(conversation?.name || '').trim())
                        .sort((a, b) => Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0));

                    const mofoData = await getOrCreateMofoData();
                    let mofoItems = (typeof mofoData?.getItems === 'function') ? mofoData.getItems() : [];
                    let activeMofoId = mofoItems[0]?.id || '';

                    // 移除旧菜单
                    const oldMenu = document.getElementById('phone-inline-reply-menu-pop');
                    if (oldMenu) {
                        oldMenu._stPhoneDispose?.();
                        oldMenu.remove();
                    }

                    const menu = document.createElement('div');
                    menu.id = 'phone-inline-reply-menu-pop';

                    const escapeHtml = (text) => {
                        const div = document.createElement('div');
                        div.textContent = String(text ?? '');
                        return div.innerHTML;
                    };
                    const getInlineReplyWechatUserName = () => {
                        try {
                            const runtimeName = String(window.VirtualPhone?.wechatApp?.wechatData?.getUserInfo?.()?.name || '').trim();
                            if (runtimeName) return runtimeName;
                        } catch (e) { }
                        try {
                            const cachedName = String(window.VirtualPhone?.cachedWechatData?.getUserInfo?.()?.name || '').trim();
                            if (cachedName) return cachedName;
                        } catch (e) { }
                        try {
                            const context = getContext();
                            const userName = String(context?.name1 || '').trim();
                            if (userName) return userName;
                        } catch (e) { }
                        return '用户';
                    };

                    const stringifyState = (value) => {
                        if (value === null) return 'null';
                        if (typeof value === 'undefined') return '';
                        if (typeof value === 'object') {
                            try { return JSON.stringify(value); } catch (e) { return '[object]'; }
                        }
                        return String(value);
                    };
                    const sanitizePreviewHtml = (html) => {
                        return String(html || '')
                            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
                            .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
                            .replace(/\son[a-z]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '')
                            .replace(/\s(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, ' $1="#"');
                    };
                    const renderMofoTemplatePreview = (template, stateObj = {}) => {
                        const rawTemplate = String(template ?? '').trim();
                        if (!rawTemplate) return { ok: false, html: '' };
                        const safeState = (stateObj && typeof stateObj === 'object' && !Array.isArray(stateObj))
                            ? getMofoRuntimeTemplateState(stateObj)
                            : getMofoRuntimeTemplateState({});
                        const rendered = (typeof mofoData?.renderTemplate === 'function')
                            ? mofoData.renderTemplate(rawTemplate, safeState)
                            : rawTemplate;
                        const safeHtml = sanitizePreviewHtml(rendered);
                        if (!String(safeHtml || '').trim()) return { ok: false, html: '' };
                        return { ok: true, html: safeHtml };
                    };
                    const scopeMofoCssText = (cssText = '', scopeSelector = '.mofo-runtime-view') => {
                        // 与气泡入口共用作用域处理，避免换行后的 @media 被误当成选择器。
                        return scopeMofoCss(cssText, scopeSelector);
                    };

                    const buildWechatListHtml = () => {
                        let html = '<div class="inline-reply-section-title">插入回复标签</div>';
                        if (combinedList.length === 0) {
                            html += `
                                <div class="inline-reply-menu-item" id="open-phone-empty-btn" style="color: #ff9800; justify-content: center;">
                                    <span>⚠️</span>
                                    <span>通讯录为空，点击打开手机</span>
                                </div>
                            `;
                            return html;
                        }
                        combinedList.forEach(item => {
                            const avatarHtml = item.avatar
                                ? `<img src="${item.avatar}" class="inline-reply-avatar" alt="${escapeHtml(item.name)}">`
                                : `<span>${item.fallbackIcon}</span>`;
                            html += `
                                <div class="inline-reply-menu-item" data-name="${escapeHtml(item.name)}" data-chat-type="${item.chatType}">
                                    ${avatarHtml}
                                    <span class="inline-reply-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                                </div>
                            `;
                        });
                        return html;
                    };

                    const buildSmsListHtml = () => {
                        let html = '<div class="inline-reply-section-title">插入短信标签</div>';
                        if (smsConversations.length === 0) {
                            html += '<div class="inline-reply-section-title" style="border-bottom:0; padding-top:10px; font-weight:500;">暂无短信会话</div>';
                            return html;
                        }
                        smsConversations.forEach(conversation => {
                            const name = String(conversation?.name || '').trim();
                            html += `
                                <div class="inline-reply-menu-item phone-inline-reply-sms-item" data-sms-name="${escapeHtml(name)}">
                                    <i class="fa-solid fa-message" aria-hidden="true"></i>
                                    <span class="inline-reply-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
                                </div>
                            `;
                        });
                        return html;
                    };

                    const getMofoById = (id) => mofoItems.find(item => String(item.id) === String(id)) || null;

                    const buildMofoListHtml = () => {
                        if (!Array.isArray(mofoItems) || mofoItems.length === 0) {
                            return `
                                <div style="font-size:11px; color:#5d78a4; line-height:1.6; border-radius:8px; padding:10px; background:rgba(255,255,255,0.26); border:1px dashed rgba(116,139,184,0.55);">
                                    还没有魔坊条目。点击上方“新建”创建。
                                </div>
                            `;
                        }
                        return mofoItems.map(item => `
                            <div class="mofo-entry" data-mofo-id="${escapeHtml(item.id)}">
                                <div class="mofo-entry-head">
                                    <div class="mofo-entry-name">${escapeHtml(item.name)}</div>
                                    <div style="display:inline-flex; align-items:center; gap:8px;">
                                        <label class="mofo-entry-toggle" title="勾选后为累计追加；取消勾选为替换当前状态">
                                            <input type="checkbox" class="mofo-update-mode-toggle" data-mofo-id="${escapeHtml(item.id)}" ${(item.updateMode || 'append') === 'replace' ? '' : 'checked'}>
                                            <span>累计</span>
                                        </label>
                                        <label class="mofo-entry-toggle" title="启用线下提示词注入">
                                        <input type="checkbox" class="mofo-offline-toggle" data-mofo-id="${escapeHtml(item.id)}" ${item.offlinePromptEnabled === false ? '' : 'checked'}>
                                        <span>启用</span>
                                    </label>
                                    </div>
                                </div>
                                <div style="display:flex; gap:6px; margin-top:6px;">
                                    <button type="button" class="mofo-inline-action-btn" data-mofo-action="edit" data-mofo-id="${escapeHtml(item.id)}" style="flex:1; border:1px solid rgba(116, 139, 184, 0.55); border-radius:8px; background:rgba(255,255,255,0.35); color:#284a76; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">编辑</button>
                                    <button type="button" class="mofo-inline-action-btn" data-mofo-action="clear-session" data-mofo-id="${escapeHtml(item.id)}" style="flex:1; border:1px solid rgba(83, 128, 201, 0.6); border-radius:8px; background:rgba(255,255,255,0.35); color:#2c5da8; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">清理本会话</button>
                                    <button type="button" class="mofo-inline-action-btn" data-mofo-action="delete-global" data-mofo-id="${escapeHtml(item.id)}" style="flex:1; border:1px solid rgba(188, 92, 117, 0.7); border-radius:8px; background:rgba(255,255,255,0.35); color:#a33c57; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">全局删除</button>
                                </div>
                            </div>
                        `).join('');
                    };

                    const buildMofoPageHtml = () => `
                        <div class="mofo-page-layout">
                            <div class="inline-reply-section-title mofo-page-fixed-head">魔坊列表</div>
                            <div class="mofo-page-scroll-body">
                                <div class="mofo-toolbar">
                                    <button class="mofo-toolbar-btn" id="mofo-create-btn">新建</button>
                                    <button class="mofo-toolbar-btn" id="mofo-refresh-btn">刷新</button>
                                </div>
                                <div id="mofo-list-wrap">${buildMofoListHtml()}</div>
                            </div>
                        </div>
                    `;

                    const buildMofoDetailHtml = (current) => {
                        if (!current) {
                            return `
                                <div id="mofo-detail-page" class="mofo-page-layout">
                                    <div class="inline-reply-section-title mofo-page-fixed-head" style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                                        <button type="button" id="mofo-detail-back-btn" style="border:1px solid rgba(116, 139, 184, 0.55); border-radius:7px; background:rgba(255,255,255,0.34); color:#264672; font-size:11px; padding:4px 8px; cursor:pointer;">← 返回</button>
                                        <span>魔坊详情</span>
                                        <span style="width:52px;"></span>
                                    </div>
                                    <div class="mofo-page-scroll-body">
                                        <div style="font-size:11px; color:#5d78a4; border-radius:10px; padding:10px; border:1px dashed rgba(116,139,184,0.55); background:rgba(255,255,255,0.24);">
                                            条目不存在或已删除。
                                        </div>
                                    </div>
                                </div>
                            `;
                        }

                        const stateEntries = Object.entries(current.state || {});
                        const rows = stateEntries.length > 0
                            ? stateEntries.map(([k, v]) => `
                                <div class="mofo-kv-row">
                                    <span class="mofo-kv-key">${escapeHtml(k)}</span>
                                    <span class="mofo-kv-val" title="${escapeHtml(stringifyState(v))}">${escapeHtml(stringifyState(v))}</span>
                                </div>
                            `).join('')
                            : '<div style="font-size:11px; color:#5d78a4;">暂无抓取值</div>';
                        const scopeToken = String(current.id || current.tagName || current.name || 'mofo')
                            .trim()
                            .toLowerCase()
                            .replace(/[^a-z0-9_-]+/g, '-')
                            .replace(/^-+|-+$/g, '')
                            || 'mofo';
                        const safeCss = scopeMofoCssText(
                            current.cssText || '',
                            `#mofo-detail-page[data-mofo-scope="${scopeToken}"] .mofo-template-preview`
                        );
                        const htmlTemplate = String(current.htmlTemplate ?? current.templateHtml ?? current['html模板'] ?? '').trim();
                        const renderedTemplate = renderMofoTemplatePreview(htmlTemplate, current.state || {});
                        const previewBody = renderedTemplate.ok
                            ? `<div class="mofo-template-preview">${renderedTemplate.html}</div>`
                            : `<div class="mofo-preview-card">${rows}</div>`;

                        return `
                            <style>${safeCss}</style>
                            <div id="mofo-detail-page" class="mofo-page-layout" data-mofo-scope="${escapeHtml(scopeToken)}">
                                <div class="inline-reply-section-title mofo-page-fixed-head" style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                                    <button type="button" id="mofo-detail-back-btn" style="border:1px solid rgba(116, 139, 184, 0.55); border-radius:7px; background:rgba(255,255,255,0.34); color:#264672; font-size:11px; padding:4px 8px; cursor:pointer;">← 返回</button>
                                    <span>${escapeHtml(current.name || '魔坊详情')}</span>
                                    <span style="width:52px;"></span>
                                </div>
                                <div class="mofo-page-scroll-body">
                                    <div class="mofo-preview-wrap">
                                        <div class="mofo-preview-head">
                                            <span class="mofo-preview-title">${escapeHtml(current.name || '未命名')}</span>
                                            <span class="mofo-preview-tag">&lt;${escapeHtml(current.tagName || '')}&gt;</span>
                                        </div>
                                        <div style="font-size:10px; color:${current.offlinePromptEnabled === false ? '#9a6a76' : '#2f6a54'}; margin-bottom:6px;">
                                            线下提示词注入：${current.offlinePromptEnabled === false ? '未启用' : '已启用'}
                                        </div>
                                        ${previewBody}
                                        <div style="margin-top:7px; font-size:10px; color:#5876a4; line-height:1.5; white-space:pre-wrap; max-height:100px; overflow:auto;">${escapeHtml(current.promptTemplate || '未设置提示词模板')}</div>
                                        <div style="display:flex; gap:6px; margin-top:8px;">
                                            <button type="button" id="mofo-detail-edit-btn" style="flex:1; border:1px solid rgba(116, 139, 184, 0.55); border-radius:8px; background:rgba(255,255,255,0.35); color:#284a76; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">编辑</button>
                                            <button type="button" id="mofo-detail-clear-session-btn" style="flex:1; border:1px solid rgba(83, 128, 201, 0.6); border-radius:8px; background:rgba(255,255,255,0.35); color:#2c5da8; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">清理本会话</button>
                                            <button type="button" id="mofo-detail-delete-global-btn" style="flex:1; border:1px solid rgba(188, 92, 117, 0.7); border-radius:8px; background:rgba(255,255,255,0.35); color:#a33c57; font-size:11px; padding:6px 8px; cursor:pointer; font-weight:700;">全局删除</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `;
                    };

                    const buildMofoEditorHtml = (current = null) => {
                        const oldName = String(current?.name || '').trim();
                        const oldTag = String(current?.tagName || current?.name || '').trim();
                        const oldInlineRenderEnabled = current?.inlineRenderEnabled === true;
                        const oldCss = String(current?.cssText || '');
                        const oldHtmlTemplate = String(current?.htmlTemplate ?? current?.templateHtml ?? current?.['html模板'] ?? '');
                        const oldBeautifyTemplate = combineMofoBeautifyTemplate(oldHtmlTemplate, oldCss);
                        const oldPrompt = String(current?.promptTemplate || '');
                        const oldInitial = (() => {
                            try {
                                const source = current?.initialState;
                                if (!source || typeof source !== 'object' || Array.isArray(source)) return '';
                                if (Object.keys(source).length === 0) return '';
                                return JSON.stringify(source, null, 2);
                            } catch (e) { return ''; }
                        })();
                        const title = current ? '编辑魔坊' : '新建魔坊';
                        const saveText = current ? '保存' : '创建';

                        return `
                            <div class="mofo-page-layout">
                                <div class="inline-reply-section-title mofo-page-fixed-head" style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                                    <button type="button" class="mofo-editor-back-btn" style="border:1px solid rgba(116, 139, 184, 0.55); border-radius:7px; background:rgba(255,255,255,0.34); color:#264672; font-size:11px; padding:4px 8px; cursor:pointer;">← 返回</button>
                                    <span>${escapeHtml(title)}</span>
                                    <span style="width:52px;"></span>
                                </div>
                                <div class="mofo-page-scroll-body mofo-editor-inline" style="display:grid; gap:7px; min-height:0;">
                                <label style="display:grid; gap:4px;">
                                    <span style="font-size:11px; color:#4d638a; font-weight:600;">名称</span>
                                    <input type="text" id="mofo-editor-name" maxlength="40" value="${escapeHtml(oldName)}" placeholder="输入魔坊名称" style="height:32px; border:1px solid #d7e2f4; border-radius:8px; padding:0 8px; font-size:12px; outline:none; color:#213454; background:#fbfdff;">
                                </label>
                                <label style="display:grid; gap:4px;">
                                    <span style="font-size:11px; color:#4d638a; font-weight:600;">标签</span>
                                    <input type="text" id="mofo-editor-tag" maxlength="40" value="${escapeHtml(oldTag)}" placeholder="对应 <标签></标签>" style="height:32px; border:1px solid #d7e2f4; border-radius:8px; padding:0 8px; font-size:12px; outline:none; color:#213454; background:#fbfdff;">
                                </label>
                                <label style="display:grid; gap:4px; border:1px solid #d7e2f4; border-radius:9px; padding:8px; background:rgba(248,251,255,0.72);">
                                    <span style="font-size:11px; color:#35527f; font-weight:700;">美化模板（HTML + CSS）</span>
                                    <textarea id="mofo-editor-beautify-template" placeholder="CSS 写在 <style>...</style> 中，下面填写 HTML 模板" style="min-height:190px; border:1px solid #d7e2f4; border-radius:8px; padding:8px; font-size:11px; line-height:1.45; outline:none; resize:vertical; color:#213454; background:#fbfdff;">${escapeHtml(oldBeautifyTemplate)}</textarea>
                                </label>
                                <details class="mofo-editor-default-data" ${oldInitial ? 'open' : ''} style="border:1px solid #d7e2f4; border-radius:8px; background:#f6f9ff; padding:7px 9px;">
                                    <summary style="font-size:11px; color:#4d638a; font-weight:600; cursor:pointer; user-select:none;">默认数据（可选）</summary>
                                    <textarea id="mofo-editor-initial" placeholder="仅在模板需要默认内容时填写" style="width:100%; box-sizing:border-box; min-height:72px; margin-top:7px; border:1px solid #d7e2f4; border-radius:8px; padding:8px; font-size:11px; line-height:1.45; outline:none; resize:vertical; color:#213454; background:#fbfdff;">${escapeHtml(oldInitial)}</textarea>
                                </details>
                                <label style="display:grid; gap:4px;">
                                    <span style="font-size:11px; color:#4d638a; font-weight:600;">提示词模板</span>
                                    <textarea id="mofo-editor-prompt" placeholder="建议约束 AI 只输出对应标签内容" style="min-height:72px; border:1px solid #d7e2f4; border-radius:8px; padding:8px; font-size:11px; line-height:1.45; outline:none; resize:vertical; color:#213454; background:#fbfdff;">${escapeHtml(oldPrompt)}</textarea>
                                </label>
                                <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:#35527f; background:#f6f9ff; border:1px solid #dbe5f7; border-radius:8px; padding:8px 10px;">
                                    <input type="checkbox" id="mofo-editor-inline-enabled" ${oldInlineRenderEnabled ? 'checked' : ''} style="accent-color:#4f7fd5;">
                                    <span>在酒馆正文中显示</span>
                                </label>
                                <div style="display:flex; gap:6px; padding-top:2px;">
                                    <button type="button" id="mofo-editor-cancel-btn" style="flex:1; border:1px solid rgba(116, 139, 184, 0.55); border-radius:8px; background:rgba(255,255,255,0.34); color:#264672; font-size:11px; padding:7px 8px; cursor:pointer; font-weight:700;">返回</button>
                                    <button type="button" id="mofo-editor-save-btn" style="flex:1; border:1px solid rgba(89, 121, 187, 0.75); border-radius:8px; background:rgba(146, 178, 238, 0.35); color:#1d3f6b; font-size:11px; padding:7px 8px; cursor:pointer; font-weight:700;">${escapeHtml(saveText)}</button>
                                </div>
                                </div>
                            </div>
                        `;
                    };

                    menu.innerHTML = `
                        <div class="inline-reply-tabbar">
                            <button class="inline-reply-tab-btn is-active" data-tab-target="wechat">微信</button>
                            <button class="inline-reply-tab-btn" data-tab-target="sms">短信</button>
                            <button class="inline-reply-tab-btn" data-tab-target="mofo">魔坊</button>
                        </div>
                        <div class="inline-reply-page is-active" data-tab-page="wechat">${buildWechatListHtml()}</div>
                        <div class="inline-reply-page" data-tab-page="sms">${buildSmsListHtml()}</div>
                        <div class="inline-reply-page" data-tab-page="mofo">
                            <div id="mofo-page-root"></div>
                        </div>
                    `;
                    document.body.appendChild(menu);

                    const positionMenuCentered = () => {
                        const vv = window.visualViewport;
                        const viewWidth = vv?.width || window.innerWidth;
                        const viewHeight = vv?.height || window.innerHeight;
                        const offsetLeft = vv?.offsetLeft || 0;
                        const offsetTop = vv?.offsetTop || 0;

                        menu.style.left = `${offsetLeft + (viewWidth / 2)}px`;
                        menu.style.top = `${offsetTop + (viewHeight / 2)}px`;
                        menu.style.bottom = 'auto';
                        menu.style.transform = 'translate(-50%, -50%)';
                    };

                    const positioningController = new AbortController();
                    const repositionMenu = () => {
                        if (!menu.isConnected) {
                            positioningController.abort();
                            return;
                        }
                        positionMenuCentered();
                    };
                    positionMenuCentered();

                    window.addEventListener('resize', repositionMenu, { passive: true, signal: positioningController.signal });
                    if (window.visualViewport) {
                        window.visualViewport.addEventListener('resize', repositionMenu, { passive: true, signal: positioningController.signal });
                        window.visualViewport.addEventListener('scroll', repositionMenu, { passive: true, signal: positioningController.signal });
                    }

                    let mofoEditorMode = 'list';
                    let mofoEditingId = '';
                    let mofoEditorReturnMode = 'list';

                    const closeMenuSafely = () => {
                        positioningController.abort();
                        if (menu.isConnected) {
                            menu.remove();
                        }
                    };
                    menu._stPhoneDispose = closeMenuSafely;

                    const openMofoStandalonePreview = async (itemInput) => {
                        if (!itemInput) return;
                        const syncedItem = await syncMofoItemFromCurrentChat(itemInput);
                        const item = JSON.parse(JSON.stringify(syncedItem || itemInput));

                        // 气泡模式的面板入口直接复用气泡预览，统一模板、容器和历史翻页。
                        if (item.inlineRenderEnabled !== true) {
                            openMofoPreview(mofoData, item);
                            return;
                        }

                        const hostDoc = (() => {
                            let hostWindow = window;
                            try {
                                let probe = window;
                                while (probe.parent && probe.parent !== probe) {
                                    const next = probe.parent;
                                    if (!next.document?.body) break;
                                    probe = next;
                                }
                                hostWindow = probe;
                            } catch (e) {}
                            try {
                                return hostWindow.document || document;
                            } catch (e) {
                                return document;
                            }
                        })();

                        const stringifyValue = (value) => {
                            if (value === null) return 'null';
                            if (typeof value === 'undefined') return '';
                            if (typeof value === 'object') {
                                try { return JSON.stringify(value); } catch (e) { return '[object]'; }
                            }
                            return String(value);
                        };

                        const toScopeToken = (value, fallback = 'item') => {
                            const raw = String(value || '').trim().toLowerCase();
                            const normalized = raw
                                .replace(/[^a-z0-9_-]+/g, '-')
                                .replace(/-+/g, '-')
                                .replace(/^-+|-+$/g, '')
                                .slice(0, 48);
                            if (normalized) return normalized;
                            const fb = String(fallback || '').trim().toLowerCase()
                                .replace(/[^a-z0-9_-]+/g, '-')
                                .replace(/-+/g, '-')
                                .replace(/^-+|-+$/g, '')
                                .slice(0, 48);
                            return fb || 'item';
                        };
                        const scopeToken = toScopeToken(item.tagName || item.name || item.id, item.id || 'item');
                        const scopeSelector = `#mofo-standalone-preview-root[data-mofo-scope="${scopeToken}"] .mofo-runtime-view`;
                        const safeCss = scopeMofoCssText(item.cssText || '', scopeSelector);
                        const htmlTemplate = String(item?.htmlTemplate ?? item?.templateHtml ?? item?.['html模板'] ?? '').trim();
                        const buildStateRowHtml = (key, value) => {
                            return `
                                <div class="mofo-kv-row" data-mofo-key="${escapeHtml(key)}">
                                    <span class="mofo-kv-key">${escapeHtml(key)}</span>
                                    <span class="mofo-kv-val" title="${escapeHtml(stringifyValue(value))}">${escapeHtml(stringifyValue(value))}</span>
                                    <button type="button" class="mofo-delete-trigger" data-mofo-action="delete-key" data-mofo-key="${escapeHtml(key)}" data-mofo-delete-mode="key" aria-label="delete"></button>
                                </div>
                            `;
                        };
                        const buildStateRowsHtml = (stateObj = {}) => {
                            const entries = Object.entries(stateObj || {});
                            if (entries.length === 0) {
                                return '<div class="mofo-runtime-empty">暂无抓取值</div>';
                            }
                            return entries.map(([k, v]) => buildStateRowHtml(k, v)).join('');
                        };
                        const buildRuntimePreviewBodyHtml = (stateObj = {}) => {
                            const normalizedState = (stateObj && typeof stateObj === 'object' && !Array.isArray(stateObj))
                                ? stateObj
                                : {};
                            const renderedTemplate = renderMofoTemplatePreview(htmlTemplate, normalizedState);
                            if (renderedTemplate.ok) {
                                return `<div class="mofo-template-preview">${renderedTemplate.html}</div>`;
                            }
                            return `<div class="mofo-preview-card" id="mofo-preview-card">${buildStateRowsHtml(normalizedState)}</div>`;
                        };
                        const runtimeStateHtml = buildRuntimePreviewBodyHtml(item.state || {});

                        const runtimeBaseStyle = `
                            #mofo-standalone-preview-root{
                                --mofo-overlay-bg:transparent;
                            }
                            #mofo-standalone-preview-root .mofo-runtime-backdrop{position:fixed; inset:0; background:var(--mofo-overlay-bg);}
                            #mofo-standalone-preview-root .mofo-runtime-pop{
                                position:fixed;
                                left:50%;
                                top:50%;
                                transform:translate(-50%, -50%);
                                width:var(--mofo-preview-width, auto);
                                height:var(--mofo-preview-height, auto);
                                min-width:var(--mofo-preview-min-width, 0);
                                max-width:min(94vw, var(--mofo-preview-max-width, 94vw));
                                max-height:calc(100dvh - var(--mofo-preview-safe-margin, 0px));
                                overflow:auto;
                                touch-action:pan-x pan-y;
                                overscroll-behavior:contain;
                                box-sizing:border-box;
                            }
                            #mofo-standalone-preview-root .mofo-runtime-view{display:block; box-sizing:border-box;}
                            #mofo-standalone-preview-root .mofo-delete-trigger{
                                display:none;
                                border:0;
                                background:transparent;
                                padding:0;
                            }
                        `;

                        const oldRoot = hostDoc.getElementById('mofo-standalone-preview-root');
                        oldRoot?.remove();

                        const root = hostDoc.createElement('div');
                        root.id = 'mofo-standalone-preview-root';
                        root.style.cssText = [
                            'position:fixed',
                            'inset:0',
                            'z-index:2147483647',
                            'pointer-events:auto',
                            'touch-action:pan-x pan-y'
                        ].join(';');
                        root.style.setProperty('position', 'fixed', 'important');
                        root.style.setProperty('inset', '0', 'important');
                        root.style.setProperty('z-index', '2147483647', 'important');
                        root.style.setProperty('pointer-events', 'auto', 'important');
                        root.style.setProperty('isolation', 'isolate', 'important');
                        root.classList.add(`mofo-scope-${scopeToken}`);
                        root.setAttribute('data-mofo-id', String(item.id || ''));
                        root.setAttribute('data-mofo-name', String(item.name || ''));
                        root.setAttribute('data-mofo-tag', String(item.tagName || ''));
                        root.setAttribute('data-mofo-scope', scopeToken);

                        root.innerHTML = `
                            <style>${runtimeBaseStyle}${safeCss}</style>
                            <div id="mofo-standalone-preview-backdrop" class="mofo-runtime-backdrop"></div>
                            <div id="mofo-standalone-preview-pop" class="mofo-runtime-pop">
                                <div class="mofo-runtime-view" data-mofo-id="${escapeHtml(item.id || '')}" data-mofo-name="${escapeHtml(item.name || '')}" data-mofo-tag="${escapeHtml(item.tagName || '')}" data-mofo-scope="${escapeHtml(scopeToken)}">
                                    ${runtimeStateHtml}
                                </div>
                            </div>
                        `;

                        const pop = root.querySelector('#mofo-standalone-preview-pop');
                        const backdrop = root.querySelector('#mofo-standalone-preview-backdrop');
                        const positionController = new AbortController();
                        const positionPop = () => {
                            if (!pop?.isConnected) {
                                positionController.abort();
                                return;
                            }
                            const vv = hostDoc.defaultView?.visualViewport;
                            const viewWidth = vv?.width || hostDoc.defaultView?.innerWidth || window.innerWidth;
                            const viewHeight = vv?.height || hostDoc.defaultView?.innerHeight || window.innerHeight;
                            const offsetLeft = vv?.offsetLeft || 0;
                            const offsetTop = vv?.offsetTop || 0;
                            const rootStyle = hostDoc.defaultView?.getComputedStyle(root);
                            const safeMargin = Math.max(0, Number.parseFloat(rootStyle?.getPropertyValue('--mofo-preview-safe-margin')) || 10);
                            const fitMinWidth = Math.max(0, Number.parseFloat(rootStyle?.getPropertyValue('--mofo-fit-min-width')) || 160);
                            const fitMinHeight = Math.max(0, Number.parseFloat(rootStyle?.getPropertyValue('--mofo-fit-min-height')) || 160);
                            pop.style.maxWidth = `${Math.max(fitMinWidth, viewWidth - (safeMargin * 2))}px`;
                            pop.style.maxHeight = `${Math.max(fitMinHeight, viewHeight - (safeMargin * 2))}px`;
                            pop.style.left = `${offsetLeft + (viewWidth / 2)}px`;
                            pop.style.top = `${offsetTop + (viewHeight / 2)}px`;
                            pop.style.transform = 'translate(-50%, -50%)';

                            const rect = pop.getBoundingClientRect();
                            if (rect.height > (viewHeight - (safeMargin * 2))) {
                                pop.style.top = `${offsetTop + safeMargin}px`;
                                pop.style.transform = 'translate(-50%, 0)';
                            }
                        };

                        const onEsc = (e) => {
                            if (e.key === 'Escape') {
                                e.preventDefault();
                                close();
                            }
                        };
                        hostDoc.defaultView?.addEventListener('resize', positionPop, { passive: true, signal: positionController.signal });
                        hostDoc.defaultView?.addEventListener('keydown', onEsc, { signal: positionController.signal });
                        if (hostDoc.defaultView?.visualViewport) {
                            hostDoc.defaultView.visualViewport.addEventListener('resize', positionPop, { passive: true, signal: positionController.signal });
                            hostDoc.defaultView.visualViewport.addEventListener('scroll', positionPop, { passive: true, signal: positionController.signal });
                        }

                        const close = () => {
                            positionController.abort();
                            root.remove();
                        };
                        const shouldCloseOnOutside = () => {
                            try {
                                const raw = String(hostDoc.defaultView?.getComputedStyle(root)?.getPropertyValue('--mofo-close-on-outside') || '')
                                    .trim()
                                    .toLowerCase();
                                if (!raw) return true;
                                return !['0', 'false', 'off', 'no', 'disabled'].includes(raw);
                            } catch (e) {
                                return true;
                            }
                        };
                        const closeByOutside = (e) => {
                            if (!shouldCloseOnOutside()) return;
                            const target = e?.target;
                            if (!target) return;
                            if (target === root || target === backdrop || target === pop || !pop?.contains(target)) {
                                close();
                            }
                        };
                        const closeByDocOutside = (e) => {
                            if (!shouldCloseOnOutside()) return;
                            const target = e?.target;
                            if (!target) return;
                            if (pop?.contains(target)) return;
                            close();
                        };
                        const persistMofoState = (nextState) => {
                            const normalizedState = (nextState && typeof nextState === 'object' && !Array.isArray(nextState))
                                ? JSON.parse(JSON.stringify(nextState))
                                : {};
                            item.state = normalizedState;
                            if (item.id && mofoData?.updateItem) {
                                mofoData.updateItem(item.id, { state: normalizedState });
                            }
                        };
                        const rerenderRuntimeView = () => {
                            const view = root.querySelector('.mofo-runtime-view');
                            if (!view) return;
                            view.innerHTML = buildRuntimePreviewBodyHtml(item.state || {});
                        };
                        root.addEventListener('click', (e) => {
                            const trigger = e.target?.closest?.('[data-mofo-action]');
                            if (!trigger) return;
                            const action = String(trigger.getAttribute('data-mofo-action') || '').trim();
                            if (action !== 'delete-key') return;
                            e.stopPropagation();
                            e.preventDefault();
                            const rowHost = trigger.closest?.('[data-mofo-key]');
                            const key = String(
                                trigger.getAttribute('data-mofo-key')
                                || trigger.getAttribute('data-mofo-target-key')
                                || rowHost?.getAttribute?.('data-mofo-key')
                                || ''
                            ).trim();
                            if (!key) return;
                            const currentState = (item.state && typeof item.state === 'object' && !Array.isArray(item.state))
                                ? JSON.parse(JSON.stringify(item.state))
                                : {};
                            if (!Object.prototype.hasOwnProperty.call(currentState, key)) return;
                            const deleteMode = String(trigger.getAttribute('data-mofo-delete-mode') || 'auto').trim().toLowerCase();
                            const explicitGroup = String(
                                trigger.getAttribute('data-mofo-group')
                                || trigger.getAttribute('data-mofo-prefix')
                                || ''
                            ).trim();
                            const groupToken = explicitGroup;
                            const shouldDeleteGroup = (
                                deleteMode === 'group'
                                || (deleteMode === 'auto' && !!explicitGroup)
                            );

                            if (shouldDeleteGroup) {
                                const prefixes = [];
                                if (groupToken) {
                                    prefixes.push(`${groupToken}_`, groupToken);
                                } else {
                                    prefixes.push(key);
                                }
                                Object.keys(currentState).forEach((stateKey) => {
                                    if (prefixes.some(prefix => stateKey === prefix || stateKey.startsWith(prefix))) {
                                        delete currentState[stateKey];
                                    }
                                });
                            } else {
                                delete currentState[key];
                            }
                            persistMofoState(currentState);
                            rerenderRuntimeView();
                        });
                        root.addEventListener('pointerdown', closeByOutside, true);
                        root.addEventListener('mousedown', closeByOutside, true);
                        root.addEventListener('touchstart', closeByOutside, { passive: true, capture: true });
                        backdrop?.addEventListener('click', closeByOutside);
                        hostDoc.addEventListener('pointerdown', closeByDocOutside, { capture: true, signal: positionController.signal });
                        hostDoc.addEventListener('mousedown', closeByDocOutside, { capture: true, signal: positionController.signal });
                        hostDoc.addEventListener('touchstart', closeByDocOutside, { passive: true, capture: true, signal: positionController.signal });
                        (hostDoc.body || hostDoc.documentElement).appendChild(root);
                        positionPop();
                    };

                    const getEditingMofo = () => mofoItems.find(item => String(item.id) === String(mofoEditingId)) || null;
                    const closeMofoEditor = () => {
                        mofoEditorMode = 'list';
                        mofoEditingId = '';
                        mofoEditorReturnMode = 'list';
                    };

                    const readMofoEditorDraft = () => {
                        const nameInput = menu.querySelector('#mofo-editor-name');
                        const tagInput = menu.querySelector('#mofo-editor-tag');
                        const beautifyInput = menu.querySelector('#mofo-editor-beautify-template');
                        const initialInput = menu.querySelector('#mofo-editor-initial');
                        const promptInput = menu.querySelector('#mofo-editor-prompt');
                        const inlineEnabledInput = menu.querySelector('#mofo-editor-inline-enabled');
                        const beautifyTemplate = splitMofoBeautifyTemplate(beautifyInput?.value || '');
                        const inlineRenderEnabled = !!inlineEnabledInput?.checked;

                        return {
                            name: String(nameInput?.value || '').trim(),
                            tagName: String(tagInput?.value || '').trim(),
                            cssText: beautifyTemplate.cssText,
                            htmlTemplate: beautifyTemplate.htmlTemplate,
                            initialStateRaw: String(initialInput?.value || ''),
                            promptTemplate: String(promptInput?.value || ''),
                            inlineRenderEnabled,
                            bubbleRenderEnabled: !inlineRenderEnabled
                        };
                    };
                    const getCanonicalJson = (value) => {
                        try {
                            return JSON.stringify(value ?? {});
                        } catch (e) {
                            return '';
                        }
                    };
                    const parseInitialDraftToState = (rawText = '') => {
                        const text = String(rawText ?? '');
                        try {
                            if (typeof mofoData?._parseStatePayload === 'function') {
                                const parsed = mofoData._parseStatePayload(text, {});
                                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
                                return {};
                            }
                        } catch (e) {}
                        const trimmed = text.trim();
                        if (!trimmed) return {};
                        try {
                            const parsed = JSON.parse(trimmed);
                            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
                        } catch (e) {}
                        return {};
                    };
                    const isInitialDraftChanged = (currentItem, draft) => {
                        if (!currentItem || !draft || !Object.prototype.hasOwnProperty.call(draft, 'initialStateRaw')) {
                            return false;
                        }
                        const currentInitial = (currentItem.initialState && typeof currentItem.initialState === 'object' && !Array.isArray(currentItem.initialState))
                            ? currentItem.initialState
                            : {};
                        const nextInitial = parseInitialDraftToState(draft.initialStateRaw);
                        return getCanonicalJson(currentInitial) !== getCanonicalJson(nextInitial);
                    };
                    const isHtmlTemplateDraftChanged = (currentItem, draft) => {
                        if (!currentItem || !draft || !Object.prototype.hasOwnProperty.call(draft, 'htmlTemplate')) {
                            return false;
                        }
                        const currentTemplate = String(currentItem.htmlTemplate ?? currentItem.templateHtml ?? currentItem['html模板'] ?? '');
                        return currentTemplate !== String(draft.htmlTemplate ?? '');
                    };

                    const renderMofoPane = () => {
                        const mofoPageRoot = menu.querySelector('#mofo-page-root');
                        if (!mofoPageRoot) return;

                        if (mofoEditorMode === 'create') {
                            mofoPageRoot.innerHTML = buildMofoEditorHtml(null);
                        } else if (mofoEditorMode === 'detail') {
                            const current = getEditingMofo();
                            if (!current) {
                                closeMofoEditor();
                                mofoPageRoot.innerHTML = buildMofoPageHtml();
                            } else {
                                mofoPageRoot.innerHTML = buildMofoDetailHtml(current);
                            }
                        } else if (mofoEditorMode === 'edit') {
                            const current = getEditingMofo();
                            if (!current) {
                                closeMofoEditor();
                                mofoPageRoot.innerHTML = buildMofoPageHtml();
                            } else {
                                mofoPageRoot.innerHTML = buildMofoEditorHtml(current);
                            }
                        } else {
                            mofoPageRoot.innerHTML = buildMofoPageHtml();
                        }

                        bindMofoEvents();
                        positionMenuCentered();
                    };

                    const rerenderMofoPane = ({ keepEditor = true } = {}) => {
                        mofoItems = (typeof mofoData?.getItems === 'function') ? mofoData.getItems() : [];
                        if (mofoItems.length === 0) activeMofoId = '';
                        if (!keepEditor) {
                            closeMofoEditor();
                        } else if ((mofoEditorMode === 'edit' || mofoEditorMode === 'detail') && !getEditingMofo()) {
                            closeMofoEditor();
                        }
                        renderMofoPane();
                    };

                    const bindWechatEvents = () => {
                        const emptyBtn = menu.querySelector('#open-phone-empty-btn');
                        emptyBtn?.addEventListener('click', (ev) => {
                            ev.stopPropagation();
                            ev.preventDefault();
                            closeMenuSafely();
                            const phoneIcon = document.getElementById('phoneDrawerIcon');
                            if (phoneIcon) {
                                phoneIcon.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                            }
                        });

                        menu.querySelectorAll('.inline-reply-menu-item[data-name]').forEach(el => {
                            el.addEventListener('click', (ev) => {
                                ev.stopPropagation();
                                ev.preventDefault();
                                const name = String(el.dataset.name || '').trim();
                                if (!name) return;
                                const chatTypeLine = el.dataset.chatType === 'group' ? 'type:group\n' : '';
                                const currentDateTime = formatWechatInlineReplyDateTime();
                                const wechatUserName = getInlineReplyWechatUserName();
                                const tagPrefix = `\n<wechat><!--\n---${wechatUserName}---\n接收人：${name}\n${chatTypeLine}date:${currentDateTime}\n`;
                                const tagStr = `${tagPrefix}\n--></wechat>\n`;
                                const cursorPos = tagPrefix.length;
                                insertTextToSendTextarea(tagStr, cursorPos);
                                closeMenuSafely();
                            });
                        });
                    };

                    const bindSmsEvents = () => {
                        menu.querySelectorAll('.phone-inline-reply-sms-item[data-sms-name]').forEach(el => {
                            el.addEventListener('click', (ev) => {
                                ev.stopPropagation();
                                ev.preventDefault();
                                const name = String(el.dataset.smsName || '').trim();
                                if (!name) return;
                                const tagPrefix = `\n<短信>\n[${name}]\n内容：`;
                                const tagStr = `${tagPrefix}\n发送时间：${formatSmsInlineReplyDateTime()}\n\n</短信>\n`;
                                insertTextToSendTextarea(tagStr, tagPrefix.length);
                                closeMenuSafely();
                            });
                        });
                    };

                    const bindMofoEvents = () => {
                        if (menu.querySelector('#mofo-detail-page')) {
                            menu.querySelector('#mofo-detail-back-btn')?.addEventListener('click', (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                mofoEditorMode = 'list';
                                mofoEditingId = '';
                                mofoEditorReturnMode = 'list';
                                renderMofoPane();
                            });
                            menu.querySelector('#mofo-detail-edit-btn')?.addEventListener('click', (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (!mofoEditingId) return;
                                mofoEditorMode = 'edit';
                                mofoEditorReturnMode = 'detail';
                                renderMofoPane();
                            });
                            menu.querySelector('#mofo-detail-clear-session-btn')?.addEventListener('click', (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                const current = getEditingMofo();
                                if (!current) return;
                                const ok = confirm(`清理魔坊「${current.name}」在当前会话的数据？\n条目会保留。`);
                                if (!ok) return;
                                mofoData.clearItemSessionData(current.id);
                                rerenderMofoPane({ keepEditor: true });
                            });
                            menu.querySelector('#mofo-detail-delete-global-btn')?.addEventListener('click', (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                const current = getEditingMofo();
                                if (!current) return;
                                const ok = confirm(`全局删除魔坊「${current.name}」？\n会删除条目定义，并清理各会话里的对应运行态数据。`);
                                if (!ok) return;
                                mofoData.removeItem(current.id);
                                refreshMofoInlineMessages();
                                rerenderMofoPane({ keepEditor: false });
                            });
                            return;
                        }

                        if (menu.querySelector('.mofo-editor-inline')) {
                            const backToPrev = (ev) => {
                                ev?.stopPropagation?.();
                                ev?.preventDefault?.();
                                if (mofoEditorReturnMode === 'detail' && getEditingMofo()) {
                                    mofoEditorMode = 'detail';
                                } else {
                                    mofoEditorMode = 'list';
                                    mofoEditingId = '';
                                }
                                mofoEditorReturnMode = 'list';
                                renderMofoPane();
                            };

                            menu.querySelector('.mofo-editor-back-btn')?.addEventListener('click', backToPrev);
                            menu.querySelector('#mofo-editor-cancel-btn')?.addEventListener('click', backToPrev);
                            menu.querySelector('#mofo-editor-save-btn')?.addEventListener('click', () => {
                                const draft = readMofoEditorDraft();
                                if (!draft.name) {
                                    alert('名称不能为空');
                                    return;
                                }
                                try {
                                    if (mofoEditorMode === 'edit') {
                                        const targetId = String(mofoEditingId || '').trim();
                                        if (!targetId) return;
                                        const currentItem = getEditingMofo();
                                        if (!isInitialDraftChanged(currentItem, draft)) {
                                            delete draft.initialStateRaw;
                                        }
                                        if (!isHtmlTemplateDraftChanged(currentItem, draft)) {
                                            delete draft.htmlTemplate;
                                        }
                                        mofoData.updateItem(targetId, draft);
                                        activeMofoId = targetId;
                                        mofoEditorMode = mofoEditorReturnMode === 'detail' ? 'detail' : 'list';
                                        mofoEditorReturnMode = 'list';
                                    } else {
                                        const created = mofoData.createItem(draft);
                                        activeMofoId = created?.id || activeMofoId;
                                        mofoEditorMode = 'list';
                                        mofoEditingId = '';
                                        mofoEditorReturnMode = 'list';
                                    }
                                    refreshMofoInlineMessages();
                                    syncMofoBubbleFromLatestMessage()
                                        .catch(e => console.warn('Mofo bubble mode sync error:', e));
                                    rerenderMofoPane({ keepEditor: true });
                                } catch (err) {
                                    alert(err?.message || '保存失败');
                                }
                            });
                            return;
                        }

                        menu.querySelectorAll('.mofo-entry[data-mofo-id]').forEach(entry => {
                            entry.addEventListener('click', () => {
                                const id = String(entry.getAttribute('data-mofo-id') || '').trim();
                                if (!id) return;
                                const current = getMofoById(id);
                                if (!current) return;
                                closeMenuSafely();
                                openMofoStandalonePreview(current);
                            });
                        });
                        menu.querySelectorAll('.mofo-offline-toggle[data-mofo-id]').forEach(input => {
                            input.addEventListener('click', (e) => e.stopPropagation());
                            input.addEventListener('change', (e) => {
                                e.stopPropagation();
                                const id = String(input.getAttribute('data-mofo-id') || '').trim();
                                if (!id) return;
                                mofoData.updateItem(id, { offlinePromptEnabled: !!input.checked });
                                rerenderMofoPane();
                            });
                        });
                        menu.querySelectorAll('.mofo-update-mode-toggle[data-mofo-id]').forEach(input => {
                            input.addEventListener('click', (e) => e.stopPropagation());
                            input.addEventListener('change', (e) => {
                                e.stopPropagation();
                                const id = String(input.getAttribute('data-mofo-id') || '').trim();
                                if (!id) return;
                                mofoData.updateItem(id, { updateMode: input.checked ? 'append' : 'replace' });
                                rerenderMofoPane();
                            });
                        });
                        menu.querySelectorAll('.mofo-entry-toggle').forEach(label => {
                            label.addEventListener('click', (e) => e.stopPropagation());
                        });

                        menu.querySelector('#mofo-refresh-btn')?.addEventListener('click', () => {
                            rerenderMofoPane();
                        });

                        menu.querySelector('#mofo-create-btn')?.addEventListener('click', () => {
                            mofoEditorMode = 'create';
                            mofoEditingId = '';
                            mofoEditorReturnMode = 'list';
                            renderMofoPane();
                        });
                        menu.querySelectorAll('.mofo-inline-action-btn[data-mofo-action][data-mofo-id]').forEach(btn => {
                            btn.addEventListener('click', (e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                const action = String(btn.getAttribute('data-mofo-action') || '').trim();
                                const id = String(btn.getAttribute('data-mofo-id') || '').trim();
                                if (!action || !id) return;

                                const current = getMofoById(id);
                                if (!current) return;
                                activeMofoId = id;

                                if (action === 'edit') {
                                    mofoEditorMode = 'edit';
                                    mofoEditingId = id;
                                    mofoEditorReturnMode = 'list';
                                    renderMofoPane();
                                    return;
                                }

                                if (action === 'clear-session') {
                                    const ok = confirm(`清理魔坊「${current.name}」在当前会话的数据？\n条目会保留。`);
                                    if (!ok) return;
                                    mofoData.clearItemSessionData(id);
                                    rerenderMofoPane();
                                    return;
                                }

                                if (action === 'delete-global' || action === 'delete') {
                                    const ok = confirm(`全局删除魔坊「${current.name}」？\n会删除条目定义，并清理各会话里的对应运行态数据。`);
                                    if (!ok) return;
                                    mofoData.removeItem(id);
                                    refreshMofoInlineMessages();
                                    rerenderMofoPane();
                                    return;
                                }

                            });
                        });
                    };

                    const switchTab = (tabName = 'wechat') => {
                        menu.querySelectorAll('.inline-reply-tab-btn[data-tab-target]').forEach(btn => {
                            btn.classList.toggle('is-active', btn.dataset.tabTarget === tabName);
                        });
                        menu.querySelectorAll('.inline-reply-page[data-tab-page]').forEach(page => {
                            page.classList.toggle('is-active', page.dataset.tabPage === tabName);
                        });
                        positionMenuCentered();
                    };

                    menu.querySelectorAll('.inline-reply-tab-btn[data-tab-target]').forEach(btn => {
                        btn.addEventListener('click', (ev) => {
                            ev.stopPropagation();
                            ev.preventDefault();
                            switchTab(String(btn.dataset.tabTarget || 'wechat'));
                        });
                    });

                    bindWechatEvents();
                    bindSmsEvents();
                    rerenderMofoPane({ keepEditor: false });
                    switchTab('wechat');

                    // 🔥 核心修复3：解决移动端 300ms 点击延迟导致的“幽灵秒关”问题
                    setTimeout(() => {
                        const closeMenu = (ev) => {
                            if (!menu.contains(ev.target)) {
                                closeMenuSafely();
                                document.removeEventListener('mousedown', closeMenu);
                                document.removeEventListener('touchstart', closeMenu);
                            }
                        };
                        document.addEventListener('mousedown', closeMenu);
                        document.addEventListener('touchstart', closeMenu, { passive: true });
                    }, 50);

                } catch (e) {
                    console.error('📱 [手机插件] 快捷回复执行异常:', e);
                }
            };

            // 输入框聚焦时，普通 click 会等键盘收起和 QR 折叠后才触发，首击可能丢失。
            // touchstart 阶段阻止默认失焦，touchend 直接执行；300ms 防抖会拦住 WebView 补发的 click。
            let inlineReplyTouchStarted = false;
            btn.addEventListener('click', handleAction);
            btn.addEventListener('touchstart', (e) => {
                inlineReplyTouchStarted = true;
                e.preventDefault();
                e.stopPropagation();
            }, { passive: false });
            btn.addEventListener('touchend', (e) => {
                if (!inlineReplyTouchStarted) return;
                inlineReplyTouchStarted = false;
                handleAction(e);
            }, { passive: false });
            btn.addEventListener('touchcancel', () => {
                inlineReplyTouchStarted = false;
            });

            let wrapper = document.createElement('div');
            wrapper.id = qrScriptContainerId;
            wrapper.className = 'st-phone-inline-reply-wrapper qr--buttons qr--color';
            wrapper.dataset.stPhoneInlineReply = 'true';
            wrapper.classList.toggle('st-phone-inline-reply-qr-managed', shouldHideInlineReplyForQr);
            btn.classList.toggle('st-phone-inline-reply-qr-managed', shouldHideInlineReplyForQr);
            wrapper.dataset.stPhoneQrProxyBound = 'true';
            wrapper.addEventListener('click', (event) => {
                if (event.target?.closest?.(`#${btnId}`)) return;
                event.preventDefault();
                event.stopPropagation();
                wrapper.querySelector(`#${btnId}`)?.click?.();
            });
            if (!isQrAssistantEnabled) {
                wrapper.classList.remove('qrq-hidden-by-plugin');
            }
            wrapper.style.setProperty('--qr--color', 'rgba(0,0,0,0)');
            wrapper.appendChild(btn);

            const rocketButton = document.getElementById('quick-reply-rocket-button');
            if (rocketButton && rocketButton.parentElement === host) {
                rocketButton.insertAdjacentElement('afterend', wrapper);
            } else {
                host.prepend(wrapper); // 插入到可见容器最左侧
            }
            if (hasQrAssistantApi) {
                applyQrWhitelist();
            }
        };

        setInterval(inject, 1000);
        inject();
    }

    // 创建顶部面板按钮
    function createTopPanel() {
        const extensionsMenu = document.getElementById('extensionsMenu');
        const topSettingsHolder = document.getElementById('top-settings-holder');
        const toolPanelHost = extensionsMenu || topSettingsHolder;
        if (!toolPanelHost) {
            console.error('❌ 找不到手机入口挂载点');
            return;
        }

        const oldPanel = document.getElementById('phone-panel-holder');
        if (oldPanel) oldPanel.remove();
        const oldTrigger = document.getElementById('phoneDrawerToolEntry');
        if (oldTrigger) oldTrigger.remove();

        const isEnabled = settings?.enabled ?? true;
        const iconStyle = isEnabled ? '' : 'opacity: 0.4; filter: grayscale(1);';
        const statusText = isEnabled ? '已启用' : '已禁用';

        const triggerHTML = extensionsMenu ? `
            <div id="phoneDrawerToolEntry" class="extension_container interactable" tabindex="0">
                <div id="phoneDrawerToolRow" class="list-group-item flex-container flexGap5 interactable"
                     tabindex="0"
                     role="listitem"
                     title="柚月の手机 (${statusText})">
                    <div id="phoneDrawerIcon" class="fa-fw fa-solid fa-mobile-screen-button extensionsMenuExtensionButton"
                         style="position:relative; ${iconStyle}"
                         tabindex="0"
                         role="button">
                        <span id="phone-badge" class="badge-notification" style="display:none; position:absolute; top:-4px; right:-6px;"></span>
                    </div>
                    <span>柚月の手机</span>
                </div>
            </div>
        ` : `
            <div id="phoneDrawerToolEntry" class="extension_container interactable" tabindex="0" role="button"
                 title="柚月の手机 (${statusText})"
                 style="position:relative; display:flex; align-items:center; justify-content:center; min-width:38px; min-height:38px;">
                <div id="phoneDrawerIcon" class="fa-fw fa-solid fa-mobile-screen-button"
                     style="position:relative; display:flex; align-items:center; justify-content:center; width:100%; height:100%; ${iconStyle}"
                     tabindex="0"
                     role="button">
                    <span id="phone-badge" class="badge-notification" style="display:none; position:absolute; top:1px; right:1px;"></span>
                </div>
            </div>
        `;

        // 🔥 面板本体单独挂到根层，避免工具面板 transform 影响 fixed 抽屉定位
        const panelHTML = `
            <div id="phone-panel-holder" class="drawer" style="background:transparent!important; box-shadow:none!important; backdrop-filter:none!important; -webkit-backdrop-filter:none!important; border:none!important;">
                <div id="phone-panel" class="phone-panel-hidden" style="display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important; position:absolute !important; width:0 !important; height:0 !important; overflow:hidden !important;">
                    <div id="phone-panel-header" class="fa-solid fa-grip drag-grabber" style="display:none !important;"></div>
                    <div id="phone-panel-content">
                    </div>
                </div>
            </div>
        `;

        toolPanelHost.insertAdjacentHTML('afterbegin', triggerHTML);
        (document.body || topSettingsHolder).insertAdjacentHTML('beforeend', panelHTML);

        const drawerEntry = document.getElementById('phoneDrawerToolEntry');
        const drawerIcon = document.getElementById('phoneDrawerIcon');
        const drawerPanel = document.getElementById('phone-panel');
        const triggerTarget = drawerEntry || drawerIcon;

        if (drawerPanel) void bindTauriTavernPhoneLayout(drawerPanel);
        applyPhonePanelDesktopPosition();
        bindPhonePanelDesktopDockDrag(drawerPanel);

        // 🔥 新增：长按控制全局主开关逻辑
        if (triggerTarget && drawerIcon && drawerPanel) {
            let pressTimer;
            let isLongPress = false;
            let suppressNextClickUntil = 0;

            const openOrNotifyPhone = () => {
                if (isPhoneFeatureEnabled()) {
                    if (!drawerPanel.classList.contains('phone-panel-open') && !checkBetaLock()) return;
                    toggleDrawer(drawerIcon, drawerPanel);
                } else {
                    showUnifiedPhoneNotification('提示', '手机已休眠，请长按图标开启', '⚠️');
                }
            };

            const startPress = (e) => {
                isLongPress = false;
                // 800毫秒判定为长按
                pressTimer = setTimeout(async () => {
                    isLongPress = true;
                    settings = getRuntimeSettings() || { enabled: true };
                    // 切换全局主开关
                    settings.enabled = !settings.enabled;
                    await storage.saveSettings(settings);

                    // 视觉反馈：图标变灰/点亮
                    drawerIcon.style.cssText = settings.enabled ? '' : 'opacity: 0.4; filter: grayscale(1);';
                    drawerIcon.title = settings.enabled ? '柚月の手机 (已启用)' : '柚月の手机 (已休眠)';

                    // 手机震动反馈
                    if (navigator.vibrate) navigator.vibrate(50);

                    // 弹窗提示（统一为手机通知样式）
                    if (settings.enabled) {
                        showUnifiedPhoneNotification('系统提示', '手机已启用 (短按打开)', '✅');
                    } else {
                        showUnifiedPhoneNotification('系统提示', '手机已休眠 (不发提示词，保留音乐功能)', '⚠️');
                    }

                    // 如果手机正开着，强制关闭它
                    if (!settings.enabled && drawerPanel.classList.contains('phone-panel-open')) {
                        toggleDrawer(drawerIcon, drawerPanel);
                    }
                }, 800);
            };

            const endPress = (e) => {
                clearTimeout(pressTimer);
                // 如果是短按，且是鼠标抬起或手指抬起事件
                if (!isLongPress && (e.type === 'mouseup' || e.type === 'touchend')) {
                    e.preventDefault();
                    suppressNextClickUntil = Date.now() + 350;
                    openOrNotifyPhone();
                }
            };

            const cancelPress = () => clearTimeout(pressTimer);

            const onClick = (e) => {
                if (Date.now() < suppressNextClickUntil) return;
                e.preventDefault();
                openOrNotifyPhone();
            };

            const onKeyDown = (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                openOrNotifyPhone();
            };

            // 绑定鼠标和触摸事件
            triggerTarget.addEventListener('mousedown', startPress);
            triggerTarget.addEventListener('touchstart', startPress, { passive: true });
            triggerTarget.addEventListener('mouseup', endPress);
            triggerTarget.addEventListener('click', onClick);
            triggerTarget.addEventListener('mouseleave', cancelPress);
            triggerTarget.addEventListener('touchend', endPress);
            triggerTarget.addEventListener('touchcancel', cancelPress);
            triggerTarget.addEventListener('contextmenu', (e) => e.preventDefault()); // 禁用右键防止弹菜单
            triggerTarget.addEventListener('keydown', onKeyDown);
        }
    }

    async function activatePhoneFromFloatingEntry() {
        const drawerIcon = document.getElementById('phoneDrawerIcon');
        const drawerPanel = document.getElementById('phone-panel');
        if (!drawerIcon || !drawerPanel) {
            showUnifiedPhoneNotification('提示', '手机入口尚未初始化，请稍后重试', '⚠️');
            return;
        }
        if (!isPhoneFeatureEnabled()) {
            showUnifiedPhoneNotification('提示', '手机已休眠，请从魔法棒长按开启', '⚠️');
            return;
        }
        if (!drawerPanel.classList.contains('phone-panel-open') && !checkBetaLock()) return;
        await toggleDrawer(drawerIcon, drawerPanel);
    }

    async function ensureStoryImageAlbumApp() {
        await loadUIModules();
        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (!window.VirtualPhone.imageManager) {
            window.VirtualPhone.imageManager = new ImageUploadManager(storage);
        }
        const module = await import(`./apps/album/album-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_ALBUM_MODULE_REVISION}`);
        if (!window.VirtualPhone.albumApp) {
            window.VirtualPhone.albumApp = new module.AlbumApp(phoneShell, storage);
        }
        return window.VirtualPhone.albumApp.attachRuntime?.(phoneShell, storage)
            || window.VirtualPhone.albumApp;
    }

    async function activateStoryImageBrowserFromFloatingEntry() {
        if (!isPhoneFeatureEnabled()) {
            showUnifiedPhoneNotification('提示', '手机已休眠，请从魔法棒长按开启', '⚠️');
            return;
        }
        if (!checkBetaLock()) return;

        try {
            await ensureGlobalPhoneCSS();
            const albumApp = await ensureStoryImageAlbumApp();
            albumApp.openStoryImageBrowser();
        } catch (error) {
            console.error('❌ 打开正文生图悬浮卡片失败:', error);
            showUnifiedPhoneNotification('正文生图', '悬浮卡片加载失败，请稍后重试', '❌');
        }
    }

    function syncPhoneFloatingEntry() {
        if (!storage) return;
        if (!phoneFloatingEntry) {
            phoneFloatingEntry = new PhoneFloatingEntry({
                storage,
                baseUrl: ST_PHONE_BASE_URL,
                onActivate: activatePhoneFromFloatingEntry,
                onDoubleActivate: activateStoryImageBrowserFromFloatingEntry,
                onBeforeActivate: () => blurExternalEditableBeforePhoneOpen(document.getElementById('phone-panel')),
                isPanelOpen: () => document.getElementById('phone-panel')?.classList?.contains('phone-panel-open') === true
            });
        }
        phoneFloatingEntry.sync();
    }

    function blurExternalEditableBeforePhoneOpen(panel = null) {
        const activeElement = document.activeElement;
        if (!(activeElement instanceof HTMLElement)) return false;
        if (panel?.contains?.(activeElement)) return false;

        const isEditable = activeElement.matches?.('input, textarea, select')
            || activeElement.isContentEditable;
        if (!isEditable) return false;

        activeElement.blur?.();
        return document.activeElement !== activeElement;
    }

    // 切换抽屉
    async function toggleDrawer(icon, panel) {
        const isOpen = panel.classList.contains('phone-panel-open');

        if (isOpen) {
            // 关闭
            stopPhonePanelViewportWatchdog();
            panel.classList.remove('phone-panel-open');
            panel.classList.remove('phone-keyboard-open');
            panel.classList.add('phone-panel-hidden');
            // 🔥 关闭时添加强力隐藏样式
            panel.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important; position:absolute !important; width:0 !important; height:0 !important; overflow:hidden !important;';
            window.dispatchEvent(new CustomEvent('phone:panelVisibility', { detail: { open: false } }));
        } else {
            blurExternalEditableBeforePhoneOpen(panel);
            await ensureGlobalPhoneCSS();
            initColors();

            // 只在第一次打开时创建手机界面
            const content = document.getElementById('phone-panel-content');
            const isFirstLoad = content && !content.querySelector('.phone-in-panel');

            if (isFirstLoad) {
                // 先解除彻底隐藏，让加载过渡稳定占位；完整手机 DOM 准备好后再执行弹出动画。
                panel.classList.remove('phone-panel-hidden');
                panel.style.cssText = '';
                content.innerHTML = '<div style="color:var(--phone-global-text); text-align:center; padding:50px; font-size: 15px; font-weight: bold;"><i class="fa-solid fa-spinner fa-spin"></i> 手机系统启动中...</div>';
                await createPhoneInPanel();
            }

            // 手机 DOM 已准备好后再正式弹出，避免首次加载时白块和错位。
            openPhonePanelWithOutsideClose(panel, icon);
            window.dispatchEvent(new CustomEvent('phone:panelVisibility', { detail: { open: true } }));

            // 🔥 展开手机时，如果刚好停留在微信某聊天界面，立刻刷新消除红点
            if (currentApp === 'wechat' && window.VirtualPhone?.wechatApp) {
                setTimeout(() => {
                    const isCallOverlayVisible = !!document.querySelector('#phone-panel .phone-view-current .call-fullscreen');
                    if (isCallOverlayVisible) return;
                    const wechatApp = window.VirtualPhone.wechatApp;
                    wechatApp.render();
                    wechatApp.resumeAfterPanelOpen?.();
                }, 50);
            }
        }
    }

    function openPhonePanelWithOutsideClose(panel, icon) {
        if (!panel || !icon) return;

        blurExternalEditableBeforePhoneOpen(panel);
        bindPhonePanelDesktopDockDrag(panel);
        panel.classList.add('phone-panel-open');
        panel.classList.remove('phone-panel-hidden');
        panel.style.cssText = '';
        panel.classList.add('drawer-content', 'fillRight', 'openDrawer');
        updatePhonePanelViewportHeight({ force: true });
        // Measure only after the hidden rules are gone; display:none reports a zero-sized phone body.
        applyPhonePanelDesktopPosition();
        schedulePhonePanelViewportUpdate();
        startPhonePanelViewportWatchdog(1200);
        phoneShell?.updateStatusBarTime?.();

        // 自动唤起来电/转线上时也必须补上外部点击关闭监听
        panel.removeEventListener('click', handlePanelClick);
        panel.addEventListener('click', handlePanelClick);
    }

    // 🔥 处理面板点击事件：点击手机外部关闭手机
    function handlePanelClick(e) {
        if (isDesktopPhonePanelDragEnabled()) {
            return;
        }

        // 【核心修复】：使用 e.composedPath() 获取真实点击路径。
        // 防止微信局部刷新导致旧 DOM 被销毁时被误判为“点击了外部”
        const path = e.composedPath();
        const clickedInsidePhone = path.some(el =>
            el.classList && (el.classList.contains('phone-in-panel') || el.classList.contains('phone-body-panel'))
        );

        // 如果点击的是手机本体内部，不关闭
        if (clickedInsidePhone) {
            return;
        }

        // 点击外部，关闭手机
        const drawerIcon = document.getElementById('phoneDrawerIcon');
        const drawerPanel = document.getElementById('phone-panel');
        if (drawerIcon && drawerPanel) {
            drawerPanel.removeEventListener('click', handlePanelClick);
            toggleDrawer(drawerIcon, drawerPanel);
        }
    }

    // 🔥 在面板中创建手机（按需加载 UI 模块）
    async function createPhoneInPanel() {
        const container = document.getElementById('phone-panel-content');
        if (!container) return;

        await ensureGlobalPhoneCSS();
        initColors();

        // 🔥 按需加载 UI 模块 + TimeManager + PromptManager（并行加载）
        await Promise.all([
            loadUIModules(),
            loadTimeManager(),
            loadPromptManager()
        ]);

        container.innerHTML = '';

        phoneShell = new PhoneShell();
        phoneShell.createInPanel(container);
        // 离线领取可能早于面板创建。保留微信实例和已领取的数据，绑定当前面板。
        if (window.VirtualPhone?.wechatApp) {
            window.VirtualPhone.wechatApp.phoneShell = phoneShell;
        }

        // 🔥 关键修改：在这里立即赋值
        homeScreen = new HomeScreen(phoneShell, currentApps);
        if (!window.VirtualPhone) window.VirtualPhone = {};
        window.VirtualPhone.home = homeScreen; // 确保全局对象能立即访问到 homeScreen

        // 🔥 确保 imageManager 在渲染前已创建
        if (!window.VirtualPhone.imageManager) {
            window.VirtualPhone.imageManager = new ImageUploadManager(storage);
        }

        homeScreen.render();
    }

    // 更新通知红点
    function updateNotificationBadge(count) {
        totalNotifications = count;
        const badge = document.getElementById('phone-badge');
        if (!badge) return;

        if (count > 0 && isPhoneFeatureEnabled()) {
            badge.style.display = 'block';
            badge.textContent = count > 99 ? '99+' : count;
        } else {
            badge.style.display = 'none';
            badge.textContent = '';
        }
    }

    // 🎵 解析 <Music> 卡片内容 (增强防呆版)
    function parseMusicCard(content) {
        const safe = String(content || '').replace(/｜/g, '|');
        const fieldNames = ['Char', 'Meta', 'Stats', 'Thought', 'Modules', 'Replies', 'Media', 'Likes'];
        const normalizedFieldNames = new Set(fieldNames.map(name => name.toLowerCase()));

        const get = (tag) => {
            // 🔥 使用全局匹配 /gi，兼容字段名两侧空格
            const regex = new RegExp(`\\[\\s*${tag}\\s*\\|([^\\]]+)\\]`, 'gi');
            const matches = [...safe.matchAll(regex)];
            if (matches.length === 0) return [];

            const results = [];
            const lastMatch = matches[matches.length - 1];
            const parts = String(lastMatch?.[1] || '').split('|').map(s => s.trim());
            results.push(...parts);
            return results;
        };

        const getReplies = () => {
            const regex = /\[\s*Replies\s*\|([^\]]+)\]/gi;
            const matches = [...safe.matchAll(regex)];
            if (matches.length === 0) return [];

            const normalized = [];
            const lastMatch = matches[matches.length - 1];
            const raw = String(lastMatch?.[1] || '').trim();
            if (!raw) return normalized;

            // 支持这两种写法：
            // 1) name|@handle|text|name|@handle|text
            // 2) name|@handle|text；name|@handle|text
            const chunks = raw
                .split(/[；;](?=[^|;\n\r]+\|@?[^|;\n\r]+\|)/g)
                .map(s => s.trim())
                .filter(Boolean);

            chunks.forEach(chunk => {
                const parts = chunk.split('|').map(s => s.trim());
                // 直接将分割后的扁平数组推入，交给 music-view.js 的 triplets 标准解析
                if (parts.length > 0) normalized.push(...parts);
            });
            return normalized;
        };

        const parsed = {
            char: get('Char'),
            meta: get('Meta'),
            stats: get('Stats'),
            thought: get('Thought'),
            modules: get('Modules'),
            replies: getReplies(),
            media: get('Media'),
            likes: get('Likes')
        };

        // 兼容 AI 偶尔漏掉字段名的旧式七行格式。严格要求七个独立方括号行，
        // 避免将正文中的普通 [图片]、[红包] 等内容误识别成音乐卡片。
        const positionalLines = [...safe.matchAll(/^\s*\[([^\]\r\n]+)\]\s*$/gm)]
            .map(match => String(match[1] || '').split('|').map(part => part.trim()));
        if (positionalLines.length !== 7) return parsed;
        const isFullyUnlabeledLegacy = positionalLines.every(line => {
            const firstPart = String(line[0] || '').toLowerCase();
            return !normalizedFieldNames.has(firstPart);
        });

        const positionalFields = [
            ['char', 'Char'],
            ['meta', 'Meta'],
            ['stats', 'Stats'],
            ['thought', 'Thought'],
            ['replies', 'Replies'],
            ['media', 'Media'],
            ['likes', 'Likes']
        ];

        positionalFields.forEach(([key, expectedField], index) => {
            if (parsed[key].length > 0) return;

            const line = positionalLines[index] || [];
            const firstPart = String(line[0] || '').toLowerCase();
            const hasFieldPrefix = normalizedFieldNames.has(firstPart);
            if (hasFieldPrefix && firstPart !== expectedField.toLowerCase()) return;

            let values = (hasFieldPrefix ? line.slice(1) : line).filter(Boolean);
            if (!hasFieldPrefix && key === 'char' && values.length > 2) {
                const handle = values.slice(1).find(value => value.startsWith('@'));
                values = [values[0], handle || values[1]].filter(Boolean);
            }
            if (isFullyUnlabeledLegacy && key === 'media' && values.length >= 2) {
                const songFirst = [];
                for (let i = 0; i + 1 < values.length; i += 2) {
                    songFirst.push(values[i + 1], values[i]);
                }
                values = songFirst;
            }

            parsed[key] = values;
        });

        return parsed;
    }

    function parsePhoneCommands(text) {
        if (!text || !isPhoneFeatureEnabled()) return [];
        const commands = [];
        let match;
        LEGACY_PHONE_TAG.lastIndex = 0;

        while ((match = LEGACY_PHONE_TAG.exec(text)) !== null) {
            try {
                const jsonStr = match[1].trim();
                // 🔥 跳过空内容
                if (!jsonStr) {
                    continue;
                }
                const command = JSON.parse(jsonStr);
                commands.push(command);
            } catch (e) {
                console.warn('⚠️ 旧版Phone标签解析失败（已忽略）:', e.message);
            }
        }
        return commands;
    }

    // 在全局 API 空闲时再执行任务，避免与其他请求抢占
    function runTaskWhenApiIdle(task, options = {}) {
        const retryDelay = Math.max(300, parseInt(options.retryDelay, 10) || 1200);

        const tryRun = async () => {
            const apiManager = window.VirtualPhone?.apiManager;
            const isBusy = !!(apiManager?.isBusy?.() || (apiManager?.getActiveRequestCount?.() > 0));

            if (isBusy) {
                setTimeout(tryRun, retryDelay);
                return;
            }

            try {
                await task();
            } catch (e) {
                console.warn('[VirtualPhone] 空闲调度任务执行失败:', e);
            }
        };

        tryRun();
    }

    function ensureAutoDiaryState() {
        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (!(window.VirtualPhone._autoDiaryQueuedKeys instanceof Set)) {
            window.VirtualPhone._autoDiaryQueuedKeys = new Set();
        }
        if (!(window.VirtualPhone._autoDiaryRunningKeys instanceof Set)) {
            window.VirtualPhone._autoDiaryRunningKeys = new Set();
        }
        if (typeof window.VirtualPhone._autoDiaryGeneration !== 'number') {
            window.VirtualPhone._autoDiaryGeneration = 0;
        }
        if (typeof window.VirtualPhone._autoDiaryProbeCount !== 'number') {
            window.VirtualPhone._autoDiaryProbeCount = 0;
        }
        return window.VirtualPhone;
    }

    function resetAutoDiaryQueue(reason = 'reset') {
        const state = ensureAutoDiaryState();
        state._autoDiaryGeneration += 1;
        state._autoDiaryQueuedKeys.clear();
        state._autoDiaryRunningKeys.clear();
        state._autoDiaryProbeCount = 0;
        console.log(`[Diary][AutoQueue] 已重置: ${reason}`);
    }

    function ensureAutoWeiboQueueState() {
        if (!window.VirtualPhone) window.VirtualPhone = {};

        if (!Array.isArray(window.VirtualPhone._autoWeiboQueue)) {
            window.VirtualPhone._autoWeiboQueue = [];
        }
        if (!(window.VirtualPhone._autoWeiboQueuedKeys instanceof Set)) {
            window.VirtualPhone._autoWeiboQueuedKeys = new Set();
        }
        if (!(window.VirtualPhone._autoWeiboRunningKeys instanceof Set)) {
            window.VirtualPhone._autoWeiboRunningKeys = new Set();
        }
        if (typeof window.VirtualPhone._autoWeiboQueueGeneration !== 'number') {
            window.VirtualPhone._autoWeiboQueueGeneration = 0;
        }
        if (typeof window.VirtualPhone._autoWeiboWorkerRunning !== 'boolean') {
            window.VirtualPhone._autoWeiboWorkerRunning = false;
        }
        if (typeof window.VirtualPhone._autoWeiboPending !== 'boolean') {
            window.VirtualPhone._autoWeiboPending = false;
        }
        if (typeof window.VirtualPhone._autoWeiboSuppressUntil !== 'number') {
            window.VirtualPhone._autoWeiboSuppressUntil = 0;
        }
        if (typeof window.VirtualPhone._autoWeiboProbeCount !== 'number') {
            window.VirtualPhone._autoWeiboProbeCount = 0;
        }

        return window.VirtualPhone;
    }

    function getCurrentChatIdForQueue() {
        const ctx = getContext();
        return ctx?.chatId || 'default';
    }

    function isAutoWeiboTransientError(error) {
        const msg = String(error?.message || error || '').toLowerCase();
        if (!msg) return false;

        const transientKeys = [
            'timeout', 'timed out', 'network', 'fetch', 'tls', 'ssl',
            'socket', 'econn', 'enotfound', 'eai_again',
            '429', '502', '503', '504', 'rate limit',
            'abort', 'temporarily', '超时', '网络', '连接'
        ];

        return transientKeys.some(k => msg.includes(k));
    }

    function resetAutoWeiboQueue(reason = 'reset') {
        const state = ensureAutoWeiboQueueState();
        state._autoWeiboQueueGeneration += 1;
        state._autoWeiboQueue = [];
        state._autoWeiboQueuedKeys.clear();
        state._autoWeiboRunningKeys.clear();
        state._autoWeiboPending = false;
        state._autoWeiboProbeCount = 0;
        console.log(`[Weibo][AutoQueue] 已重置: ${reason}`);
    }

    function suppressAutoWeiboTrigger(ms = 15000, reason = 'manual') {
        const state = ensureAutoWeiboQueueState();
        const ttl = Math.max(0, parseInt(ms, 10) || 0);
        state._autoWeiboSuppressUntil = Date.now() + ttl;
        resetAutoWeiboQueue(`suppress:${reason}`);
    }

    async function waitWithGeneration(ms, generation) {
        const state = ensureAutoWeiboQueueState();
        let left = Math.max(0, parseInt(ms, 10) || 0);

        while (left > 0) {
            if (state._autoWeiboQueueGeneration !== generation) return false;
            const step = Math.min(800, left);
            await new Promise(resolve => setTimeout(resolve, step));
            left -= step;
        }

        return state._autoWeiboQueueGeneration === generation;
    }

    async function waitForApiIdleWithGeneration(generation, retryDelay = 1500) {
        const state = ensureAutoWeiboQueueState();
        const delay = Math.max(300, parseInt(retryDelay, 10) || 1500);

        while (true) {
            if (state._autoWeiboQueueGeneration !== generation) return false;

            const apiManager = window.VirtualPhone?.apiManager;
            const pluginBusy = !!(apiManager?.isBusy?.() || (apiManager?.getActiveRequestCount?.() > 0));
            const tavernBusy = isTavernPrimaryGenerationBusy();
            const isBusy = pluginBusy || tavernBusy;
            if (!isBusy) return true;

            const keepWaiting = await waitWithGeneration(delay, generation);
            if (!keepWaiting) return false;
        }
    }

    function isWechatOnlineOnlyModeEnabled() {
        try {
            const interopRaw = storage?.get?.('wechat_online_mode');
            const raw = storage?.get?.('wechat_online_only_mode');
            const isOn = (raw) => raw === true || raw === 'true' || raw === 1;
            return isOn(raw) && !isOn(interopRaw);
        } catch (e) {
            return false;
        }
    }

    function isWechatOnlineOnlyRealTimeEnabled() {
        try {
            if (!isWechatOnlineOnlyModeEnabled()) return false;
            const raw = storage?.get?.('wechat_online_only_real_time_enabled');
            return raw === undefined || raw === null || raw === '' || raw === true || raw === 'true' || raw === 1;
        } catch (e) {
            return true;
        }
    }

    function buildWechatRealTimeFields(timestamp = Date.now()) {
        const dateObj = new Date(Number(timestamp || Date.now()));
        const pad = (value) => String(value).padStart(2, '0');
        const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
        return {
            time: `${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}`,
            date: `${dateObj.getFullYear()}年${pad(dateObj.getMonth() + 1)}月${pad(dateObj.getDate())}日`,
            weekday: weekdays[dateObj.getDay()],
            timestamp: dateObj.getTime(),
            realTimestamp: dateObj.getTime()
        };
    }

    function ensureWechatInteractionDefaults(ctx = null) {
        try {
            if (!storage) return;
            const context = ctx || getContext();
            if (!context) return;

            const interopKey = 'wechat_online_mode';
            const onlineOnlyKey = 'wechat_online_only_mode';
            const hasStoredValue = (value) => value !== undefined && value !== null && value !== '';
            const isEnabled = (value) => value === true || value === 'true' || value === 1 || value === '1';

            const interopRaw = storage.get(interopKey);
            const onlineOnlyRaw = storage.get(onlineOnlyKey);
            const interopEnabled = hasStoredValue(interopRaw)
                ? isEnabled(interopRaw)
                : !isEnabled(onlineOnlyRaw);
            if (!hasStoredValue(interopRaw)) {
                void storage.set(interopKey, interopEnabled);
            }

            WECHAT_INITIAL_ENABLED_OFFLINE_KEYS.forEach((key) => {
                const preferenceKey = `${key}${WECHAT_OFFLINE_INTEROP_PREFERENCE_SUFFIX}`;
                const storedPreference = storage.get(preferenceKey);
                const hasPreference = hasStoredValue(storedPreference);
                const preferredValue = hasPreference
                    ? isEnabled(storedPreference)
                    : (hasStoredValue(storage.get(key)) ? isEnabled(storage.get(key)) : true);
                if (!hasPreference) void storage.set(preferenceKey, preferredValue);
                void storage.set(key, interopEnabled ? preferredValue : false);
            });
        } catch (error) {
            console.warn('[Wechat] 初始化互动模式默认设置失败:', error);
        }
    }

    function getWechatOnlineProactiveKeys(ctx = null) {
        return {
            enabled: WECHAT_ONLINE_PROACTIVE_ENABLED_KEY,
            interval: WECHAT_ONLINE_PROACTIVE_INTERVAL_KEY,
            lastAt: WECHAT_ONLINE_PROACTIVE_LAST_AT_KEY,
            pendingAt: WECHAT_ONLINE_PROACTIVE_PENDING_KEY
        };
    }

    function resetWechatOnlineProactiveSessionTimer(reason = 'reset') {
        try {
            const keys = getWechatOnlineProactiveKeys(getContext());
            storage?.set?.(keys.lastAt, Date.now());
            storage?.set?.(keys.pendingAt, 0);
            if (window.VirtualPhone) {
                window.VirtualPhone._wechatOnlineProactiveSessionKey = getCurrentChatIdForQueue();
            }
            console.log(`[Wechat][OnlineProactive] 重置当前会话倒计时: ${reason}`);
        } catch (e) {
            console.warn('[Wechat][OnlineProactive] 重置倒计时失败:', e);
        }
    }

    function isTavernPrimaryGenerationBusy() {
        try {
            const ctx = getContext();

            // 常见运行时标记（不同版本酒馆字段名可能不同，做多重兜底）
            if (typeof window.is_send_press === 'boolean' && window.is_send_press) return true;
            if (typeof ctx?.is_send_press === 'boolean' && ctx.is_send_press) return true;
            if (typeof ctx?.isGenerating === 'boolean' && ctx.isGenerating) return true;
            if (typeof ctx?.is_generate_in_progress === 'boolean' && ctx.is_generate_in_progress) return true;
            if (typeof ctx?.generationInProgress === 'boolean' && ctx.generationInProgress) return true;
            if (typeof ctx?.streamingInProgress === 'boolean' && ctx.streamingInProgress) return true;

            // DOM 兜底：发送按钮显示停止态时视为主请求仍在进行
            const sendBtn = document.getElementById('send_but');
            if (sendBtn) {
                const className = String(sendBtn.className || '');
                if (/fa-stop|stop|stopped|generating|stream/i.test(className)) return true;
                if (sendBtn.querySelector('.fa-stop, .fa-circle-stop, .fa-spinner, .fa-pause')) return true;
            }

            const stopBtn = document.querySelector('#mes_stop, #mes_stop_btn, #stop_button');
            if (stopBtn) {
                const style = window.getComputedStyle(stopBtn);
                const visible = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
                if (visible) return true;
            }
        } catch (e) {
            // 检测失败时保守返回 false，避免把队列永久卡死
        }

        return false;
    }

    async function ensureWechatAppForBackground() {
        try {
            const module = await import(`./apps/wechat/wechat-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WECHAT_MODULE_REVISION}`);
            if (!window.VirtualPhone) window.VirtualPhone = {};
            if (!window.VirtualPhone.wechatApp) {
                window.VirtualPhone.wechatApp = new module.WechatApp(phoneShell, storage);
            }
            if (window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
            } else if (window.VirtualPhone.wechatApp.wechatData) {
                window.VirtualPhone.cachedWechatData = window.VirtualPhone.wechatApp.wechatData;
            }
            return window.VirtualPhone.wechatApp;
        } catch (e) {
            console.warn('[Wechat][OnlineProactive] 微信模块初始化失败:', e);
            return null;
        }
    }

    function getWechatOnlineProactiveIntervalMs(keys = getWechatOnlineProactiveKeys()) {
        const raw = storage?.get?.(keys.interval);
        const minutes = Math.max(1, Math.min(9999, parseInt(raw, 10) || 10));
        return minutes * 60 * 1000;
    }

    function getWechatOnlineProactiveLastAt(keys = getWechatOnlineProactiveKeys()) {
        const raw = parseInt(storage?.get?.(keys.lastAt), 10);
        return Number.isFinite(raw) && raw > 0 ? raw : 0;
    }

    function isWechatOnlineProactiveEnabled(keys = getWechatOnlineProactiveKeys()) {
        const raw = storage?.get?.(keys.enabled);
        return raw === true || raw === 'true' || raw === 1;
    }

    function isPhoneApiBusy() {
        const apiManager = window.VirtualPhone?.apiManager;
        return !!(window.VirtualPhone?._storyImageAutoRunning
            || apiManager?.isBusy?.()
            || (apiManager?.getActiveRequestCount?.() > 0));
    }

    function syncWechatHomeBadge(unreadCountOverride = null) {
        try {
            const wechatData = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
            const apps = Array.isArray(currentApps) ? currentApps : window.VirtualPhone?.home?.apps;
            if (!Array.isArray(apps)) return 0;
            const wechatAppIcon = apps.find(a => a.id === 'wechat');
            if (!wechatAppIcon) return 0;
            const hasOverride = unreadCountOverride !== null && unreadCountOverride !== undefined
                && Number.isFinite(Number(unreadCountOverride));
            if (!hasOverride && !wechatData) return 0;
            const chatList = wechatData?.getChatList?.() || [];
            const unreadCount = hasOverride
                ? Math.max(0, Number.parseInt(unreadCountOverride, 10) || 0)
                : chatList.reduce((sum, c) => sum + Math.max(0, Number.parseInt(c?.unread || 0, 10) || 0), 0);
            const changed = Number(wechatAppIcon.badge || 0) !== unreadCount;
            wechatAppIcon.badge = unreadCount;
            if (homeScreen) {
                homeScreen.apps = apps;
                if (currentApp === null) homeScreen.updateAppBadges?.();
            }
            totalNotifications = apps.reduce((sum, app) => sum + Math.max(0, Number(app?.badge || 0) || 0), 0);
            updateNotificationBadge(totalNotifications);
            if (changed) saveData();
            window.dispatchEvent(new CustomEvent('phone:updateGlobalBadge'));
            return unreadCount;
        } catch (e) {
            return 0;
        }
    }

    async function triggerWechatOnlineProactive(options = {}) {
        const force = !!options.force;
        const now = Date.now();
        const ctx = getContext();
        const proactiveKeys = getWechatOnlineProactiveKeys(ctx);
        const currentSessionKey = getCurrentChatIdForQueue();
        if (!force && window.VirtualPhone?._wechatOnlineProactiveSessionKey !== currentSessionKey) {
            resetWechatOnlineProactiveSessionTimer('session_enter');
            return false;
        }
        if (!isWechatOnlineOnlyModeEnabled()) {
            if (force) window.VirtualPhone?.wechatApp?.phoneShell?.showNotification?.('主动消息', '请先开启现实模式', '⚠️');
            return false;
        }
        if (!force) {
            if (!isWechatOnlineProactiveEnabled(proactiveKeys)) return false;
        }

        const intervalMs = getWechatOnlineProactiveIntervalMs(proactiveKeys);
        const intervalMinutes = Math.max(1, Math.round(intervalMs / 60000));
        const lastAt = getWechatOnlineProactiveLastAt(proactiveKeys);
        const pendingAt = parseInt(storage?.get?.(proactiveKeys.pendingAt), 10) || 0;
        const elapsed = lastAt > 0 ? now - lastAt : intervalMs;
        const isDue = force || pendingAt > 0 || elapsed >= intervalMs;
        if (!isDue) return false;

        if (isPhoneApiBusy() || isTavernPrimaryGenerationBusy()) {
            if (!pendingAt) storage?.set?.(proactiveKeys.pendingAt, now);
            return false;
        }

        const wechatApp = await ensureWechatAppForBackground();
        const chatView = wechatApp?.chatView;
        const wechatData = wechatApp?.wechatData;
        if (!chatView || !wechatData) return false;

        const chats = wechatData.getChatList?.() || [];
        const targetChat = chats[0];
        if (!targetChat?.id) {
            if (force) wechatApp.phoneShell?.showNotification?.('主动消息', '暂无微信会话可触发', '⚠️');
            return false;
        }

        const pendingBase = pendingAt || now;
        const elapsedMinutes = Math.max(0, Math.round((now - (lastAt || (now - intervalMs))) / 60000));
        const useRealTimeForOnlineOnly = isWechatOnlineOnlyRealTimeEnabled();
        let currentOnlineTimeLine = `当前现实时间：${new Date(now).toLocaleString('zh-CN', { hour12: false })}`;
        if (!useRealTimeForOnlineOnly) {
            try {
                const tm = timeManager || await loadTimeManager();
                const storyTime = tm?.getCurrentStoryTime?.();
                const storyDate = String(storyTime?.date || '').trim();
                const storyClock = String(storyTime?.time || '').trim();
                if (storyDate || storyClock) {
                    currentOnlineTimeLine = `当前剧情时间：${[storyDate, storyClock].filter(Boolean).join(' ')}`;
                }
            } catch (e) {
                console.warn('[Wechat][OnlineProactive] 获取剧情时间失败，主动触发提示使用现实时间:', e);
            }
        }
        const prompt = [
            '现实模式定时主动触发。',
            currentOnlineTimeLine,
            `距离上次主动触发约 ${elapsedMinutes} 分钟。`,
            pendingAt ? `本次曾因 API 忙碌顺延，原到点时间：${new Date(pendingBase).toLocaleString('zh-CN', { hour12: false })}` : '',
            '请按现有微信线上单聊和微信群聊规则，让合适的微信好友或群聊主动联系用户。'
        ].filter(Boolean).join('\n');

        storage?.set?.(proactiveKeys.pendingAt, 0);
        const ok = await chatView.sendToAI(prompt, targetChat.id, {
            proactive: true,
            sourceTavernChatId: currentSessionKey,
            proactiveMeta: {
                now,
                elapsedMinutes,
                intervalMinutes,
                reason: options.reason || 'timer'
            }
        });

        if (getCurrentChatIdForQueue() !== currentSessionKey) {
            console.warn('[Wechat][OnlineProactive] 会话已切换，主动触发结果已丢弃');
            return false;
        }

        if (ok) {
            storage?.set?.(proactiveKeys.lastAt, now);
            syncWechatHomeBadge();
            if (force) wechatApp.phoneShell?.showNotification?.('主动消息', '已完成一次主动触发', '✅');
            return true;
        }

        storage?.set?.(proactiveKeys.pendingAt, Date.now());
        return false;
    }

    function startWechatOnlineProactiveScheduler() {
        if (window.VirtualPhone?._wechatOnlineProactiveTimer) {
            clearInterval(window.VirtualPhone._wechatOnlineProactiveTimer);
        }
        const tick = () => {
            triggerWechatOnlineProactive({ reason: 'timer' }).catch(e => {
                console.warn('[Wechat][OnlineProactive] 调度异常:', e);
            });
        };
        window.VirtualPhone._wechatOnlineProactiveTimer = setInterval(tick, 30000);
        setTimeout(tick, 3000);
    }

    async function runAutoWeiboQueueWorker() {
        const state = ensureAutoWeiboQueueState();
        if (state._autoWeiboWorkerRunning) return;

        state._autoWeiboWorkerRunning = true;

        try {
            while (state._autoWeiboQueue.length > 0) {
                const task = state._autoWeiboQueue.shift();
                if (!task || !task.key || typeof task.run !== 'function') continue;

                state._autoWeiboQueuedKeys.delete(task.key);
                state._autoWeiboRunningKeys.add(task.key);

                try {
                    if (task.generation !== state._autoWeiboQueueGeneration) continue;
                    if (task.chatId && task.chatId !== getCurrentChatIdForQueue()) {
                        console.log(`[Weibo][AutoQueue] 跳过过期任务: ${task.key}`);
                        continue;
                    }
                    if ((state._autoWeiboSuppressUntil || 0) > Date.now()) {
                        continue;
                    }

                    const waitMs = (parseInt(task.runAt, 10) || Date.now()) - Date.now();
                    if (waitMs > 0) {
                        const keepWaiting = await waitWithGeneration(waitMs, task.generation);
                        if (!keepWaiting) break;
                    }

                    const maxRetries = Math.max(0, parseInt(task.maxRetries, 10) || 2);
                    const retryDelay = Math.max(300, parseInt(task.retryDelay, 10) || 1500);
                    const baseBackoffMs = Math.max(500, parseInt(task.baseBackoffMs, 10) || 3000);

                    let attempt = 0;
                    while (true) {
                        if (task.generation !== state._autoWeiboQueueGeneration) break;
                        if (task.chatId && task.chatId !== getCurrentChatIdForQueue()) break;

                        const idleReady = await waitForApiIdleWithGeneration(task.generation, retryDelay);
                        if (!idleReady) break;

                        try {
                            const result = await task.run();
                            if (result?.skipped) {
                                console.log(`[Weibo][AutoQueue] 跳过任务(${task.key}): ${result.reason || 'skipped'}`);
                            }
                            break;
                        } catch (err) {
                            const canRetry = isAutoWeiboTransientError(err) && attempt < maxRetries;
                            if (!canRetry) {
                                console.warn(`[Weibo][AutoQueue] 任务失败(${task.key}):`, err);
                                break;
                            }

                            attempt += 1;
                            const backoff = baseBackoffMs * attempt;
                            console.warn(`[Weibo][AutoQueue] 任务重试(${task.key}) ${attempt}/${maxRetries}，${backoff}ms 后重试`);
                            const keepWaiting = await waitWithGeneration(backoff, task.generation);
                            if (!keepWaiting) break;
                        }
                    }
                } finally {
                    state._autoWeiboRunningKeys.delete(task.key);
                    state._autoWeiboPending = state._autoWeiboQueue.length > 0;
                }
            }
        } finally {
            state._autoWeiboWorkerRunning = false;
            state._autoWeiboPending = state._autoWeiboQueue.length > 0;

            if (state._autoWeiboPending) {
                setTimeout(() => {
                    runAutoWeiboQueueWorker();
                }, 100);
            }
        }
    }

    function enqueueAutoWeiboTask(task = {}) {
        const state = ensureAutoWeiboQueueState();
        if (!task.key || typeof task.run !== 'function') return false;
        if ((state._autoWeiboSuppressUntil || 0) > Date.now()) return false;

        if (state._autoWeiboQueuedKeys.has(task.key) || state._autoWeiboRunningKeys.has(task.key)) {
            return false;
        }

        state._autoWeiboQueue.push({
            ...task,
            generation: state._autoWeiboQueueGeneration,
            runAt: parseInt(task.runAt, 10) || Date.now()
        });
        state._autoWeiboQueuedKeys.add(task.key);
        state._autoWeiboPending = true;

        runAutoWeiboQueueWorker();
        return true;
    }

    function ensureAutoCalendarState() {
        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (typeof window.VirtualPhone._autoCalendarGeneration !== 'number') {
            window.VirtualPhone._autoCalendarGeneration = 0;
        }
        if (typeof window.VirtualPhone._autoCalendarRunning !== 'boolean') {
            window.VirtualPhone._autoCalendarRunning = false;
        }
        if (typeof window.VirtualPhone._autoCalendarQueued !== 'boolean') {
            window.VirtualPhone._autoCalendarQueued = false;
        }
        if (typeof window.VirtualPhone._autoCalendarProbeCount !== 'number') {
            window.VirtualPhone._autoCalendarProbeCount = 0;
        }
        return window.VirtualPhone;
    }

    async function waitForAutoCalendarIdle(generation, retryDelay = 1600) {
        const state = ensureAutoCalendarState();
        const delay = Math.max(500, parseInt(retryDelay, 10) || 1600);
        while (true) {
            if (state._autoCalendarGeneration !== generation) return false;
            if (!isPhoneApiBusy() && !isTavernPrimaryGenerationBusy()) return true;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    async function runAutoCalendarQueue(task = {}) {
        const state = ensureAutoCalendarState();
        if (state._autoCalendarRunning) return false;
        state._autoCalendarRunning = true;
        state._autoCalendarQueued = false;
        const generation = state._autoCalendarGeneration;

        try {
            const delay = Math.max(0, parseInt(task.delay, 10) || 0);
            if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
            if (state._autoCalendarGeneration !== generation) return false;
            if (task.chatId && task.chatId !== getCurrentChatIdForQueue()) return false;

            const idleReady = await waitForAutoCalendarIdle(generation);
            if (!idleReady) return false;
            if (task.chatId && task.chatId !== getCurrentChatIdForQueue()) return false;

            const module = await import(`./apps/calendar/calendar-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`);
            const calendarApp = window.VirtualPhone.calendarApp || window.VirtualPhone._calendarReminderApp || new module.CalendarApp(null, storage);
            window.VirtualPhone._calendarReminderApp = calendarApp;

            const storyDate = calendarApp.calendarView?.getStoryDateParts?.();
            const currentKey = storyDate ? calendarApp.calendarView.toDateKey(storyDate) : '';
            if (!calendarApp.calendarData?.isAutoScheduleEnabled?.()) return false;
            if (!currentKey || calendarApp.calendarData.hasCurrentOrFutureOrdinaryMemos?.(currentKey)) return false;
            if (String(storage?.get?.('calendar_auto_schedule_last_empty_date') || '') === currentKey) return false;

            await calendarApp.generateScheduleMemos({ silent: true, source: 'auto_schedule_empty_future' });
            storage?.set?.('calendar_auto_schedule_last_empty_date', currentKey);
            return true;
        } catch (e) {
            console.warn('[Calendar] 自动补全日程失败:', e);
            return false;
        } finally {
            state._autoCalendarRunning = false;
            if (state._autoCalendarQueued) {
                state._autoCalendarQueued = false;
                setTimeout(() => runAutoCalendarQueue({ chatId: getCurrentChatIdForQueue(), delay: 1200 }), 100);
            }
        }
    }

    function scheduleAutoCalendarIfNeeded(options = {}) {
        try {
            if (!isPhoneFeatureEnabled()) return false;
            const state = ensureAutoCalendarState();
            if (state._autoCalendarRunning) {
                state._autoCalendarQueued = true;
                return false;
            }

            const ctx = getContext();
            const chatId = getCurrentChatIdForQueue();
            const chatLength = Array.isArray(ctx?.chat) ? ctx.chat.length : 0;
            if (chatLength <= 0 && !options.forceCheck) return false;

            state._autoCalendarProbeCount += 1;
            import('./apps/calendar/calendar-data.js?v=20260527-calendar-polish').then(dataModule => {
                const calendarData = window.VirtualPhone?.calendarApp?.calendarData
                    || window.VirtualPhone?._calendarReminderApp?.calendarData
                    || new dataModule.CalendarData(storage);
                if (!calendarData.isAutoScheduleEnabled?.()) return;

                const tm = timeManager || window.VirtualPhone?.timeManager;
                const current = tm?.getCurrentStoryTime?.();
                const normalized = calendarData.normalizeStoryTime?.(current);
                if (!normalized?.dateKey) return;
                if (calendarData.hasCurrentOrFutureOrdinaryMemos?.(normalized.dateKey)) return;
                if (String(storage?.get?.('calendar_auto_schedule_last_empty_date') || '') === normalized.dateKey) return;

                state._autoCalendarGeneration += 1;
                runAutoCalendarQueue({
                    chatId,
                    delay: Math.max(0, parseInt(options.delay, 10) || 2500)
                });
            }).catch(e => console.warn('[Calendar] 自动补全日程模块加载失败:', e))
                .finally(() => {
                    state._autoCalendarProbeCount = Math.max(0, state._autoCalendarProbeCount - 1);
                });
            return true;
        } catch (e) {
            console.warn('[Calendar] 自动补全日程检测异常:', e);
            return false;
        }
    }

    function scheduleAutoWeiboIfDue(options = {}) {
        try {
            if (!isPhoneFeatureEnabled()) return;
            const state = ensureAutoWeiboQueueState();
            if ((state._autoWeiboSuppressUntil || 0) > Date.now()) return;
            if (isTavernPrimaryGenerationBusy()) return;

            const ctx = getContext();
            const chatLength = Array.isArray(ctx?.chat) ? ctx.chat.length : 0;
            if (chatLength <= 0) return;

            state._autoWeiboProbeCount += 1;
            import('./apps/weibo/weibo-data.js').then(module => {
                const weiboData = window.VirtualPhone?.weiboApp?.weiboData || new module.WeiboData(storage);
                const floorSettings = weiboData.getFloorSettings();
                if (!floorSettings?.autoEnabled) return;

                const latestFloor = Math.max(0, chatLength - 1);
                const autoFloor = Math.max(1, parseInt(floorSettings.autoInterval, 10) || 20);

                const rawLastIdx = parseInt(weiboData.getAutoLastFloor(), 10);
                let safeLastIdx = Number.isFinite(rawLastIdx) ? rawLastIdx : 0;
                safeLastIdx = Math.max(0, Math.min(safeLastIdx, latestFloor));

                if (safeLastIdx !== rawLastIdx) {
                    weiboData.setAutoLastFloor(safeLastIdx);
                }

                if ((latestFloor - safeLastIdx) < autoFloor) return;

                const delay = Math.max(0, parseInt(options.delay, 10) || (8000 + Math.random() * 4000));
                const chatId = ctx?.chatId || 'default';
                const queueKey = `weibo:auto:${chatId}:${safeLastIdx}->${latestFloor}`;

                enqueueAutoWeiboTask({
                    key: queueKey,
                    chatId,
                    runAt: Date.now() + delay,
                    retryDelay: 1500,
                    maxRetries: 2,
                    baseBackoffMs: 3000,
                    run: async () => weiboData.autoGenerateWeibo()
                });
            }).catch(e => console.warn('[Weibo] 自动微博模块加载失败:', e))
                .finally(() => {
                    state._autoWeiboProbeCount = Math.max(0, state._autoWeiboProbeCount - 1);
                });
        } catch (err) {
            console.warn('[Weibo] 自动微博检测异常:', err);
        }
    }

    function getStoryImageChatId(context = getContext()) {
        return String(context?.chatMetadata?.file_name || context?.chatId || 'default_chat').trim() || 'default_chat';
    }

    function getStoryImageMessageText(message = {}) {
        const directText = String(message?.mes || message?.message || '').trim();
        if (directText) return directText;
        const swipeIndex = Number.isInteger(message?.swipe_id) ? message.swipe_id : 0;
        if (Array.isArray(message?.swipes) && message.swipes.length > 0) {
            return String(message.swipes[swipeIndex] || message.swipes[0] || '').trim();
        }
        return '';
    }

    function getStoryImageSwipeIndex(message = {}, messageText = getStoryImageMessageText(message)) {
        const swipes = Array.isArray(message?.swipes) ? message.swipes : [];
        const explicitIndex = Number.isInteger(message?.swipe_id) ? message.swipe_id : -1;
        if (explicitIndex >= 0 && (swipes.length === 0 || explicitIndex < swipes.length)) {
            return explicitIndex;
        }
        const normalizedText = String(messageText || '').trim();
        const matchedIndex = swipes.findIndex(item => String(item || '').trim() === normalizedText);
        return matchedIndex >= 0 ? matchedIndex : 0;
    }

    function hashStoryImageText(text = '') {
        let hash = 2166136261;
        const source = String(text || '');
        for (let index = 0; index < source.length; index += 1) {
            hash ^= source.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(36);
    }

    function getStoryImageMessageSignature(message = {}) {
        const text = getStoryImageMessageText(message);
        const swipeIndex = getStoryImageSwipeIndex(message, text);
        return `${swipeIndex}:${text.length}:${hashStoryImageText(text)}`;
    }

    function storyImageSignaturesMatch(savedSignature = '', currentSignature = '') {
        const saved = String(savedSignature || '').trim();
        const current = String(currentSignature || '').trim();
        if (!saved || !current) return false;
        if (saved === current) return true;
        return saved.replace(/^[^:]*:/, '') === current.replace(/^[^:]*:/, '');
    }

    function isStoryImageAutoEnabled() {
        const raw = storage?.get?.(STORY_IMAGE_AUTO_ENABLED_KEY, false);
        return raw === true || raw === 'true' || raw === 1 || raw === '1';
    }

    function hasStoryImageOnMessage(message = {}) {
        const meta = message?.extra?.phone_story_image;
        const sourceFingerprint = String(meta?.sourceFingerprint || '').trim();
        return !!String(meta?.imageUrl || '').trim()
            && (!sourceFingerprint || storyImageSignaturesMatch(
                sourceFingerprint,
                getStoryImageMessageSignature(message)
            ));
    }

    function validateStoryImageAutoTask(task = {}) {
        const context = getContext();
        const chat = Array.isArray(context?.chat) ? context.chat : [];
        const currentMessage = chat[task.floor];
        return getStoryImageChatId(context) === task.chatId
            && currentMessage === task.message
            && currentMessage?.is_user !== true
            && currentMessage?.is_system !== true
            && storyImageSignaturesMatch(getStoryImageMessageSignature(currentMessage), task.signature)
            && !hasStoryImageOnMessage(currentMessage);
    }

    function isPhoneStoryBackgroundWorkPending() {
        const state = window.VirtualPhone || {};
        const apiManager = state.apiManager;
        const phoneApiRunning = !!(apiManager?.isBusy?.() || (apiManager?.getActiveRequestCount?.() > 0));
        return isTavernPrimaryGenerationBusy()
            || phoneApiRunning
            || Number(state._autoDiaryProbeCount || 0) > 0
            || (state._autoDiaryQueuedKeys?.size || 0) > 0
            || (state._autoDiaryRunningKeys?.size || 0) > 0
            || state.isDiaryBatchRunning === true
            || Number(state._autoWeiboProbeCount || 0) > 0
            || state._autoWeiboPending === true
            || state._autoWeiboWorkerRunning === true
            || (state._autoWeiboQueue?.length || 0) > 0
            || (state._autoWeiboQueuedKeys?.size || 0) > 0
            || (state._autoWeiboRunningKeys?.size || 0) > 0
            || state.isWeiboBatchRunning === true
            || Number(state._autoCalendarProbeCount || 0) > 0
            || state._autoCalendarQueued === true
            || state._autoCalendarRunning === true;
    }

    function isMemoryStoryBackgroundWorkPending() {
        const memory = window.YuzukiMemory;
        try {
            return memory?.TaskRunner?.isForegroundGenerationBusy?.() === true
                || memory?.TaskRunner?.isBackgroundWorkPending?.() === true
                || memory?.StoryDirectorRuntime?.isRunning?.() === true;
        } catch (error) {
            console.warn('[StoryImageAuto] 读取记忆插件后台状态失败:', error);
            return true;
        }
    }

    function isStoryImageBackgroundWorkPending() {
        return isPhoneStoryBackgroundWorkPending() || isMemoryStoryBackgroundWorkPending();
    }

    async function runStoryImageAutoTask(task, runtime = {}) {
        if (!runtime.isStillValid?.()) return { skipped: true, reason: 'stale-floor' };
        window.VirtualPhone._storyImageAutoRunning = true;
        try {
            const albumApp = await ensureStoryImageAlbumApp();
            if (!runtime.isStillValid?.()) return { skipped: true, reason: 'stale-floor' };
            const target = albumApp.albumData.getStoryFloor(task.floor);
            if (!target || target.message !== task.message) return { skipped: true, reason: 'stale-floor' };
            if (target.imageUrl) return { skipped: true, reason: 'image-exists' };

            const tagsResult = await albumApp.generateStoryTags(task.floor, {
                signal: runtime.signal,
                expectedMessage: task.message,
                isStillValid: runtime.isStillValid,
                notifySuccess: false
            });
            if (!tagsResult?.success) {
                return { skipped: true, reason: tagsResult?.reason || 'tags-failed', retry: tagsResult?.busy === true };
            }
            if (!runtime.isStillValid?.()) return { skipped: true, reason: 'stale-floor' };

            const imageResult = await albumApp.generateStoryImage(task.floor, tagsResult.tags, {
                signal: runtime.signal,
                expectedMessage: task.message,
                isStillValid: runtime.isStillValid
            });
            if (!imageResult?.success) {
                return { skipped: true, reason: imageResult?.reason || 'image-failed', retry: imageResult?.busy === true };
            }
            return imageResult;
        } finally {
            if (window.VirtualPhone) window.VirtualPhone._storyImageAutoRunning = false;
        }
    }

    function ensureStoryImageAutoScheduler() {
        if (storyImageAutoScheduler) return storyImageAutoScheduler;
        storyImageAutoScheduler = new StoryImageAutoScheduler({
            getAutoEnabled: isStoryImageAutoEnabled,
            isBackgroundWorkPending: isStoryImageBackgroundWorkPending,
            validateTask: validateStoryImageAutoTask,
            runTask: runStoryImageAutoTask,
            pollIntervalMs: 500,
            stableIdleMs: 2800,
            logger: console
        });
        if (window.VirtualPhone) window.VirtualPhone.storyImageAutoScheduler = storyImageAutoScheduler;
        return storyImageAutoScheduler;
    }

    function scheduleStoryImageAutoForMessage(context, floor, message) {
        if (!isPhoneFeatureEnabled() || !isStoryImageAutoEnabled()) return false;
        if (!message || message.is_user === true || message.is_system === true) return false;
        const chatId = getStoryImageChatId(context);
        const signature = getStoryImageMessageSignature(message);
        return ensureStoryImageAutoScheduler().enqueue({
            key: `story-image:auto:${chatId}:${floor}:${signature}`,
            chatId,
            floor,
            message,
            signature
        });
    }

    function invalidateStoryImageAutoFromFloor(floor, reason = 'branch-changed') {
        const safeFloor = Number.parseInt(String(floor), 10);
        if (!Number.isInteger(safeFloor)) return false;
        return storyImageAutoScheduler?.invalidateFromFloor?.(getStoryImageChatId(), safeFloor, reason) === true;
    }

    function interruptStoryImageAutoForForegroundGeneration(type, _params = {}, isDryRun = false) {
        const generationType = String(type || 'normal').trim().toLowerCase();
        if (isDryRun || generationType === 'quiet') return false;
        return storyImageAutoScheduler?.interruptCurrent?.(
            `foreground-generation:${generationType || 'normal'}`,
            { retry: true }
        ) === true;
    }

    // 🔥 新增：解析微信消息标签
    function parseWechatMessages(text) {
        if (!text || !isPhoneFeatureEnabled()) return [];
        const sourceText = maskPhoneParserReasoningBlocks(text);
        const messages = [];
        let match;
        LEGACY_WECHAT_TAG.lastIndex = 0;

        while ((match = LEGACY_WECHAT_TAG.exec(sourceText)) !== null) {
            try {
                messages.push({
                    chatId: match[1],
                    from: match[2],
                    content: stripWechatCommentWrapper(match[3])
                });
            } catch (e) {
                console.error('❌ 微信消息解析失败:', e);
            }
        }
        return messages;
    }

    function getOrCreatePhoneCallData() {
        if (!window.VirtualPhone) window.VirtualPhone = {};
        const appData = window.VirtualPhone.phoneApp?.phoneCallData;
        if (appData) {
            window.VirtualPhone.cachedPhoneCallData = appData;
            return appData;
        }
        if (!window.VirtualPhone.cachedPhoneCallData) {
            window.VirtualPhone.cachedPhoneCallData = new PhoneCallData(storage);
        }
        return window.VirtualPhone.cachedPhoneCallData;
    }

    function refreshVisibleSmsView(results = [], { afterRollback = false } = {}) {
        const phoneView = window.VirtualPhone?.phoneApp?.phoneCallView;
        if (!phoneView) return;

        if (phoneView.currentView === 'sms-thread') {
            const activeInput = document.querySelector('.phone-view-current #phone-sms-composer-input');
            if (afterRollback) {
                if (document.activeElement !== activeInput) {
                    phoneView.renderSmsThread(phoneView.currentSmsContact);
                }
                return;
            }

            const visibleName = phoneView._normalizeSmsContactName?.(phoneView.currentSmsContact);
            results.forEach(result => {
                if (phoneView._normalizeSmsContactName?.(result?.conversation?.name) === visibleName) {
                    phoneView._appendSmsMessageBubble?.(result.message);
                }
            });
            return;
        }

        if (phoneView.currentView === 'sms') {
            const searchInput = document.querySelector('.phone-view-current #phone-sms-search');
            if (document.activeElement !== searchInput) phoneView.renderSmsList();
        }
    }

    function rollbackPhoneSmsToFloor(tavernIndex, exact = false) {
        const phoneData = getOrCreatePhoneCallData();
        const changed = exact
            ? phoneData.removeMainChatSmsAtFloor?.(tavernIndex)
            : phoneData.rollbackSmsToFloor?.(tavernIndex);
        if (changed) refreshVisibleSmsView([], { afterRollback: true });
        return !!changed;
    }

    const SMS_PARSER_VERSION = '3';

    function getSmsMessageTimeInfo(message = {}, storyTime = {}) {
        const date = String(message?.date || storyTime?.date || '');
        const tm = window.VirtualPhone?.timeManager || timeManager;
        const weekday = message?.date
            ? String(tm?.calculateWeekday?.(date) || storyTime?.weekday || '')
            : String(storyTime?.weekday || '');
        return {
            date,
            weekday,
            time: String(message?.time || storyTime?.time || '')
        };
    }

    function processUserSmsTags(text, tavernIndex, batchId) {
        const parsedMessages = parseSmsMessagesFromText(getExplicitSmsTagSource(text));
        if (parsedMessages.length === 0) return [];

        const phoneData = getOrCreatePhoneCallData();
        const floor = Number.isInteger(tavernIndex) ? tavernIndex : null;
        const safeBatchId = String(batchId || '');
        let storyTime = {};
        try {
            const tm = window.VirtualPhone?.timeManager || timeManager;
            tm?.clearCache?.();
            storyTime = tm?.getCurrentStoryTime?.() || {};
        } catch (e) {
            console.warn('[Phone SMS] 获取用户短信剧情时间失败:', e);
        }

        const existingMessages = phoneData.getSmsConversations()
            .flatMap(conversation => Array.isArray(conversation?.messages) ? conversation.messages : []);
        const results = parsedMessages.flatMap(message => {
            const alreadyStored = existingMessages.some(existing =>
                existing?.direction === 'outgoing'
                && existing?.from === 'me'
                && existing?.batchId === safeBatchId
                && existing?.sourceIndex === message.sourceIndex
                && existing?.tavernMessageIndex === floor
            );
            if (alreadyStored) return [];

            const result = phoneData.addSmsMessage(message.sender, message.text, getSmsMessageTimeInfo(message, storyTime), {
                direction: 'outgoing',
                from: 'me',
                batchId: safeBatchId,
                tavernMessageIndex: floor,
                sourceIndex: message.sourceIndex,
                fromMainChatTag: false
            });
            if (result?.message) existingMessages.push(result.message);
            return result ? [result] : [];
        });

        if (results.length > 0) refreshVisibleSmsView(results);
        return results;
    }

    function processSmsTags(text, tavernIndex, batchId, { isHistoryReplay = false } = {}) {
        const parsedMessages = parseSmsMessagesFromText(text);
        if (parsedMessages.length === 0) return [];

        const phoneData = getOrCreatePhoneCallData();
        const storyTime = window.VirtualPhone?.timeManager?.getCurrentStoryTime?.()
            || extractWechatStoryTimeFallback(text)
            || {};
        const floor = Number.isInteger(tavernIndex) ? tavernIndex : null;
        const safeBatchId = String(batchId || '');
        if (isHistoryReplay && phoneData.hasProcessedSmsBatch?.(safeBatchId, SMS_PARSER_VERSION)) {
            return [];
        }
        const existingMessages = phoneData.getSmsConversations()
            .flatMap(conversation => Array.isArray(conversation?.messages) ? conversation.messages : []);

        const results = parsedMessages.flatMap(message => {
            const senderKey = String(message.sender || '').trim().toLocaleLowerCase('zh-CN');
            const alreadyStored = existingMessages.some(existing => {
                if (existing?.fromMainChatTag !== true || existing?.tavernMessageIndex !== floor) return false;
                const sameSource = existing?.batchId === safeBatchId
                    && existing?.sourceIndex === message.sourceIndex;
                const samePayload = String(existing?.from || '').trim().toLocaleLowerCase('zh-CN') === senderKey
                    && String(existing?.text || '').trim() === message.text
                    && String(existing?.date || '') === String(message.date || storyTime?.date || '')
                    && String(existing?.time || '') === message.time;
                return sameSource || samePayload;
            });
            if (alreadyStored) return [];

            const result = phoneData.addIncomingSmsMessage(message.sender, message.text, getSmsMessageTimeInfo(message, storyTime), {
                batchId: safeBatchId,
                tavernMessageIndex: floor,
                sourceIndex: message.sourceIndex,
                fromMainChatTag: true
            });
            return result ? [result] : [];
        });

        phoneData.markSmsBatchProcessed?.(safeBatchId, floor, SMS_PARSER_VERSION);
        if (results.length > 0) {
            refreshVisibleSmsView(results);
            if (!isHistoryReplay) {
                showIncomingSmsPopup(results.map(result => ({
                    id: result?.message?.id,
                    sender: result?.conversation?.name || result?.message?.from,
                    text: result?.message?.text,
                    date: result?.message?.date,
                    time: result?.message?.time
                })), { tavernMessageIndex: floor }).catch(error => {
                    console.warn('[Phone SMS] 正文短信弹窗显示失败:', error);
                });
            }
        }
        return results;
    }

    function normalizeWechatRecipientKey(value) {
        return String(value || '')
            .trim()
            .replace(/[「」『』"'“”‘’]/g, '')
            .replace(/\s+/g, '')
            .toLowerCase();
    }

    function normalizeWechatChatIdentityKey(value) {
        return normalizeWechatRecipientKey(
            String(value || '').replace(/\s*[（(]\s*已拉黑\s*[）)]\s*$/g, '')
        );
    }

    function getCurrentWechatRecipientAliases() {
        const aliases = new Set(['user', '{{user}}']);
        try {
            const context = getContext();
            const userName = String(context?.name1 || '').trim();
            if (userName) aliases.add(userName);
        } catch (e) { }

        try {
            const runtimeName = String(window.VirtualPhone?.wechatApp?.wechatData?.getUserInfo?.()?.name || '').trim();
            if (runtimeName) aliases.add(runtimeName);
        } catch (e) { }

        try {
            const cachedName = String(window.VirtualPhone?.cachedWechatData?.getUserInfo?.()?.name || '').trim();
            if (cachedName) aliases.add(cachedName);
        } catch (e) { }

        try {
            const rawData = storage?.get?.('wechat_data', false);
            if (rawData) {
                const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                const storedName = String(parsed?.userInfo?.name || '').trim();
                if (storedName) aliases.add(storedName);
            }
        } catch (e) { }

        return Array.from(aliases)
            .map(normalizeWechatRecipientKey)
            .filter(Boolean);
    }

    function getCurrentWechatRecipientFallbackName() {
        try {
            const runtimeName = String(window.VirtualPhone?.wechatApp?.wechatData?.getUserInfo?.()?.name || '').trim();
            if (runtimeName) return runtimeName;
        } catch (e) { }

        try {
            const cachedName = String(window.VirtualPhone?.cachedWechatData?.getUserInfo?.()?.name || '').trim();
            if (cachedName) return cachedName;
        } catch (e) { }

        try {
            const rawData = storage?.get?.('wechat_data', false);
            if (rawData) {
                const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                const storedName = String(parsed?.userInfo?.name || '').trim();
                if (storedName) return storedName;
            }
        } catch (e) { }

        try {
            const context = getContext();
            const userName = String(context?.name1 || '').trim();
            if (userName) return userName;
        } catch (e) { }

        return '用户';
    }

    function normalizeWechatRecipientOrFallback(value) {
        const raw = String(value || '')
            .replace(/\{\{\s*user\s*\}\}/gi, '')
            .trim();
        return raw || getCurrentWechatRecipientFallbackName();
    }

    function isWechatRecipientCurrentUser(recipient) {
        const key = normalizeWechatRecipientKey(recipient);
        if (!key) return false;
        return getCurrentWechatRecipientAliases().includes(key);
    }

    function isWechatSenderCurrentUser(sender) {
        const key = normalizeWechatRecipientKey(sender);
        if (!key) return false;
        if (['me', '我', '用户', '玩家', 'user', '{{user}}'].includes(key)) return true;
        return getCurrentWechatRecipientAliases().includes(key);
    }

    function parseWechatDateTimeLine(rawValue = '') {
        const raw = String(rawValue || '').trim();
        if (!raw) return { date: '', time: '', weekday: '' };
        const weekdayMatch = raw.match(/(星期[一二三四五六日天]|周[一二三四五六日天])/);
        const weekday = weekdayMatch
            ? weekdayMatch[1].replace(/^周/, '星期').replace('星期天', '星期日')
            : '';
        const match = raw.match(/(\d{1,8}年\s*[0-9]{1,2}月\s*[0-9]{1,2}日)/);
        const timeMatch = raw.match(/(?:^|[^\d])([01]?\d|2[0-3])[:：]([0-5]\d)(?:$|[^\d])/);
        if (!match) return { date: raw, time: '', weekday };
        return {
            date: match[1].replace(/\s+/g, ''),
            time: timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : '',
            weekday
        };
    }

    function normalizeWechatDateText(value = '') {
        const match = String(value || '').match(/(\d{1,8})[-\/年]\s*(\d{1,2})[-\/月]\s*(\d{1,2})\s*日?/);
        if (!match) return String(value || '').trim();
        return `${match[1]}年${String(Number(match[2])).padStart(2, '0')}月${String(Number(match[3])).padStart(2, '0')}日`;
    }

    function extractWechatStoryTimeFallback(text = '') {
        const raw = String(text || '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/｜/g, '|')
            .replace(/／/g, '/');
        const dateMatch = raw.match(/(\d{1,8})[-\/年]\s*(\d{1,2})[-\/月]\s*(\d{1,2})\s*日?/);
        const weekdayMatch = raw.match(/(星期[一二三四五六日天]|周[一二三四五六日天])/);
        const timeMatch = raw.match(/(?:^|[^\d])([01]?\d|2[0-3])[:：]([0-5]\d)(?:$|[^\d])/);
        if (!dateMatch && !weekdayMatch && !timeMatch) return null;
        const weekday = weekdayMatch
            ? weekdayMatch[1].replace(/^周/, '星期').replace('星期天', '星期日')
            : '';
        return {
            date: dateMatch
                ? `${dateMatch[1]}年${String(Number(dateMatch[2])).padStart(2, '0')}月${String(Number(dateMatch[3])).padStart(2, '0')}日`
                : '',
            time: timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : '',
            weekday
        };
    }

    function formatWechatInlineReplyDateTime() {
        const pad = (value) => String(value).padStart(2, '0');
        try {
            const tm = window.VirtualPhone?.timeManager || timeManager;
            tm?.clearCache?.();
            const current = tm?.getCurrentStoryTime?.();
            const date = String(current?.date || '').trim();
            const time = String(current?.time || '').trim().replace('：', ':');
            if (date && /^\d{1,2}:\d{2}$/.test(time)) {
                return `${date}${time}`;
            }
        } catch (e) {
            console.warn('⚠️ [手机快捷回复] 获取剧情时间失败，使用真实时间兜底:', e);
        }

        const now = new Date();
        return `${now.getFullYear()}年${pad(now.getMonth() + 1)}月${pad(now.getDate())}日${pad(now.getHours())}:${pad(now.getMinutes())}`;
    }

    function formatSmsInlineReplyDateTime() {
        const value = formatWechatInlineReplyDateTime();
        const match = value.match(/^(.+?日)\s*(\d{1,2})[:：](\d{2})$/);
        if (!match) return value;
        return `${match[1]} ${match[2].padStart(2, '0')}:${match[3]}`;
    }

    function getWechatRuntimeSnapshot() {
        const chats = [];
        const contacts = [];
        const pushList = (target, list) => {
            if (!Array.isArray(list)) return;
            list.forEach(item => {
                if (item && typeof item === 'object') target.push(item);
            });
        };

        try {
            const data = window.VirtualPhone?.wechatApp?.wechatData;
            pushList(chats, data?.getChatList?.());
            pushList(contacts, data?.getContacts?.());
        } catch (e) { }

        try {
            const data = window.VirtualPhone?.cachedWechatData;
            pushList(chats, data?.getChatList?.());
            pushList(contacts, data?.getContacts?.());
        } catch (e) { }

        try {
            const rawData = storage?.get?.('wechat_data', false);
            if (rawData) {
                const parsed = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                pushList(chats, parsed?.chats);
                pushList(contacts, parsed?.contacts);
            }
        } catch (e) { }

        return { chats, contacts };
    }

    function getWechatKnownGroupByName(name) {
        const key = normalizeWechatRecipientKey(name);
        if (!key) return null;
        const { chats } = getWechatRuntimeSnapshot();
        return chats.find(chat =>
            chat?.type === 'group' &&
            normalizeWechatRecipientKey(chat?.name) === key
        ) || null;
    }

    function isWechatRecipientAllowed(recipient, { contact, chatType } = {}) {
        if (isWechatRecipientCurrentUser(recipient)) return true;

        const recipientKey = normalizeWechatRecipientKey(recipient);
        const contactKey = normalizeWechatRecipientKey(contact);
        if (!recipientKey || !contactKey || recipientKey !== contactKey) return false;

        return chatType === 'group';
    }

    function normalizeWechatGroupMemberKey(value) {
        return String(value || '')
            .trim()
            .replace(/^@/, '')
            .replace(/[「」『』"'“”‘’]/g, '')
            .replace(/\s+/g, '')
            .replace(/[（(][^（）()]*[）)]/g, '')
            .toLowerCase();
    }

    function normalizeWechatGroupSpeakerName(name, members = []) {
        const rawName = String(name || '').trim();
        if (!rawName) return '';
        if (isWechatSenderCurrentUser(rawName)) return rawName;
        const memberList = Array.isArray(members) ? members.map(item => String(item || '').trim()).filter(Boolean) : [];
        if (memberList.includes(rawName)) return rawName;

        const rawKey = normalizeWechatGroupMemberKey(rawName);
        if (!rawKey) return '';
        const exact = memberList.find(item => normalizeWechatGroupMemberKey(item) === rawKey);
        if (exact) return exact;
        return '';
    }

    function shouldDiscardHallucinatedTwoPersonGroup(data) {
        if (String(data?.chatType || '').toLowerCase() !== 'group' || data?.chatTypeSource !== 'explicit') {
            return false;
        }

        const groupNameKey = normalizeWechatChatIdentityKey(data.contact);
        if (!groupNameKey) return false;

        const { chats, contacts } = getWechatRuntimeSnapshot();
        const hasExistingGroup = chats.some(chat =>
            chat?.type === 'group' && normalizeWechatChatIdentityKey(chat?.name) === groupNameKey
        );
        if (hasExistingGroup) return false;

        const hasSameNameSingle = data.hasSameNameSingleInBatch === true
            || chats.some(chat =>
                chat?.type !== 'group' && normalizeWechatChatIdentityKey(chat?.name) === groupNameKey
            )
            || contacts.some(contact =>
                normalizeWechatChatIdentityKey(contact?.name) === groupNameKey
                || normalizeWechatChatIdentityKey(contact?.remark) === groupNameKey
            );
        if (!hasSameNameSingle) return false;

        const peerKeys = new Set([
            ...(Array.isArray(data.members) ? data.members : []),
            ...(Array.isArray(data.messages) ? data.messages.map(message => message?.sender) : [])
        ].map(name => String(name || '').trim())
            .filter(name => name && !isWechatSenderCurrentUser(name))
            .map(normalizeWechatGroupMemberKey)
            .filter(Boolean));

        return peerKeys.size === 1;
    }

    // 🔥 新版：解析轻量级XML格式微信标签（支持 ---联系人--- 分隔多人）
    function parseLightweightWechatTag(text) {
        if (!text || !isPhoneFeatureEnabled()) return [];

        let normalizedText = maskPhoneParserReasoningBlocks(text);
        // 🔥 防御性修复：将 SillyTavern 渲染后的 markdown 链接还原为原始格式
        // 例如 <a href="金额：100元">转账</a> → [转账](金额：100元)
        // 这解决了 [转账](金额：xx元) 等格式被 markdown 引擎吞掉的问题
        normalizedText = normalizedText.replace(/<a[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/gi, '[$2]($1)');
        // 兼容被转义后的微信标签，但不要把消息正文里的 HTML 实体还原成真实标签。
        // 外部酒馆正则/Markdown 可能会把正文里的 <style> 等内容实体化；这里若全量解码，会污染小手机 DOM。
        normalizedText = decodePhoneTagBoundaryEntities(normalizedText, ['wechat']);

        const results = [];
        const textStoryTime = (() => {
            try {
                const tm = window.VirtualPhone?.timeManager || timeManager;
                return tm?.parseStatusbar?.(normalizedText) || extractWechatStoryTimeFallback(normalizedText);
            } catch (e) {
                return extractWechatStoryTimeFallback(normalizedText);
            }
        })();

        // 1. 检查空标签 <wechat></wechat> - 面对面对话或离线
        WECHAT_EMPTY_REGEX.lastIndex = 0;
        const emptyMatch = normalizedText.match(WECHAT_EMPTY_REGEX);
        if (emptyMatch && emptyMatch.length > 0) {
            // 检查是否只有空标签，没有其他内容
            const contentMatch = normalizedText.match(WECHAT_TAG_REGEX_SINGLE);
            const hasContentTags = !!String(contentMatch?.[1] || '').trim();
            if (!hasContentTags) {
                return [{ type: 'empty', status: 'online' }];
            }
        }

        // 2. 解析完整消息标签 <wechat>内容</wechat>
        WECHAT_TAG_REGEX_NEW.lastIndex = 0;
        let match;

        while ((match = WECHAT_TAG_REGEX_NEW.exec(normalizedText)) !== null) {
            const isOfflineCommentTag = /<!--/.test(match[0]);
            let content = extractWechatTagPayload(match[0]) || stripWechatCommentWrapper(match[1]);
            let tagMessageOrder = 0;

            if (!content) {
                continue;
            }

            // 🔥 核心修复：清洗酒馆 Markdown 渲染残留的恶心实体符，避免正则瘫痪
            content = content
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<\/p\s*>/gi, '\n')
                .replace(/<\/div\s*>/gi, '\n')
                .replace(/<p[^>]*>/gi, '')
                .replace(/<div[^>]*>/gi, '')
                .replace(/\r\n/g, '\n')
                .replace(/&nbsp;/gi, ' ')     // 清除空格实体
                .replace(/&amp;/gi, '&')      // 普通文本实体还原，但保留 &lt; / &gt; 防止 HTML 污染
                .replace(/\u200B/g, '')       // 移除零宽字符
                .replace(/^\s*[\r\n]/gm, ''); // 移除多余的空行

            // 🔥 兼容：AI 直接照抄模板变量时，避免 date 字段残留占位符干扰解析
            content = content.replace(/\{\{STORY_DATE\}\}/gi, '');
            const fileTokens = tokenizeWechatFiles(content);
            content = fileTokens.text;
            const wangxiangTaskTokens = tokenizeWangxiangTaskTags(content, {
                tokenPrefix: 'ST_PHONE_OFFLINE_WANGXIANG_TASK',
                idPrefix: 'wechat-invitation',
                source: 'wechat_offline'
            });
            content = wangxiangTaskTokens.text;

            // 🔥🔥🔥 改用更可靠的解析方式：逐行解析
            const lines = content.split('\n');

            let currentContact = null;
            let currentChatType = 'single';
            let currentChatTypeSource = 'inferred';
            let currentDate = null;
            let currentTime = null;
            let currentWeekday = null;
            let currentRecipient = null;
            let currentRecipientExplicit = false;
            let currentMessages = [];
            let groupMembers = [];
            let knownGroupMembers = [];

            const pushCurrentMessage = (message) => {
                const token = String(message?.content || '').trim();
                const taskSpecial = fileTokens.tokenMap.get(token) || wangxiangTaskTokens.tokenMap.get(token);
                if (taskSpecial) {
                    currentMessages.push({
                        ...message,
                        ...taskSpecial,
                        sender: taskSpecial.sender || message.sender,
                        content: taskSpecial.content
                    });
                    return;
                }
                parseMessageType(message);
                currentMessages.push(message);
            };

            // 🔥 辅助函数：保存当前联系人的消息
            const saveCurrentContact = () => {
                if (currentContact && currentMessages.length > 0) {
                    const allowedGroupMembers = Array.from(new Set((knownGroupMembers.length > 0 ? knownGroupMembers : groupMembers).filter(Boolean)));
                    let messagesToSave = currentMessages;
                    if (currentChatType === 'group' && allowedGroupMembers.length > 0) {
                        messagesToSave = currentMessages
                            .map((msg) => {
                                const normalizedSender = normalizeWechatGroupSpeakerName(msg.sender, allowedGroupMembers);
                                if (!normalizedSender) {
                                    console.warn('⚠️ [微信] 已丢弃非群成员发言:', {
                                        group: currentContact,
                                        sender: msg.sender,
                                        allowed: allowedGroupMembers
                                    });
                                    return null;
                                }
                                return { ...msg, sender: normalizedSender };
                            })
                            .filter(Boolean);
                        if (messagesToSave.length === 0) return;
                    }

                    const shouldCheckRecipient = isOfflineCommentTag || currentRecipientExplicit;
                    if (shouldCheckRecipient && !isWechatRecipientAllowed(currentRecipient, {
                        contact: currentContact,
                        chatType: currentChatType
                    })) {
                        if (isWechatSenderCurrentUser(currentContact) && currentRecipient) {
                            const recipientGroup = getWechatKnownGroupByName(currentRecipient);
                            currentContact = currentRecipient;
                            if (recipientGroup) {
                                knownGroupMembers = Array.isArray(recipientGroup.members) ? [...recipientGroup.members] : [];
                            }
                            messagesToSave = messagesToSave.map(msg => ({ ...msg, sender: 'me', preserveContentPrefix: true }));
                        } else {
                            console.warn('⚠️ [微信] 跳过非用户接收人的线下微信消息:', {
                                contact: currentContact,
                                recipient: currentRecipient || '(未填写)'
                            });
                            return;
                        }
                    }

                    const orderedMessages = messagesToSave.map(msg => ({
                        ...msg,
                        sourceOrder: tagMessageOrder++
                    }));

                    results.push({
                        type: 'wechat_message',
                        contact: currentContact,
                        chatType: currentChatType,
                        chatTypeSource: currentChatTypeSource,
                        sourceIndex: match.index,
                        date: currentDate || textStoryTime?.date || '',
                        weekday: currentWeekday || (
                            (!currentDate || normalizeWechatDateText(currentDate) === normalizeWechatDateText(textStoryTime?.date)) ? textStoryTime?.weekday : ''
                        ),
                        recipient: currentRecipient || '',
                        messages: orderedMessages,
                        members: currentChatType === 'group' ? allowedGroupMembers : [],
                        status: 'online',
                        notification: `${currentContact}: ${messagesToSave[0].content.substring(0, 20)}...`
                    });
                }
            };

            for (const line of lines) {
                // 行内容错：去除残余 HTML 包裹，避免 ---联系人--- 无法命中
                const trimmedLine = String(line || '').replace(/<[^>]*>/g, ' ').trim();
                if (!trimmedLine) continue;

                // 🔥🔥🔥 检测联系人/群名分隔行
                // 兼容：---张三--- / ——张三—— / －－张三－－ / ──张三── / ___张三___
                const contactHeaderMatch = /^(?:-{3,}|—{2,}|－{2,}|─{2,}|━{2,}|_{3,})\s*(.+?)\s*(?:-{3,}|—{2,}|－{2,}|─{2,}|━{2,}|_{3,})$/.exec(trimmedLine);
                const emptyContactHeaderMatch = /^(?:-{3,}|—{2,}|－{2,}|─{2,}|━{2,}|_{3,})$/.exec(trimmedLine);
                if (contactHeaderMatch || emptyContactHeaderMatch) {
                    // 先保存之前的联系人
                    saveCurrentContact();

                    // 开始新联系人/群
                    currentContact = contactHeaderMatch ? contactHeaderMatch[1].trim() : getCurrentWechatRecipientFallbackName();
                    currentChatType = 'single'; // 默认单聊，等解析到 type:group 再改
                    currentChatTypeSource = 'inferred';
                    currentDate = null;
                    currentTime = null;
                    currentWeekday = null;
                    currentRecipient = null;
                    currentRecipientExplicit = false;
                    currentMessages = [];
                    groupMembers = [];
                    const knownGroup = getWechatKnownGroupByName(currentContact);
                    knownGroupMembers = Array.isArray(knownGroup?.members) ? [...knownGroup.members] : [];
                    continue;
                }

                // 解析 type: 属性
                if (trimmedLine.startsWith('type:') || trimmedLine.startsWith('type：')) {
                    currentChatType = trimmedLine.substring(5).trim();
                    currentChatTypeSource = 'explicit';
                    continue;
                }

                // 解析 date: 属性
                if (trimmedLine.startsWith('date:') || trimmedLine.startsWith('date：')) {
                    const parsedDateTime = parseWechatDateTimeLine(trimmedLine.substring(5));
                    currentDate = parsedDateTime.date || trimmedLine.substring(5).trim();
                    currentTime = parsedDateTime.time || currentTime;
                    currentWeekday = parsedDateTime.weekday || currentWeekday;
                    if (parsedDateTime.time) {
                        currentMessages.forEach(msg => {
                            if (!msg.time) msg.time = parsedDateTime.time;
                        });
                    }
                    continue;
                }

                // 解析接收人：线下转线上时只允许同步发给 user/酒馆用户名/小手机微信里用户自己的昵称的消息
                const recipientMatch = /^(?:接收人|收信人|recipient|receiver)\s*[:：]\s*(.*)$/i.exec(trimmedLine);
                if (recipientMatch) {
                    currentRecipient = normalizeWechatRecipientOrFallback(recipientMatch[1]);
                    currentRecipientExplicit = true;
                    continue;
                }

                // 🔥 兼容旧版 from: 属性（单联系人格式）
                if (trimmedLine.startsWith('from:') || trimmedLine.startsWith('from：')) {
                    saveCurrentContact();
                    currentContact = trimmedLine.substring(5).trim();
                    currentChatType = 'single';
                    currentChatTypeSource = 'explicit';
                    currentTime = null;
                    currentWeekday = null;
                    currentRecipient = null;
                    currentRecipientExplicit = false;
                    currentMessages = [];
                    groupMembers = [];
                    knownGroupMembers = [];
                    continue;
                }

                // 🔥🔥🔥 群聊格式：[21:30] 发送者: 消息内容 / 发送者: 消息内容
                // 单聊格式没有发送者前缀，避免把“今日14:00...”中的冒号误判为姓名分隔符。
                const parseGroupSenderPrefix = currentChatType === 'group' && !isWechatSenderCurrentUser(currentContact);
                const senderMatch = parseGroupSenderPrefix
                    ? /^\[((?:\d{1,2}[:：]\d{2}(?:[:：]\d{2})?(?:[AaPp][Mm])?|HH[:：]MM|\d{1,4}))\]\s*([^:：]{1,40})[：:]\s*(.+)$/.exec(trimmedLine)
                    : null;
                const groupSimpleSenderMatch = !senderMatch && parseGroupSenderPrefix
                    ? /^([^:：]{1,40})[：:]\s*(.+)$/.exec(trimmedLine)
                    : null;

                if (senderMatch || groupSimpleSenderMatch) {
                    const msgTime = senderMatch ? senderMatch[1] : '';
                    const msgSender = (senderMatch ? senderMatch[2] : groupSimpleSenderMatch[1]).trim();
                    let msgContent = (senderMatch ? senderMatch[3] : groupSimpleSenderMatch[2]).trim();
                    let quote = null;

                    // 🔥 提取引用格式：「引用 xxx: yyy」
                    const quoteMatch = msgContent.match(/^「引用\s+([^:：]+)[:：]\s*([^」]+)」\s*(.*)$/);
                    if (quoteMatch) {
                        quote = { sender: quoteMatch[1].trim(), content: quoteMatch[2].trim() };
                        msgContent = quoteMatch[3].trim();
                    }

                    // 记录显式/已知群聊的成员候选，但不据此推断聊天类型。
                    if (!groupMembers.includes(msgSender)) {
                        groupMembers.push(msgSender);
                    }

                    const msgObj = {
                        time: msgTime,
                        sender: msgSender,
                        content: msgContent,
                        type: 'text',
                        quote: quote  // 🔥 携带引用信息
                    };
                    pushCurrentMessage(msgObj);
                    continue;
                }

                // 🔥 简单格式：[21:30] 消息内容（单聊）
                const timeMatch = /^\[((?:\d{1,2}[:：]\d{2}(?:[:：]\d{2})?(?:[AaPp][Mm])?|HH[:：]MM|\d{1,4}))\]\s*(.+)$/.exec(trimmedLine);
                if (timeMatch) {
                    let msgContent = timeMatch[2].trim();
                    let quote = null;

                    // 🔥 提取引用格式：「引用 xxx: yyy」
                    const quoteMatch = msgContent.match(/^「引用\s+([^:：]+)[:：]\s*([^」]+)」\s*(.*)$/);
                    if (quoteMatch) {
                        quote = { sender: quoteMatch[1].trim(), content: quoteMatch[2].trim() };
                        msgContent = quoteMatch[3].trim();
                    }

                    const msgObj = {
                        time: timeMatch[1],
                        sender: currentContact,
                        content: msgContent,
                        type: 'text',
                        quote: quote  // 🔥 携带引用信息
                    };
                    pushCurrentMessage(msgObj);
                    continue;
                }

                // 🔥 无时间前缀的纯文本消息（现实模式）
                if (currentContact && trimmedLine) {
                    let msgContent = trimmedLine;
                    let quote = null;

                    // 🔥 提取引用格式：「引用 xxx: yyy」
                    const quoteMatch = msgContent.match(/^「引用\s+([^:：]+)[:：]\s*([^」]+)」\s*(.*)$/);
                    if (quoteMatch) {
                        quote = { sender: quoteMatch[1].trim(), content: quoteMatch[2].trim() };
                        msgContent = quoteMatch[3].trim();
                    }

                    const msgObj = {
                        time: currentTime || undefined,
                        sender: currentContact,
                        content: msgContent,
                        type: 'text',
                        quote: quote  // 🔥 携带引用信息
                    };
                    const parsedCurrentDateTime = parseWechatDateTimeLine(currentDate);
                    if (parsedCurrentDateTime.time) {
                        msgObj.time = parsedCurrentDateTime.time;
                        currentDate = parsedCurrentDateTime.date || currentDate;
                        currentWeekday = parsedCurrentDateTime.weekday || currentWeekday;
                    }
                    pushCurrentMessage(msgObj);
                }
            }

            // 保存最后一个联系人的消息
            saveCurrentContact();
        }

        return results;
    }

    // 🔧 辅助函数：解析消息类型
    function parseMessageType(msgObj) {
        const content = msgObj.content;
        const paymentAction = parseWechatPaymentAction(content);
        if (paymentAction) { Object.assign(msgObj, paymentAction); return; }
        const file = parseWechatFile(content);
        if (file) { Object.assign(msgObj, file); return; }

        // [拨打微信语音] / [拨打微信群语音] / [发起群视频通话]（兼容全角方括号【】）
        const wechatCallMatch = String(content || '').match(/[［\[]\s*(?:拨打|发起)\s*(?:微信)?(群)?(语音|视频)(?:通话)?\s*[］\]]|【\s*(?:拨打|发起)\s*(?:微信)?(群)?(语音|视频)(?:通话)?\s*】/);
        if (wechatCallMatch) {
            const callLabel = wechatCallMatch[2] || wechatCallMatch[4];
            const isGroupCall = Boolean((wechatCallMatch[1] || wechatCallMatch[3] || '').trim());
            msgObj.type = 'incoming_call';
            msgObj.callType = callLabel === '视频' ? 'video' : 'voice';
            msgObj.isGroupCall = isGroupCall;
            return;
        }

        const honeyInviteMatch = HONEY_INVITE_TAG_REGEX.exec(String(content || '').trim());
        if (honeyInviteMatch) {
            msgObj.type = 'honey_invite';
            msgObj.honeyInviteStatus = String(honeyInviteMatch[1] || '等待中...').trim() || '等待中...';
            msgObj.content = '[蜜语]';
            return;
        }

        // [用户照片/个人图片/图片/视频](描述) / [用户照片/个人图片/图片/视频]（描述）
        // 兼容线下同步里把说话人留在正文中的格式：张三：[个人图片]（tag）
        const imageMatch = /^(?:(.{1,40})[：:]\s*)?\[(用户照片|个人图片|图片|视频)\]\s*([\s\S]+?)\s*$/.exec(String(content || '').trim());
        if (imageMatch) {
            const inlineSender = String(imageMatch[1] || '').trim();
            const promptText = String(imageMatch[3] || '').trim();
            if (inlineSender) msgObj.sender = inlineSender;
            msgObj.type = 'image_prompt';
            msgObj.mediaType = imageMatch[2]; // 记录是图片还是视频
            msgObj.usePersonalReference = imageMatch[2] === '个人图片';
            msgObj.useUserReference = imageMatch[2] === '用户照片';
            msgObj.imagePrompt = promptText;
            msgObj.content = promptText;
            return;
        }

        // [语音条]内容 / [语音条](内容) / [语音条]（内容）/ 【语音条】内容，兼容旧 [语音] 写法
        const newVoiceMatch = /^(?:\[\s*(?:语音条|语音)\s*\]|【\s*(?:语音条|语音)\s*】)\s*[:：]?\s*(.+)$/i.exec(String(content || '').trim());
        if (newVoiceMatch) {
            const parsedVoice = parseWechatVoiceContent(newVoiceMatch[1]);
            msgObj.type = 'voice';
            msgObj.voiceText = parsedVoice.voiceText;
            msgObj.innerThought = parsedVoice.innerThought;
            // 自动计算秒数：每3个字1秒，最少2秒，最多60秒
            let seconds = Math.ceil((msgObj.voiceText || '语音').length / 3);
            seconds = Math.max(2, Math.min(seconds, 60));
            msgObj.duration = seconds + '"'; // 微信真实的秒数符号是双引号
            return;
        }


        const normalizeStickerDirectImageUrl = (rawUrl) => {
            const value = String(rawUrl || '').trim();
            if (!value) return '';
            const normalized = value.startsWith('//') ? `https:${value}` : value;
            if (!/^https?:\/\//i.test(normalized)) return '';
            try {
                const urlObj = new URL(normalized);
                if (!/^https?:$/i.test(urlObj.protocol)) return '';
                if (!/\.(?:png|jpe?g|gif|webp|avif|bmp|svg)(?:$|[?#])/i.test(urlObj.pathname)) return '';
                return urlObj.href;
            } catch (e) {
                return '';
            }
        };
        const normalizeStickerLabel = (value) => String(value || '')
            .trim()
            .toLowerCase()
            .replace(/[【】\[\]（）(){}<>《》「」『』"'“”‘’]/g, '')
            .replace(/\s+/g, '');
        const reservedStickerLabels = new Set([
            '表情包',
            '用户照片',
            '个人图片',
            '图片',
            '视频',
            '红包',
            '转账',
            '定位',
            '语音',
            '语音条',
            '音乐',
            '蜜语'
        ].map(normalizeStickerLabel));

        // [表情包](描述或图片URL) / [表情包]（描述或图片URL）
        const stickerMatch = /^\[表情包\]\s*[（(]\s*([^)）]+?)\s*[)）]\s*$/.exec(content);
        if (stickerMatch) {
            const stickerKeyword = stickerMatch[1].trim();
            msgObj.type = 'sticker';
            msgObj.keyword = stickerKeyword;
            msgObj.stickerUrl = normalizeStickerDirectImageUrl(stickerKeyword);
            return;
        }
        const namedStickerMatch = /^\[([^\]\r\n]{1,40})\]\s*[（(]\s*((?:https?:)?\/\/[^)）\s]+)\s*[)）]\s*$/i.exec(String(content || '').trim());
        if (namedStickerMatch) {
            const stickerLabel = String(namedStickerMatch[1] || '').trim();
            const stickerUrl = normalizeStickerDirectImageUrl(namedStickerMatch[2]);
            if (stickerLabel && stickerUrl && !reservedStickerLabels.has(normalizeStickerLabel(stickerLabel))) {
                msgObj.type = 'sticker';
                msgObj.keyword = stickerLabel;
                msgObj.stickerUrl = stickerUrl;
                return;
            }
        }

        if (content.startsWith('[群红包')) {
            const groupPacket = parseWechatGroupRedPacket(content);
            if (groupPacket) { Object.assign(msgObj, groupPacket); return; }
        }

        // [红包] (支持多种格式)
        if (content.startsWith('[红包]')) {
            msgObj.type = 'redpacket';
            const amtMatch = content.match(/¥?\s*([\d.]+)\s*[元块]?/);
            msgObj.amount = amtMatch ? amtMatch[1] : '88.88';
            const textMatch = content.match(/\(([^)]+)\)/);
            let wish = textMatch ? textMatch[1] : '';
            wish = wish.replace(/金额[：:]\s*[\d.]+[元块]?/, '').replace(/^[,，\s]+/, '').trim();
            msgObj.wish = wish || '恭喜发财，大吉大利';
            return;
        }

        // 兼容历史/上下文摘要被 AI 原样复述的格式：[转账 ¥100.00]（状态：未收款）
        const transferSummaryMatch = String(content || '').trim().match(/^\[\s*转账\s*[¥￥]\s*([\d,]+(?:\.\d+)?)\s*元?\s*\]\s*(?:[（(]\s*状态\s*[：:]\s*(未收款|待收款|已收款|已退回)\s*[）)])?\s*$/);
        if (transferSummaryMatch) {
            const amount = Number.parseFloat(String(transferSummaryMatch[1] || '').replace(/,/g, ''));
            const statusText = String(transferSummaryMatch[2] || '').trim();
            if (Number.isFinite(amount)) {
                msgObj.type = 'transfer';
                msgObj.amount = amount.toFixed(2);
                msgObj.status = statusText === '已收款'
                    ? 'received'
                    : (statusText === '已退回' ? 'refunded' : 'sent');
                msgObj.desc = '转账给你';
                msgObj.remark = msgObj.desc;
                msgObj.content = `[转账] ¥${amount.toFixed(2)}`;
                return;
            }
        }

        // [转账] (支持多种格式)
        if (content.startsWith('[转账]')) {
            msgObj.type = 'transfer';
            const amtMatch = content.match(/¥?\s*([\d.]+)\s*[元块]?/);
            msgObj.amount = amtMatch ? amtMatch[1] : '500.00';
            const textMatch = content.match(/\(([^)]+)\)/);
            let desc = textMatch ? textMatch[1] : '';
            desc = desc.replace(/金额[：:]\s*[\d.]+[元块]?/, '').replace(/^[,，\s]+/, '').trim();
            // 🔥 注意：统一使用 desc 字段，适配 chat-view 的渲染
            msgObj.desc = desc || '转账给你';
            msgObj.remark = msgObj.desc; // 兼容旧版
            return;
        }
    }

    // 🔥 新增：处理手机标签数据
    function handlePhoneTag(tagData) {
        if (!tagData || !tagData.type) return;

        switch (tagData.type) {
            case 'wechat_message':
                handleWechatTagData(tagData);
                break;

            case 'wechat_contacts':
                handleContactsUpdate(tagData);
                break;

            case 'notification':
                if (tagData.title && tagData.content) {
                    showUnifiedPhoneNotification(tagData.title, tagData.content, tagData.icon || '📱');
                }
                break;

            default:
                console.warn('⚠️ 未知的手机标签类型:', tagData.type);
        }
    }

    // 🔥 处理微信消息标签数据（使用AI输出的时间更新全局时间）
    function handleWechatTagData(data) {
        if (!data.contact || !data.messages) {
            console.warn('⚠️ 微信消息数据不完整:', data);
            return;
        }

        if (shouldDiscardHallucinatedTwoPersonGroup(data)) {
            console.warn('⚠️ [微信] 已拦截与单聊同名的 AI 误造二人群聊:', {
                group: data.contact,
                members: data.members
            });
            return;
        }

        // 🔥 优先使用 AI 输出的日期，其次用剧情时间
        let baseDate = data.date || '2044年10月28日';

        // 🔥 从消息中获取最新的时间（优先使用消息自带的时间）
        let baseTime = '21:30';
        if (data.messages.length > 0) {
            // 找到消息中最晚的时间
            const lastMsg = data.messages[data.messages.length - 1];
            if (lastMsg.time && lastMsg.time.match(/^\d{1,2}:\d{2}$/)) {
                baseTime = lastMsg.time;
            }
        }

        // 🔥 更新全局剧情时间（关键！）- 按需加载 TimeManager
        loadTimeManager().then(tm => {
            try {
                if (tm && tm.setTime) {
                    // 🔥 修复：优先使用正文/微信标签里的剧情星期，防止跨天后被日期公式覆盖
                    const current = tm.getCurrentStoryTime();
                    let passWeekday = data.weekday || null;

                    // 如果日期没变且本次标签没给星期，继承原有的自定义星期几
                    if (!passWeekday && current && current.date && baseDate && current.date.trim() === baseDate.trim()) {
                        passWeekday = current.weekday;
                    }

                    tm.setTime(baseTime, baseDate, passWeekday);
                    checkCalendarScheduleReminders(tm.getCurrentStoryTime?.());

                    // 🔥 时间更新后立即刷新状态栏
                    if (phoneShell && phoneShell.updateStatusBarTime) {
                        phoneShell.updateStatusBarTime();
                    }
                }
            } catch (e) {
                console.warn('⚠️ 更新全局时间失败:', e);
            }
        }).catch(e => {
            console.warn('⚠️ 加载 TimeManager 失败:', e);
        });

        // 🔥🔥🔥 关键修复：无论微信APP是否打开，都先存储消息 🔥🔥🔥

        // 1️⃣ 直接操作数据层（不依赖微信APP）
        const context = getContext();
        const charId = context?.characterId || 'default';
        const chatId = context?.chatId || 'default';
        const conversationId = getCurrentTavernConversationIdentity(context);

        // 导入 WechatData（使用单例模式，确保消息被存储）
        import('./apps/wechat/wechat-data.js?v=20261120-story-call-end').then(async module => {
            let wechatData;

            if (getCurrentTavernConversationIdentity() !== conversationId) {
                console.warn('⚠️ 微信消息解析期间会话已切换，丢弃旧会话回调');
                return;
            }

            // 🔥🔥🔥 关键修复：确保 VirtualPhone 对象存在！🔥🔥🔥
            if (!window.VirtualPhone) window.VirtualPhone = {};

            // 角色卡或聊天文件任一变化，都必须重建 WechatData 实例。
            if (_lastWechatConversationId && _lastWechatConversationId !== conversationId) {
                console.warn('⚠️ 微信会话身份变更，清空缓存防止串味:', _lastWechatConversationId, '->', conversationId);
                if (window.VirtualPhone) {
                    window.VirtualPhone.wechatApp = null;
                    window.VirtualPhone.cachedWechatData = null;
                }
                window.currentWechatApp = null;
                window.ggp_currentWechatApp = null;
            }
            _lastWechatConversationId = conversationId;

            // 🔥🔥🔥 核心修复：确保全局只有一个 WechatData 实例，防止数据分叉！🔥🔥🔥
            // 优先级：cachedWechatData > wechatApp.wechatData > 新建
            if (!window.VirtualPhone.cachedWechatData) {
                // 如果 cachedWechatData 不存在，检查 wechatApp 是否有实例
                if (window.VirtualPhone.wechatApp && window.VirtualPhone.wechatApp.wechatData) {
                    window.VirtualPhone.cachedWechatData = window.VirtualPhone.wechatApp.wechatData;
                } else {
                    window.VirtualPhone.cachedWechatData = new module.WechatData(storage);
                }
            }
            // 确保 wechatApp 也使用同一个实例
            if (window.VirtualPhone.wechatApp && window.VirtualPhone.wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
            }
            wechatData = window.VirtualPhone.cachedWechatData;

            const stripWechatBlockedMarker = (name) => String(name || '').trim().replace(/\s*[（(]\s*已拉黑\s*[）)]\s*$/g, '').trim();
            const normalizeWechatName = (name) => stripWechatBlockedMarker(name).replace(/\s+/g, '').toLowerCase();
            const rawContactName = String(data.contact || '').trim();
            const resolvedContactName = stripWechatBlockedMarker(rawContactName);
            const contactLookupKey = normalizeWechatName(resolvedContactName);
            const parsedAsGroupType = data.chatType === 'group';
            const effectiveIsGroupChat = parsedAsGroupType;
            const isBlockedContact = (contact) => !!contact?.blocked;

            // 🔥🔥🔥 群聊处理：群聊不需要添加到联系人，直接找/创建群聊天 🔥🔥🔥
            let existingContact = null;
            if (!effectiveIsGroupChat) {
                // 单聊：确保联系人存在（自动添加到通讯录）
                existingContact = wechatData.findContactByAlias?.(resolvedContactName)
                    || wechatData.findContactByAlias?.(rawContactName);
                if (isBlockedContact(existingContact)) {
                    console.warn('⚠️ [微信] 已丢弃被拉黑好友的线下消息:', rawContactName);
                    return;
                }
                if (!existingContact) {
                    const newContactId = `contact_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                    existingContact = wechatData.addContact({
                        id: newContactId,
                        name: resolvedContactName || rawContactName,
                        avatar: data.avatar || '👤',
                        remark: '',
                        relation: '',
                        letter: wechatData.getFirstLetter(resolvedContactName || rawContactName)
                    });
                }
                if (isBlockedContact(existingContact)) {
                    console.warn('⚠️ [微信] 已丢弃被拉黑好友的线下消息:', rawContactName);
                    return;
                }
            }
            const displayContactName = effectiveIsGroupChat
                ? rawContactName
                : (wechatData.getContactDisplayName?.(existingContact) || existingContact?.remark || existingContact?.name || resolvedContactName || rawContactName);

            // 🔥🔥🔥 关键修复：按联系人名字和类型查找现有聊天，避免重复创建 🔥🔥🔥
            // 1. 先按名字和类型查找（最精确）
            let chat = wechatData.getChatList().find(c =>
                normalizeWechatName(c.name) === contactLookupKey &&
                (effectiveIsGroupChat ? c.type === 'group' : c.type !== 'group')
            );

            // 2. 如果按名字+类型找不到，再按名字查找（兼容旧数据）
            if (!chat) {
                const sameNameChats = wechatData.getChatList().filter(c => normalizeWechatName(c.name) === contactLookupKey);
                const compatibleSameNameChats = sameNameChats.filter(c =>
                    effectiveIsGroupChat ? c.type === 'group' : c.type !== 'group'
                );
                if (compatibleSameNameChats.length === 1) {
                    chat = compatibleSameNameChats[0];
                }
            }

            // 3. 如果按名字找不到，再按 contactId 查找（单聊）
            if (!chat && existingContact) {
                chat = wechatData.getChatByContactId(existingContact.id);
            }

            // 4. 都找不到，才创建新聊天（🔥 必须有实际消息才允许创建，防止幽灵空会话）
            if (!chat && data.messages && data.messages.length > 0) {
                const newChatId = `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                chat = wechatData.createChat({
                    id: newChatId,
                    contactId: existingContact?.id,
                    name: displayContactName,
                    type: effectiveIsGroupChat ? 'group' : 'single',
                    avatar: data.avatar || existingContact?.avatar || (effectiveIsGroupChat ? '👥' : '👤'),
                    members: effectiveIsGroupChat ? (data.members || []) : []
                });
                
                // 🛡️ 核心护盾：强行在创建会话时，给内存注入一个空数组，并锁定懒加载开关！
                // 这样后续的 addMessage 绝不会去硬盘里读空数据来覆盖它！
                wechatData.data.messages[newChatId] = [];
                wechatData._messagesLoaded[newChatId] = true;
                
            } else if (chat) {
                // 群聊只由当前标签中的 type:group 决定，这里同步显式声明的会话类型。
                if (effectiveIsGroupChat && chat.type !== 'group') {
                    chat.type = 'group';
                    chat.members = data.members || [];
                } else if (effectiveIsGroupChat && Array.isArray(data.members) && data.members.length > 0) {
                    const mergedMembers = Array.from(new Set([
                        ...(Array.isArray(chat.members) ? chat.members : []),
                        ...data.members
                    ].map(item => String(item || '').trim()).filter(Boolean)));
                    chat.members = mergedMembers;
                } else if (!effectiveIsGroupChat && existingContact?.name) {
                    chat.contactId = existingContact.id || chat.contactId;
                    chat.name = wechatData.getContactDisplayName?.(existingContact) || existingContact.remark || existingContact.name;
                }
            }

            // 🔥 防幽灵：如果没有找到也没有创建聊天（无消息数据），直接返回
            if (!chat) return;

            // 🔥 存储所有消息（带防重复计数）
            let newMessagesAdded = 0;
            // 🔥 累计时间偏移（分钟），用于批量消息的时间递增
            let accumulatedMinutes = 0;
            let hasIncomingCall = false;
            let resolvedOfflineCall = null;
            let incomingCallType = 'voice';
            let outgoingCallPending = false;
            let queuedAiLines = [];

            // 🔥 先获取全局最新时间作为基准（跨所有会话）
            const timeManager = window.VirtualPhone?.timeManager;
            let referenceTime = baseTime;

            if (timeManager) {
                const globalTime = timeManager.getCurrentStoryTime();
                if (globalTime && globalTime.time && /^\d{1,2}:\d{2}$/.test(globalTime.time)) {
                    referenceTime = globalTime.time;
                }
            }

            // 🔥 再检查当前会话的最后一条消息时间，取较晚的
            const existingMessages = wechatData.getMessages(chat.id);
            if (existingMessages && existingMessages.length > 0) {
                const lastExisting = existingMessages[existingMessages.length - 1];
                if (lastExisting.time && /^\d{1,2}:\d{2}$/.test(lastExisting.time)) {
                    const [lastHour, lastMin] = lastExisting.time.split(':').map(Number);
                    const [refHour, refMin] = referenceTime.split(':').map(Number);
                    if (lastHour * 60 + lastMin > refHour * 60 + refMin) {
                        referenceTime = lastExisting.time;
                    }
                }
            }

            const chatMemberNames = Array.isArray(chat?.members)
                ? chat.members.map(item => String(item || '').trim()).filter(Boolean)
                : [];
            const parsedMemberNames = Array.isArray(data?.members)
                ? data.members.map(item => String(item || '').trim()).filter(Boolean)
                : [];
            const allowedGroupSpeakerNames = effectiveIsGroupChat
                ? Array.from(new Set((chatMemberNames.length > 0 ? chatMemberNames : parsedMemberNames)))
                : [];
            const cleanUserReplyEnabled = isWechatOfflineUserReplyCleanEnabled();

            let paymentView = null;
            if (data.messages.some(message => message.type === 'payment_action')) {
                const { ChatView } = await import('./apps/wechat/chat-view.js?v=20261230-snapshot-reopen');
                if (getCurrentTavernConversationIdentity() !== conversationId) return;
                paymentView = Object.create(ChatView.prototype);
                paymentView.app = { wechatData, currentChat: chat };
            }

            data.messages.forEach((msg, index) => {
                if (hasIncomingCall) {
                    const queuedLine = String(msg.content || '').trim();
                    if (queuedLine) {
                        queuedAiLines.push(queuedLine);
                    }
                    return;
                }

                if (msg.type === 'incoming_call') {
                    hasIncomingCall = true;
                    incomingCallType = msg.callType === 'video' ? 'video' : 'voice';
                    outgoingCallPending = isWechatSenderCurrentUser(msg.sender);
                    return;
                }

                // 🔥🔥🔥 关键修复：优先使用消息自带的时间，而不是自动计算 🔥🔥🔥
                let finalTime = msg.time;

                // 只有当消息没有时间时，才计算递增时间
                if (!finalTime || !finalTime.match(/^\d{1,2}:\d{2}$/)) {
                    // 🔥 慢速步进：避免 AI 一次多条消息把时间推得过快
                    let minutesToAdd = 1;
                    if (msg.type === 'voice') {
                        const durationSeconds = Number.parseInt(String(msg.duration || '').replace(/[^\d]/g, ''), 10)
                            || Math.ceil(String(msg.voiceText || msg.content || '语音').length / 3)
                            || 2;
                        minutesToAdd = Math.ceil(Math.max(2, durationSeconds) / 60);
                    } else if (timeManager && typeof timeManager.getWechatMessageMinutesToAdd === 'function') {
                        minutesToAdd = timeManager.getWechatMessageMinutesToAdd(msg.content, { inBatch: true });
                    } else {
                        const contentLength = String(msg.content || '').trim().length;
                        minutesToAdd = contentLength <= 12 ? 0 : 1;
                    }
                    minutesToAdd = Math.max(0, Number(minutesToAdd) || 0);

                    // 累加到总偏移
                    accumulatedMinutes += minutesToAdd;

                    // 基于 referenceTime 加上累计偏移计算新时间
                    const [hour, minute] = referenceTime.split(':').map(Number);
                    const totalMinutes = hour * 60 + minute + accumulatedMinutes;
                    const newHour = Math.floor(totalMinutes / 60) % 24;
                    const newMinute = totalMinutes % 60;
                    finalTime = `${String(newHour).padStart(2, '0')}:${String(newMinute).padStart(2, '0')}`;
                }

                // 🔥 同步更新全局时间，确保跨会话也能递增
                if (timeManager && timeManager.setTime) {
                    try {
                        timeManager.setTime(finalTime, msg.callEndDate || data.date || baseDate, data.weekday || null);
                        checkCalendarScheduleReminders(timeManager.getCurrentStoryTime?.());
                    } catch (e) {
                        // 忽略错误
                    }
                }

                // 🔥 修复：去除消息内容开头的 "发送者: " 或 "发送者：" 前缀
                let cleanContent = msg.content;

                // 🔥🔥🔥 群聊消息：使用消息中的 sender 字段
                let messageSender = displayContactName;  // 单聊统一使用昵称，群聊使用群名
                let senderAvatar = data.avatar || '👤';
                const rawMsgSender = String(msg?.sender || '').trim();
                const msgSenderIsCurrentUser = !!rawMsgSender && isWechatSenderCurrentUser(rawMsgSender);

                if (effectiveIsGroupChat && msg.sender) {
                    // 群聊消息，使用每条消息的发送者
                    if (msgSenderIsCurrentUser) {
                        messageSender = 'me';
                        const userInfo = wechatData.getUserInfo?.() || {};
                        senderAvatar = userInfo.avatar || '';
                    } else {
                        const normalizedGroupSender = normalizeWechatGroupSpeakerName(msg.sender, allowedGroupSpeakerNames);
                        if (allowedGroupSpeakerNames.length > 0 && !normalizedGroupSender) {
                            console.warn('⚠️ [微信] 写入前丢弃非群成员发言:', {
                                group: chat.name,
                                sender: msg.sender,
                                allowed: allowedGroupSpeakerNames
                            });
                            return;
                        }
                        messageSender = normalizedGroupSender || msg.sender;

                        // 尝试获取发送者的头像
                        const senderContact = wechatData.getContactByName(messageSender);
                        if (senderContact && senderContact.avatar) {
                            senderAvatar = senderContact.avatar;
                        } else {
                            // 🔥 核心修复4：强制置空，阻止继承 data.avatar（避免把群头像套到个人头上）
                            senderAvatar = '';
                        }
                    }
                }

                // 线下转线上用户发言清洗开关：
                // 仅过滤 assistant 代写的用户发言；用户本人输入的内容不受此开关影响。
                if (msgSenderIsCurrentUser) {
                    if (cleanUserReplyEnabled && data.sourceRole !== 'user' && !data.isHistoryReplay
                        && !msg.offlineCallDecision && !msg.offlineCallUserReply) {
                        console.warn('⚠️ [微信] 线下转线上已清洗用户发言:', {
                            contact: data.contact,
                            sender: rawMsgSender,
                            content: msg.content
                        });
                        return;
                    }
                    messageSender = 'me';
                    const userInfo = wechatData.getUserInfo?.() || {};
                    senderAvatar = userInfo.avatar || '';
                }

                if (msg.type === 'payment_action') {
                    if (msgSenderIsCurrentUser || !paymentView) return;
                    const before = new Map(wechatData.getMessages(chat.id)
                        .filter(message => message.type === 'transfer' || message.type === 'redpacket')
                        .map(message => [message.id, captureWechatPaymentState(message)]));
                    const updated = paymentView._applyWechatPaymentAction(chat.id, msg, messageSender, {
                        fromMainChatTag: true, tavernMessageIndex: data.tavernMessageIndex, batchId: data.batchId,
                        date: data.date || baseDate, time: finalTime
                    });
                    if (updated) {
                        const receipt = [...wechatData.getMessages(chat.id)].reverse().find(message =>
                            message.paymentTargetId === String(updated.id) && message.batchId === data.batchId
                            && message.tavernMessageIndex === data.tavernMessageIndex);
                        if (receipt) wechatData.updateMessageById(chat.id, receipt.id, {
                            paymentStateBefore: before.get(updated.id), paymentStateAfter: captureWechatPaymentState(updated)
                        });
                        newMessagesAdded++;
                    }
                    return;
                }

                // 清理发送者前缀：用户署名块的正文已经确定归属，不能再剥离正文中的姓名和冒号。
                if (!msg.preserveContentPrefix) {
                    if (cleanContent.startsWith(messageSender + ':')) {
                        cleanContent = cleanContent.substring(messageSender.length + 1).trim();
                    } else if (cleanContent.startsWith(messageSender + '：')) {
                        cleanContent = cleanContent.substring(messageSender.length + 1).trim();
                    } else if (rawMsgSender && cleanContent.startsWith(rawMsgSender + ':')) {
                        cleanContent = cleanContent.substring(rawMsgSender.length + 1).trim();
                    } else if (rawMsgSender && cleanContent.startsWith(rawMsgSender + '：')) {
                        cleanContent = cleanContent.substring(rawMsgSender.length + 1).trim();
                    } else if (cleanContent.startsWith(data.contact + ':')) {
                        cleanContent = cleanContent.substring(data.contact.length + 1).trim();
                    } else if (cleanContent.startsWith(data.contact + '：')) {
                        cleanContent = cleanContent.substring(data.contact.length + 1).trim();
                    }
                }

                // 🔥 存储消息到数据层（带上 batchId 和历史标记）
                const sourceOrder = Number.isFinite(Number(msg.sourceOrder)) ? Number(msg.sourceOrder) : index;
                const messageData = {
                    from: messageSender,
                    content: cleanContent,
                    time: finalTime,
                    date: msg.callEndDate || data.date || baseDate,
                    type: msg.type || 'text',
                    fileTitle: msg.fileTitle,
                    fileText: msg.fileText,
                    mediaType: msg.mediaType,
                    imagePrompt: msg.imagePrompt,
                    usePersonalReference: msg.usePersonalReference,
                    useUserReference: msg.useUserReference,
                    keyword: msg.keyword,
                    customEmojiId: msg.customEmojiId,
                    customEmojiName: msg.customEmojiName,
                    customEmojiDescription: msg.customEmojiDescription,
                    avatar: senderAvatar,
                    duration: msg.duration,
                    voiceText: msg.voiceText,
                    status: msg.status,
                    transcript: msg.transcript,
                    offlineCallDecision: msg.offlineCallDecision,
                    callDirection: msg.callDirection,
                    isGroupCall: msg.isGroupCall,
                    offlineCallCompleted: msg.offlineCallCompleted,
                    offlineCallFinalized: msg.offlineCallFinalized,
                    callStartTime: msg.callStartTime, callStartDate: msg.callStartDate,
                    callHandoffTime: msg.callHandoffTime, callHandoffDate: msg.callHandoffDate,
                    initialElapsedSeconds: msg.initialElapsedSeconds,
                    endedBy: msg.endedBy, endedByName: msg.endedByName, elapsedSeconds: msg.elapsedSeconds,
                    innerThought: msg.innerThought,
                    tavernMessageIndex: data.tavernMessageIndex,
                    batchId: data.batchId,                 // 🔥 传入批次ID
                    isHistoryReplay: data.isHistoryReplay, // 🔥 传入历史回放标记
                    fromMainChatTag: true,                 // 🔥 标记来自正文解析，用于流式碎片清洗
                    mainChatOrder: ((Number.isFinite(data.sourceIndex) ? data.sourceIndex : 0) * 100000) + sourceOrder,
                    amount: msg.amount,
                    desc: msg.desc,
                    wish: msg.wish,
                    ...(msg.isGroupPacket && {
                        isGroupPacket: true,
                        packetMode: msg.packetMode,
                        packetCount: msg.packetCount,
                        count: msg.count,
                        claims: msg.claims,
                        packetClaimCount: msg.packetClaimCount
                    }),
                    callType: msg.callType,
                    quote: msg.quote,
                    wangxiangTaskData: msg.wangxiangTaskData,
                    taskInvitationStatus: msg.taskInvitationStatus
                };
                const isUserPayment = messageSender === 'me' && ['transfer', 'redpacket'].includes(messageData.type);
                const paymentResult = isUserPayment ? wechatData.addStoryOutgoingPayment(chat.id, messageData) : null;
                const added = isUserPayment ? paymentResult.success && !paymentResult.duplicate
                    : wechatData.addMessage(chat.id, messageData);
                if (isUserPayment && !paymentResult.success && !data.isHistoryReplay) {
                    if (paymentResult.reason === 'insufficient_balance') {
                        phoneShell?.showNotification?.('余额不足', '正文中的转账或红包未发送，请先补足零钱余额', '⚠️');
                    } else if (paymentResult.reason === 'wallet_uninitialized') {
                        phoneShell?.showNotification?.('钱包尚未初始化', '请先在微信零钱中完成资产评估，再同步发送款项', '⚠️');
                    }
                }
                if (added) {
                    newMessagesAdded++;
                    if (msg.offlineCallDecision && msg.status === 'answered' && !msg.offlineCallCompleted) {
                        const record = wechatData.getMessages(chat.id).find(message =>
                            message.offlineCallDecision && message.status === 'answered'
                            && message.tavernMessageIndex === data.tavernMessageIndex
                            && message.batchId === data.batchId
                            && message.mainChatOrder === ((Number.isFinite(data.sourceIndex) ? data.sourceIndex : 0) * 100000) + sourceOrder);
                        resolvedOfflineCall = {
                            userLines: msg.offlineCallUserLines, recordId: record?.id,
                            recordSource: record ? { tavernMessageIndex: record.tavernMessageIndex, batchId: record.batchId,
                                mainChatOrder: record.mainChatOrder, callType: record.callType } : undefined,
                            initialElapsedSeconds: msg.initialElapsedSeconds,
                            storyCallStart: msg.callStartTime && msg.callStartDate ? { time: msg.callStartTime, date: msg.callStartDate } : null,
                            aiLines: msg.offlineCallAiLines, transcript: msg.transcript, callType: msg.callType
                        };
                    }
                    if (msg.type === 'honey_invite' && !data.isHistoryReplay) {
                        const latestMessages = wechatData.getMessages(chat.id) || [];
                        const latestMsg = latestMessages[latestMessages.length - 1] || {};
                        setTimeout(() => {
                            showWechatHoneyInvitePopup({
                                contactName: messageSender,
                                chatId: chat.id,
                                messageId: latestMsg.id,
                                message: msg.honeyInviteStatus || '等待中...'
                            });
                        }, 260);
                    }
                }

            });

            if (resolvedOfflineCall && !data.isHistoryReplay) {
                triggerWechatIncomingCall(chat.id, displayContactName, resolvedOfflineCall.callType, resolvedOfflineCall.aiLines, {
                    ...resolvedOfflineCall, conversationId
                });
                return;
            }

            if (hasIncomingCall && !data.isHistoryReplay) {
                triggerWechatIncomingCall(chat.id, displayContactName, incomingCallType, queuedAiLines,
                    outgoingCallPending ? { outgoingPending: true, conversationId } : null);
                return;
            }

            // 🔥🔥🔥 关键修复：只有真正添加了新消息时，且绝对不能是历史重绘，才更新未读数和红点 🔥🔥🔥
            if (newMessagesAdded > 0 && !data.isHistoryReplay) {
                // 🔥 修复：如果用户正在查看这个聊天，不增加红点
                const isPhoneOpen = document.getElementById('phone-panel')?.classList.contains('phone-panel-open');
                const isViewingThisChat = isPhoneOpen && currentApp === 'wechat' && window.VirtualPhone?.wechatApp?.currentChat?.id === chat.id;
                if (!isViewingThisChat) {
                    chat.unread = (chat.unread || 0) + newMessagesAdded;
                }
                wechatData.saveData();
                syncWechatHomeBadge();

                // 🔥 立即刷新手机状态栏时间显示
                if (phoneShell && phoneShell.updateStatusBarTime) {
                    phoneShell.updateStatusBarTime();
                }
            }


           // 2️⃣ 如果微信APP正好打开，立即刷新界面（移除延迟，防止竞争条件）
            const wechatApp = window.currentWechatApp || window.ggp_currentWechatApp;
            if (wechatApp) {
                const messagesDiv = document.getElementById('chat-messages');
                // 🔥 如果正停留在目标聊天窗口，执行局部刷新
                if (messagesDiv && wechatApp.currentChat && wechatApp.currentChat.id === chat.id) {
                    const chatView = wechatApp.chatView;
                    if (chatView) {
                        const messages = wechatApp.wechatData.getMessages(wechatApp.currentChat.id);
                        const userInfo = wechatApp.wechatData.getUserInfo();
                        // 优先使用智能防闪烁引擎
                        if (typeof chatView.smartUpdateMessages === 'function') {
                            chatView.smartUpdateMessages(messages, userInfo);
                        }
                    }
                } 
                // 🔥 否则（在聊天列表或其他页面），执行全局刷新
                else {
                    wechatApp.render();
                }
            }

            // 3️⃣ 显示通知（仅在真正写入了新消息时，避免“有提醒但会话没更新”）
            if (data.notification && newMessagesAdded > 0 && !data.isHistoryReplay) {
                const latestMsgObj = [...(data.messages || [])]
                    .reverse()
                    .find(m => m && m.type !== 'incoming_call' && String(m.content || '').trim());
                let previewText = String(latestMsgObj?.content || data.notification || '').replace(/\s+/g, ' ').trim();
                previewText = previewText.replace(new RegExp(`^${String(data.contact || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[：:]\\s*`), '');
                if (!previewText) previewText = `${displayContactName || '好友'}发来新消息`;
                if (previewText.length > 34) previewText = `${previewText.slice(0, 34)}...`;

                const finalNotifyAvatar = _resolveWechatNotificationAvatar(wechatData, chat, existingContact, data);
                const isNotifyGroup = (chat?.type === 'group') || String(data.chatType || '').toLowerCase() === 'group';

                showUnifiedPhoneNotification('微信消息', previewText, '', {
                    avatar: finalNotifyAvatar,
                    avatarText: isNotifyGroup ? (Array.from(String(data.contact || chat?.name || '').trim())[0] || '群') : undefined,
                    avatarBg: isNotifyGroup && !finalNotifyAvatar ? '#fff' : undefined,
                    avatarColor: isNotifyGroup && !finalNotifyAvatar ? '#000' : undefined,
                    isGroup: isNotifyGroup,
                    name: displayContactName || '微信',
                    content: previewText,
                    timeText: '刚刚',
                    senderKey: `wechat:${chat?.id || data.contact || 'unknown'}:${Date.now()}`
                });
                playWechatMessageSound({ source: 'offline_to_online' });
            }
        }).catch(err => {
            console.error('❌ [消息存储] 导入WechatData失败:', err);
        });
    }

    // 🔥 处理联系人更新
    function handleContactsUpdate(data) {
        if (!data.contacts || !Array.isArray(data.contacts)) {
            console.warn('⚠️ 联系人数据格式错误:', data);
            return;
        }

        if (window.ggp_currentWechatApp && window.ggp_currentWechatApp.addContacts) {
            window.ggp_currentWechatApp.addContacts(data.contacts);
        } else {
            // 暂存到存储，等微信APP加载后再添加
            const pending = storage.get('ggp_pending_contacts') || [];
            pending.push(...data.contacts);
            storage.set('ggp_pending_contacts', pending);
        }
    }

    // 🔥 新增：隐藏微信标签
    function hideWechatTags() {
        $('.mes_text').each(function () {
            const $this = $(this);
            let html = $this.html();
            if (!html) return;

            // 替换为"已发送到手机"提示（可选）
            html = html.replace(WECHAT_TAG_REGEX_NEW, '<span style="color:#07c160;font-size:12px;">📱 已发送到微信</span>');

            // 或者完全隐藏（取消下面这行的注释）
            // html = html.replace(WECHAT_TAG_REGEX_NEW, '<span style="display:none!important;">$&</span>');

            $this.html(html);
        });
    }

    // 执行手机指令
    function executePhoneCommand(command) {
        if (!isPhoneFeatureEnabled()) {
            return;
        }

        const { app, action, data } = command;

        switch (app) {
            case 'wechat':
                handleWechatCommand(action, data);
                break;
            case 'browser':
                handleBrowserCommand(action, data);
                break;
            case 'notification':
                handleNotification(action, data);
                break;
            case 'system':
                handleSystemCommand(action, data);
                break;
        }

        saveData();
    }

    function handleWechatCommand(action, data) {
        if (action === 'receiveMessage') {
            // 支持单条消息
            if (data.message) {
                const oneText = String(data.message || '').replace(/\s+/g, ' ').trim() || '发来新消息';
                showUnifiedPhoneNotification(
                    data.from || '新消息',
                    oneText,
                    '💬',
                    {
                        avatar: _normalizeWechatAvatarPath(data.avatar) || data.avatar || _DEFAULT_WECHAT_FRIEND_AVATAR,
                        name: data.from || '微信',
                        content: oneText,
                        timeText: '刚刚',
                        senderKey: `wechat:${data.chatId || data.from || 'legacy'}:${Date.now()}`
                    }
                );
                updateAppBadge('wechat', 1);
                totalNotifications++;
                updateNotificationBadge(totalNotifications);
            }

            // 支持多条消息
            if (data.messages && Array.isArray(data.messages)) {
                data.messages.forEach((msg, index) => {
                    setTimeout(() => {
                        const senderName = msg.from || data.from || '微信';
                        const msgText = String(msg.text || msg.message || '').replace(/\s+/g, ' ').trim() || '发来新消息';
                        showUnifiedPhoneNotification(
                            senderName,
                            msgText,
                            '💬',
                            {
                                avatar: _normalizeWechatAvatarPath(msg.avatar) || _normalizeWechatAvatarPath(data.avatar) || msg.avatar || data.avatar || _DEFAULT_WECHAT_FRIEND_AVATAR,
                                name: senderName,
                                content: msgText,
                                timeText: '刚刚',
                                senderKey: `wechat:${data.chatId || senderName}:${Date.now()}:${index}`
                            }
                        );
                    }, index * 1500);
                });

                updateAppBadge('wechat', data.messages.length);
                totalNotifications += data.messages.length;
                updateNotificationBadge(totalNotifications);
            }


            // ✅ 自动传递给微信APP
            handleWechatMessage(data);
        }

        // 兼容旧的 newMessage action
        if (action === 'newMessage') {
            const legacyText = String(data.message || '').replace(/\s+/g, ' ').trim() || '发来新消息';
            showUnifiedPhoneNotification(data.from || '新消息', legacyText, '💬', {
                avatar: _normalizeWechatAvatarPath(data.avatar) || data.avatar || _DEFAULT_WECHAT_FRIEND_AVATAR,
                name: data.from || '微信',
                content: legacyText,
                timeText: '刚刚',
                senderKey: `wechat:${data.chatId || data.from || 'legacy'}:${Date.now()}`
            });
            updateAppBadge('wechat', 1);
            totalNotifications++;
            updateNotificationBadge(totalNotifications);

            // ✅ 自动传递给微信APP
            handleWechatMessage(data);
        }
    }

    // ✅ 处理微信消息（支持新的微信APP）
    function handleWechatMessage(data) {
        // 如果微信APP正在运行，直接发送到APP
        if (window.ggp_currentWechatApp) {
            window.ggp_currentWechatApp.receiveMessage(data);
        }
    }

    function handleBrowserCommand(action, data) {
        if (action === 'open') {
            phoneShell?.showNotification('浏览器', `访问: ${data.url}`, '🌐');
        }
    }

    function handleNotification(action, data) {
        if (action === 'show') {
            phoneShell?.showNotification(data.title || '通知', data.message || '', data.icon || '📱');
        }
    }

    function handleSystemCommand(action, data) {
        if (action === 'vibrate' && settings.vibrationEnabled) {
            if (phoneShell?.container) {
                phoneShell.container.style.animation = 'shake 0.5s';
                setTimeout(() => { phoneShell.container.style.animation = ''; }, 500);
            }
        }
    }

    function updateAppBadge(appId, increment = 1) {
        const app = currentApps.find(a => a.id === appId);
        if (app) {
            app.badge = (app.badge || 0) + increment;
            if (homeScreen && currentApp === null) {
                homeScreen.apps = currentApps;
                homeScreen.updateAppBadges();
            }
            // 🔥 核心修复：更新全局徽章时必须持久化到 storage，防止刷新后死灰复燃
            saveData();
        }
    }

    function saveData() {
        storage.saveApps(currentApps);
    }

    function loadData() {
        currentApps = storage.loadApps(JSON.parse(JSON.stringify(APPS)));
        totalNotifications = currentApps.reduce((sum, app) => sum + (app.badge || 0), 0);
        updateNotificationBadge(totalNotifications);
    }

    let paymentReceiptNotchObserver = null;

    function updatePaymentReceiptNotches(receipt) {
        if (!receipt?.isConnected) return;
        const brand = receipt.querySelector('.st-phone-payment-receipt-brand');
        const footer = receipt.querySelector('.st-phone-payment-receipt-footer');
        if (!brand || !footer) return;

        const receiptRect = receipt.getBoundingClientRect();
        if (receiptRect.width <= 0 || receiptRect.height <= 0) return;
        const topY = brand.getBoundingClientRect().bottom - receiptRect.top;
        const bottomY = footer.getBoundingClientRect().top - receiptRect.top;
        const clampY = value => Math.max(9, Math.min(receiptRect.height - 9, value));
        receipt.style.setProperty('--st-phone-payment-receipt-notch-top-y', `${clampY(topY).toFixed(2)}px`);
        receipt.style.setProperty('--st-phone-payment-receipt-notch-bottom-y', `${clampY(bottomY).toFixed(2)}px`);
    }

    function bindPaymentReceiptNotches(receipt) {
        if (!receipt) return;
        updatePaymentReceiptNotches(receipt);

        if (receipt.dataset.paymentReceiptNotchesBound === 'true') return;
        receipt.dataset.paymentReceiptNotchesBound = 'true';
        const update = () => updatePaymentReceiptNotches(receipt);
        const image = receipt.querySelector('.st-phone-payment-receipt-brand-image');
        image?.addEventListener('load', update);
        requestAnimationFrame(update);
        document.fonts?.ready?.then(update).catch(() => {});

        if (typeof ResizeObserver === 'function') {
            paymentReceiptNotchObserver ||= new ResizeObserver(entries => {
                entries.forEach(entry => updatePaymentReceiptNotches(entry.target));
            });
            paymentReceiptNotchObserver.observe(receipt);
        }
    }

    const PHONE_STATEFUL_MESSAGE_SELECTOR = [
        'iframe',
        'object',
        'embed',
        'script',
        'style',
        'form',
        'input',
        'textarea',
        'select',
        'button',
        'pre code',
        '[contenteditable="true"]',
        '[contenteditable="plaintext-only"]'
    ].join(',');
    const PHONE_PROTOCOL_TEXT_SKIP_SELECTOR = [
        'script',
        'style',
        'textarea',
        'option',
        'pre',
        'code',
        'iframe',
        'object',
        'embed',
        '.st-phone-payment-receipt'
    ].join(',');
    // <phone> 和来电标记的显示由酒馆导入正则控制，不参与插件的隐藏或尾部裁剪。
    const PHONE_RAW_PROTOCOL_BOUNDARY_REGEX = /(?:(?:<|＜|&lt;)\s*\/?\s*(?:wechat|music|weibo|短信|任务进度|线上支付)(?=[\s/>＞]|&gt;)[^>＞]*?(?:>|＞|&gt;))|PHONE_CHAT_MODE/i;
    const PHONE_PROTOCOL_SUFFIX_TEXT_REGEX = /(?:<|＜)\s*(\/?)\s*(wechat|music|weibo|短信|任务进度|线上支付)(?:\s+[^<>＜＞]*)?(?:>|＞)|PHONE_CHAT_MODE/gi;
    function shouldPreservePhoneMessageDom(root) {
        return !!root?.querySelector?.(PHONE_STATEFUL_MESSAGE_SELECTOR);
    }

    function removePhoneProtocolSuffixPreservingDom(root) {
        if (!root || typeof document.createTreeWalker !== 'function' || typeof document.createRange !== 'function') {
            return false;
        }

        // 浏览器可能把 </ 短信> 解析成注释。只删除配对范围，孤立边界不能决定正文终点。
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
        const ranges = [];
        let opener = null;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.parentElement?.closest?.(PHONE_PROTOCOL_TEXT_SKIP_SELECTOR)) {
                opener = null;
                continue;
            }
            const value = String(node.nodeValue || '');
            if (node.nodeType === 8) {
                if (opener && value.trim() === opener.tag && /^(短信|任务进度|线上支付)$/.test(opener.tag)) {
                    const range = document.createRange();
                    range.setStart(opener.node, opener.index);
                    range.setEndAfter(node);
                    ranges.push(range);
                    opener = null;
                }
                continue;
            }
            for (const match of value.matchAll(PHONE_PROTOCOL_SUFFIX_TEXT_REGEX)) {
                const tag = match[2]?.toLowerCase();
                if (tag && !match[1]) {
                    opener = { tag, node, index: match.index };
                    continue;
                }
                if (tag && opener?.tag !== tag) continue;
                if (!tag && opener) continue;
                const range = document.createRange();
                range.setStart(opener?.node ?? node, opener?.index ?? match.index);
                range.setEnd(node, match.index + match[0].length);
                ranges.push(range);
                opener = null;
            }
        }
        for (const range of ranges.reverse()) range.deleteContents();
        return ranges.length > 0;
    }

    const PHONE_PAYMENT_TEXT_BOUNDARY_REGEX = /(?:<|＜)\s*(\/?)\s*线上支付\s*(?:>|＞)/gi;
    const PHONE_PAYMENT_RAW_BOUNDARY_REGEX = /(?:<|＜|&lt;)\s*\/?\s*线上支付\s*(?:>|＞|&gt;)/i;
    const PHONE_PAYMENT_FOREIGN_CONTENT_SELECTOR = [
        '线上支付',
        'wechat',
        'music',
        'phone',
        'weibo',
        '短信',
        '任务进度',
        'current_event',
        'progress',
        'status_block',
        'updatevariable',
        'statusplaceholderimpl'
    ].join(',');

    function getPhoneMessageRawText(root) {
        const messageId = Number.parseInt(root?.closest?.('.mes')?.getAttribute?.('mesid') || '', 10);
        if (!Number.isInteger(messageId) || messageId < 0) return '';

        const context = getContext();
        const message = Array.isArray(context?.chat) ? context.chat[messageId] : null;
        return String(message?.extra?.display_text || message?.mes || '');
    }

    function createPaymentReceiptElement(payment, renderOptions = {}) {
        const template = document.createElement('template');
        template.innerHTML = renderOfflineWechatPaymentReceipt(payment, renderOptions);
        return template.content.querySelector('.st-phone-payment-receipt');
    }

    function replaceCompletePaymentReceiptsInPlace(root, rawPayments = [], renderOptions = {}) {
        if (!root || typeof document.createTreeWalker !== 'function' || typeof document.createRange !== 'function') {
            return { found: false, replaced: 0 };
        }

        const markerElements = Array.from(root.querySelectorAll?.('[data-st-phone-payment-boundary]') || []);
        const markerPairs = [];
        let markerOpener = null;
        markerElements.forEach((element) => {
            const boundaryType = String(element.dataset?.stPhonePaymentBoundary || '').trim().toLowerCase();
            if (boundaryType === 'start') {
                markerOpener = element;
                return;
            }
            if (boundaryType === 'end' && markerOpener) {
                markerPairs.push({ opener: markerOpener, closer: element });
                markerOpener = null;
            }
        });

        const paymentElements = Array.from(root.getElementsByTagName?.('线上支付') || []);
        const boundaries = [];
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT
        );
        let node = walker.nextNode();
        while (node) {
            const parent = node.parentElement;
            if (!parent?.closest?.(PHONE_PROTOCOL_TEXT_SKIP_SELECTOR)) {
                const value = String(node.nodeValue || '');
                if (node.nodeType === 8) {
                    if (/^\s*\/?\s*线上支付\s*$/i.test(value)) {
                        boundaries.push({ node, start: 0, end: value.length, closing: true, comment: true });
                    }
                } else {
                    PHONE_PAYMENT_TEXT_BOUNDARY_REGEX.lastIndex = 0;
                    let match;
                    while ((match = PHONE_PAYMENT_TEXT_BOUNDARY_REGEX.exec(value)) !== null) {
                        boundaries.push({
                            node,
                            start: match.index,
                            end: PHONE_PAYMENT_TEXT_BOUNDARY_REGEX.lastIndex,
                            closing: match[1] === '/',
                            comment: false
                        });
                    }
                }
            }
            node = walker.nextNode();
        }

        const pairs = [];
        let opener = null;
        boundaries.forEach((boundary) => {
            if (!opener) {
                if (!boundary.closing) opener = boundary;
                return;
            }
            if (!boundary.closing) {
                opener = boundary;
                return;
            }
            pairs.push({ opener, closer: boundary });
            opener = null;
        });

        const found = markerElements.length > 0 || paymentElements.length > 0 || boundaries.length > 0;
        const payments = Array.isArray(rawPayments) ? rawPayments : [];
        const representationCount = [markerElements.length, paymentElements.length, boundaries.length].filter(Boolean).length;
        const hasAmbiguousDom = representationCount > 1;
        const hasUnpairedMarkerBoundary = markerElements.length !== markerPairs.length * 2;
        const hasUnpairedTextBoundary = boundaries.length !== pairs.length * 2;
        const paymentCount = markerElements.length > 0
            ? markerPairs.length
            : (paymentElements.length > 0 ? paymentElements.length : pairs.length);
        if (!found
            || payments.length === 0
            || hasAmbiguousDom
            || hasUnpairedMarkerBoundary
            || hasUnpairedTextBoundary
            || paymentCount !== payments.length) {
            return { found, replaced: 0 };
        }

        let replaced = 0;
        if (markerElements.length > 0) {
            markerPairs.map((pair, index) => ({ ...pair, payment: payments[index] })).reverse().forEach(({ opener: start, closer: end, payment }) => {
                const receipt = createPaymentReceiptElement(payment, renderOptions);
                if (!receipt) return;

                const range = document.createRange();
                range.setStartBefore(start);
                range.setEndAfter(end);
                range.deleteContents();
                range.insertNode(receipt);
                range.detach?.();
                bindPaymentReceiptNotches(receipt);
                replaced += 1;
            });
            return { found, replaced };
        }

        if (paymentElements.length > 0) {
            const hasUnsafePaymentElement = paymentElements.some(paymentElement => (
                paymentElement.querySelector?.(PHONE_PAYMENT_FOREIGN_CONTENT_SELECTOR)
            ));
            if (hasUnsafePaymentElement) return { found, replaced: 0 };

            paymentElements.forEach((paymentElement, index) => {
                const receipt = createPaymentReceiptElement(payments[index], renderOptions);
                if (!receipt) return;
                paymentElement.replaceWith(receipt);
                bindPaymentReceiptNotches(receipt);
                replaced += 1;
            });
            return { found, replaced };
        }

        pairs.map((pair, index) => ({ ...pair, payment: payments[index] })).reverse().forEach(({ opener: start, closer: end, payment }) => {
            const range = document.createRange();
            range.setStart(start.node, start.start);
            if (end.comment) range.setEndAfter(end.node);
            else range.setEnd(end.node, end.end);

            const receipt = createPaymentReceiptElement(payment, renderOptions);
            if (!receipt) {
                range.detach?.();
                return;
            }

            range.deleteContents();
            range.insertNode(receipt);
            range.detach?.();
            bindPaymentReceiptNotches(receipt);
            replaced += 1;
        });

        return { found, replaced };
    }

    function hidePhoneTags() {
        // 1. 注入 CSS (保证底线隐藏，防止闪烁)
        if (!document.getElementById('st-phone-hide-style')) {
            $('<style id="st-phone-hide-style">wechat, music, weibo, 短信, 任务进度 { display: none !important; }</style>').appendTo('head');
        }

        const receiptStyleId = phoneFloatingEntry?.getStyle?.() || PHONE_FLOATING_ENTRY_DEFAULT_STYLE;
        const receiptHeaderImageUrl = new URL(
            getPhoneFloatingEntryReceiptFile(receiptStyleId),
            ST_PHONE_BASE_URL
        ).href;
        const receiptRenderOptions = {
            headerImageUrl: receiptHeaderImageUrl,
            styleId: receiptStyleId
        };

        // 2. 遍历页面上的消息气泡
        $('.mes_text').each(function () {
            const root = this;
            const rawMessageText = getPhoneMessageRawText(root);

            const existingPaymentReceipts = root.querySelectorAll('.st-phone-payment-receipt');
            if (existingPaymentReceipts.length > 0) {
                existingPaymentReceipts.forEach(bindPaymentReceiptNotches);
                return;
            }

            // 只根据酒馆保存的原始消息识别手机协议。渲染后的前端可能含有 phoneEntry、
            // openPhoneModal 等普通标识符，不能据此重写整个消息 DOM。
            if (!PHONE_RAW_PROTOCOL_BOUNDARY_REGEX.test(rawMessageText)) return;

            let html = root.innerHTML;
            if (!html) return;

            // 小票只允许替换一对明确、完整的支付边界。其余 MUV/小铅笔前端 DOM
            // 必须原样保留；结束标签缺失或金额无效时不猜测、不裁剪、不重绘。
            const rawHasPaymentBoundary = PHONE_PAYMENT_RAW_BOUNDARY_REGEX.test(rawMessageText);
            const rawPayments = rawHasPaymentBoundary ? parseOfflineWechatPayments(rawMessageText) : [];
            const paymentRenderResult = replaceCompletePaymentReceiptsInPlace(root, rawPayments, receiptRenderOptions);
            if (rawHasPaymentBoundary || paymentRenderResult.found) return;

            let changed = false;
            const preserveMessageDom = shouldPreservePhoneMessageDom(root);

            // 隐藏那些被解析为真实 DOM 元素的孤立标签
            $(root).find('wechat, music, weibo, 短信, 任务进度, 线上支付').hide();

            // 酒馆前端通常依赖 iframe、脚本或已绑定事件的表单控件。重写整个 .mes_text.innerHTML
            // 会销毁这些运行时对象，表现为“编辑后恢复，下一条消息渲染时再次失效”。
            // 这类楼层只清理配对协议和独立标记，保留已有 DOM 实例；普通消息仍走完整兼容清理。
            if (preserveMessageDom) {
                removePhoneProtocolSuffixPreservingDom(root);
                root.querySelectorAll('.st-phone-payment-receipt').forEach(bindPaymentReceiptNotches);
                return;
            }

            // 策略 A: 尝试完整匹配并替换 (适用于格式完美，没有被浏览器截断的情况)
            const wechatReplaced = html.replace(WECHAT_HTML_TAG_REGEX, '');
            if (wechatReplaced !== html) {
                html = wechatReplaced;
                changed = true;
            }

            // 短信结束标签也可能已被浏览器序列化为注释，不能跨过下一条短信。
            const smsReplaced = html.replace(/(?:<|&lt;)\s*短信\s*(?:>|&gt;)(?:(?!(?:<|&lt;)\s*短信\s*(?:>|&gt;))[\s\S])*?(?:(?:<|&lt;)\s*\/\s*短信\s*(?:>|&gt;)|<!--\s*短信\s*-->)/gi, '');
            if (smsReplaced !== html) {
                html = smsReplaced;
                changed = true;
            }

            const tags = ['music', 'weibo', '任务进度'];
            tags.forEach(tag => {
                const rx = new RegExp(`(?:<p>|<br>\\s*)*(?:<pre><code[^>]*>)?(?:<|&lt;)\\s*${tag}\\s*(?:>|&gt;)[\\s\\S]*?(?:<|&lt;)\\s*\\/\\s*${tag}\\s*(?:>|&gt;)(?:<\\/code><\\/pre>)?(?:<\\/p>)?`, 'gi');
                const replaced = html.replace(rx, '');
                if (replaced !== html) {
                    html = replaced;
                    changed = true;
                }
            });

            // 金额无效等无法渲染的小票仍需清理，避免协议标签泄漏到正文。
            const paymentTagRx = /(?:<p>|<br>\s*)*(?:<pre><code[^>]*>)?(?:<|&lt;)\s*线上支付\s*(?:>|&gt;)[\s\S]*?(?:(?:<|&lt;)\s*\/\s*线上支付\s*(?:>|&gt;)|<!--\s*\/?\s*线上支付\s*-->)(?:<\/code><\/pre>)?(?:<\/p>)?/gi;
            const invalidPaymentReplaced = html.replace(paymentTagRx, '');
            if (invalidPaymentReplaced !== html) {
                html = invalidPaymentReplaced;
                changed = true;
            }

            // 兼容提示词早期使用第二个 <线上支付> 作为结束标记的格式。
            const repeatedPaymentTagRx = /(?:<p>|<br>\s*)*(?:<pre><code[^>]*>)?(?:<|&lt;)\s*线上支付\s*(?:>|&gt;)[\s\S]*?(?:<|&lt;)\s*线上支付\s*(?:>|&gt;)(?:<\/code><\/pre>)?(?:<\/p>)?/gi;
            const paymentReplaced = html.replace(repeatedPaymentTagRx, '');
            if (paymentReplaced !== html) {
                html = paymentReplaced;
                changed = true;
            }

            // 策略 B: 只处理独立行开始的尾部协议块，避免正文里提到标签名时误删后文。
            // 微信额外要求标准注释头，残缺的字面量 <wechat> 不参与兜底截断。
            const fallbackRegex = /(?:^|<p>|<br>\s*)(?:<pre><code[^>]*>)?(?:<|&lt;)(?:music|weibo|任务进度|线上支付)(?:>|&gt;)[\s\S]*$/i;
            const fallbackReplaced = html.replace(fallbackRegex, '');
            if (fallbackReplaced !== html) {
                html = fallbackReplaced;
                changed = true;
            }
            const wechatFallbackReplaced = html.replace(WECHAT_HTML_SAFE_FALLBACK_REGEX, '');
            if (wechatFallbackReplaced !== html) {
                html = wechatFallbackReplaced;
                changed = true;
            }

            if (changed) {
                root.innerHTML = html;
            }

            root.querySelectorAll('.st-phone-payment-receipt-brand-image').forEach((image) => {
                if (image.getAttribute('src') !== receiptHeaderImageUrl) {
                    image.setAttribute('src', receiptHeaderImageUrl);
                }
                const receipt = image.closest('.st-phone-payment-receipt');
                if (receiptStyleId) receipt?.setAttribute('data-phone-floating-style', receiptStyleId);
            });
            root.querySelectorAll('.st-phone-payment-receipt').forEach(bindPaymentReceiptNotches);
        });
    }

    //  新增：处理用户主动在正文发送的 <回复xxx> 标签 (兼顾转义、换行与终极防 F5 刷新复读)
    function processUserReplyTags(text, tavernIndex, batchId, options = {}) {
        if (!text) return;
        if (options.sourceRole === 'assistant' && isWechatOfflineUserReplyCleanEnabled()) return;

        // 兼容酒馆原生 < > 和被转义的 &lt; &gt;，只还原 <回复> 标签边界，避免正文 HTML 污染微信窗口
        const replySource = decodePhoneTagBoundaryEntities(text, ['回复']);
        const replyRegex = /<回复([^>]+?)>([\s\S]*?)<\/回复\1>/gi;
        let match;

        while ((match = replyRegex.exec(replySource)) !== null) {
            const contactName = match[1].trim();
            let rawContent = match[2];
            const sourceIndex = Number.isFinite(options.sourceIndex) ? options.sourceIndex : match.index;

            if (!contactName || !rawContent) continue;

            //  核心清洗：处理酒馆的 <br> 换行和 HTML 实体标签
            rawContent = rawContent.replace(/<br\s*\/?>/gi, '\n');
            rawContent = decodeWechatTextEntities(rawContent);
            rawContent = rawContent.replace(/<[^>]+>/g, ''); // 移除剩余的段落等P标签
            const content = rawContent.trim();
            const sourceConversationId = getCurrentTavernConversationIdentity();

            // 导入 WeChat 数据模块处理
            import('./apps/wechat/wechat-data.js?v=20261120-story-call-end').then(async module => {
                let wechatData;
                if (getCurrentTavernConversationIdentity() !== sourceConversationId) {
                    console.warn('⚠️ 微信回复写入前会话已切换，丢弃旧会话回调');
                    return;
                }
                const context = getContext();
                const chatId = context?.chatId || 'default';
                const conversationId = sourceConversationId;

                // 🔥🔥🔥 关键修复：确保 VirtualPhone 对象存在！🔥🔥🔥
                if (!window.VirtualPhone) window.VirtualPhone = {};

                // 防串味处理
                if (_lastWechatConversationId && _lastWechatConversationId !== conversationId) {
                    if (window.VirtualPhone) {
                        window.VirtualPhone.wechatApp = null;
                        window.VirtualPhone.cachedWechatData = null;
                    }
                    window.currentWechatApp = null;
                    window.ggp_currentWechatApp = null;
                }
                _lastWechatConversationId = conversationId;

                // 🔥🔥🔥 核心修复：确保全局只有一个 WechatData 实例，防止数据分叉！🔥🔥🔥
                if (!window.VirtualPhone.cachedWechatData) {
                    if (window.VirtualPhone.wechatApp && window.VirtualPhone.wechatApp.wechatData) {
                        window.VirtualPhone.cachedWechatData = window.VirtualPhone.wechatApp.wechatData;
                    } else {
                        window.VirtualPhone.cachedWechatData = new module.WechatData(storage);
                    }
                }
                if (window.VirtualPhone.wechatApp && window.VirtualPhone.wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
                    window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
                }
                wechatData = window.VirtualPhone.cachedWechatData;

                // 🔥 修复：用户 <回复> 写入前强制刷新剧情时间缓存，避免时间黏在上一条
                // 场景：AI只推进正文时间但未回复手机标签时，下一次用户<回复>也应使用正文最新时间
                try {
                    const tm = await loadTimeManager();
                    if (tm?.clearCache) {
                        tm.clearCache();
                    }
                    // 预热一次，确保后续 addMessage() 读取到本轮最新时间
                    tm?.getCurrentStoryTime?.();
                } catch (e) {
                    console.warn('⚠️ [手机] 刷新剧情时间失败，将回退到原有时间基准:', e);
                }

                const normalizeReplyTargetName = (name) => String(name || '').trim().replace(/\s+/g, '');
                const normalizedContactName = normalizeReplyTargetName(contactName);

                // 1) 先扫描群聊名称：命中群聊时，严禁自动新增通讯录联系人
                const existingGroupChat = wechatData.getChatList().find(c => {
                    if (!c || c.type !== 'group') return false;
                    const groupName = String(c.name || '').trim();
                    return groupName === contactName || normalizeReplyTargetName(groupName) === normalizedContactName;
                });

                let chat = null;
                if (existingGroupChat) {
                    chat = existingGroupChat;
                } else {
                    // 2) 未命中群聊才按单聊联系人处理（保持原逻辑）
                    let existingContact = wechatData.findContactByAlias?.(contactName);
                    if (!existingContact) {
                        const newContactId = `contact_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                        existingContact = wechatData.addContact({
                            id: newContactId,
                            name: contactName,
                            avatar: '',
                            remark: '',
                            relation: '',
                            letter: wechatData.getFirstLetter(contactName)
                        });
                    }

                    chat = existingContact ? wechatData.getChatByContactId(existingContact.id) : null;
                    if (!chat) chat = wechatData.getChatList().find(c => c.name === contactName && c.type !== 'group');
                    if (!chat) {
                        chat = wechatData.createChat({
                            id: `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                            contactId: existingContact.id,
                            name: existingContact.name || contactName,
                            type: 'single',
                            avatar: existingContact.avatar || ''
                        });
                    }
                }

                // 3. 逐行解析内容并判断是否为新消息
                const lines = content.split('\n');
                let addedCount = 0;
                const tmForReply = window.VirtualPhone?.timeManager || (await loadTimeManager());
                const useRealTimeForReply = isWechatOnlineOnlyModeEnabled();
                const parseStoryTs = (timeData) => {
                    if (!timeData?.time || !timeData?.date) return Number.NEGATIVE_INFINITY;
                    try {
                        if (typeof tmForReply?.parseTimeToTimestamp === 'function') {
                            const parsed = Number(tmForReply.parseTimeToTimestamp(timeData));
                            if (Number.isFinite(parsed)) return parsed;
                        }
                        const dateParts = String(timeData.date).match(/(\d{1,6})[-\/年]\s*(\d{1,2})[-\/月]\s*(\d{1,2})\s*日?/);
                        const timeParts = String(timeData.time).match(/(\d{1,2})[:：](\d{2})/);
                        if (dateParts && timeParts) {
                            return new Date(
                                parseInt(dateParts[1], 10),
                                parseInt(dateParts[2], 10) - 1,
                                parseInt(dateParts[3], 10),
                                parseInt(timeParts[1], 10),
                                parseInt(timeParts[2], 10)
                            ).getTime();
                        }
                    } catch (e) {
                        // ignore
                    }
                    return Number.NEGATIVE_INFINITY;
                };

                let timelineCursor = useRealTimeForReply
                    ? buildWechatRealTimeFields()
                    : (tmForReply?.getCurrentStoryTime?.() || null);
                const existingMessages = wechatData.getMessages(chat.id);
                const lastExistingMessage = Array.isArray(existingMessages) && existingMessages.length > 0
                    ? existingMessages[existingMessages.length - 1]
                    : null;
                const lastExistingTime = lastExistingMessage?.time && lastExistingMessage?.date
                    ? {
                        time: lastExistingMessage.time,
                        date: lastExistingMessage.date,
                        weekday: lastExistingMessage.weekday || ''
                    }
                    : null;
                if (!useRealTimeForReply && lastExistingTime && (!timelineCursor || parseStoryTs(lastExistingTime) > parseStoryTs(timelineCursor))) {
                    timelineCursor = lastExistingTime;
                }

                const normalizeStickerKeyword = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, '');
                const normalizeStickerDirectImageUrl = (rawUrl) => {
                    const value = String(rawUrl || '').trim();
                    if (!value) return '';
                    const normalized = value.startsWith('//') ? `https:${value}` : value;
                    if (!/^https?:\/\//i.test(normalized)) return '';
                    try {
                        const urlObj = new URL(normalized);
                        if (!/^https?:$/i.test(urlObj.protocol)) return '';
                        if (!/\.(?:png|jpe?g|gif|webp|avif|bmp|svg)(?:$|[?#])/i.test(urlObj.pathname)) return '';
                        return urlObj.href;
                    } catch (e) {
                        return '';
                    }
                };
                const customEmojis = Array.isArray(wechatData.getCustomEmojis?.())
                    ? wechatData.getCustomEmojis()
                    : [];

                lines.forEach((line, lineIndex) => {
                    const trimmedLine = line.trim();
                    if (!trimmedLine) return;

                    let messageTime = timelineCursor || null;
                    if (useRealTimeForReply) {
                        const baseTimestamp = Number(timelineCursor?.timestamp || Date.now());
                        const nextTimestamp = (Number.isFinite(baseTimestamp) && baseTimestamp > 0 ? baseTimestamp : Date.now()) + Math.max(1, lineIndex + 1) * 1000;
                        messageTime = buildWechatRealTimeFields(nextTimestamp);
                        timelineCursor = messageTime;
                    } else if (tmForReply?.addMinutesToStoryTime && timelineCursor?.time && timelineCursor?.date) {
                        let minutesToAdd = 1;
                        if (typeof tmForReply.getWechatMessageMinutesToAdd === 'function') {
                            minutesToAdd = tmForReply.getWechatMessageMinutesToAdd(trimmedLine, { inBatch: true });
                        } else {
                            minutesToAdd = String(trimmedLine).replace(/\s+/g, '').length <= 12 ? 0 : 1;
                        }
                        minutesToAdd = Math.max(1, Number(minutesToAdd) || 0);
                        const nextStoryTime = tmForReply.addMinutesToStoryTime(timelineCursor, minutesToAdd);
                        if (nextStoryTime?.time && nextStoryTime?.date) {
                            messageTime = nextStoryTime;
                            timelineCursor = nextStoryTime;
                            if (typeof tmForReply.setTime === 'function') {
                                tmForReply.setTime(nextStoryTime.time, nextStoryTime.date, nextStoryTime.weekday || null);
                                checkCalendarScheduleReminders(tmForReply.getCurrentStoryTime?.() || nextStoryTime);
                            }
                        }
                    }

                    const stickerMatch = /^\[表情包\]\s*[（(]\s*([^)）]+?)\s*[)）]\s*$/.exec(trimmedLine);
                    const stickerKeyword = stickerMatch ? String(stickerMatch[1] || '').trim() : '';
                    const stickerUrl = normalizeStickerDirectImageUrl(stickerKeyword);
                    const normalizedStickerKeyword = normalizeStickerKeyword(stickerKeyword);
                    const matchedCustomEmoji = normalizedStickerKeyword
                        ? customEmojis.find(emoji => {
                            const nameNorm = normalizeStickerKeyword(emoji?.name);
                            const descNorm = normalizeStickerKeyword(emoji?.description);
                            return (nameNorm && nameNorm === normalizedStickerKeyword)
                                || (descNorm && descNorm === normalizedStickerKeyword);
                        })
                        : null;

                    const messagePayload = {
                        from: 'me',
                        content: trimmedLine,
                        type: 'text',
                        time: messageTime?.time,
                        date: messageTime?.date,
                        weekday: messageTime?.weekday,
                        timestamp: messageTime?.timestamp,
                        realTimestamp: messageTime?.realTimestamp,
                        avatar: wechatData.getUserInfo().avatar || '',
                        tavernMessageIndex: tavernIndex, // 🔥 传入楼层索引
                        batchId: batchId,                // 🔥 传入批次ID
                        fromMainChatTag: true,           // 🔥 标记来自正文解析
                        mainChatOrder: (sourceIndex * 100000) + lineIndex
                    };

                    // 与微信线上逻辑对齐：
                    // [表情包](描述) 先命中“我的表情”同名资源，命中则直接按自定义表情图片发送。
                    // 未命中则保持旧逻辑（sticker -> API / 无配置时关键词占位卡片）。
                    if (stickerUrl) {
                        messagePayload.type = 'sticker';
                        messagePayload.keyword = stickerKeyword;
                        messagePayload.stickerUrl = stickerUrl;
                        messagePayload.content = `[表情包]（${stickerKeyword}）`;
                    } else if (matchedCustomEmoji?.image) {
                        messagePayload.type = 'image';
                        messagePayload.content = String(matchedCustomEmoji.image || '').trim();
                        messagePayload.customEmojiId = String(matchedCustomEmoji.id || '').trim();
                        messagePayload.customEmojiName = String(matchedCustomEmoji.name || '').trim();
                        messagePayload.customEmojiDescription = String(
                            matchedCustomEmoji.description || matchedCustomEmoji.name || stickerKeyword
                        ).trim();
                    }

                    //  wechatData.addMessage 底层自带有防重复检测
                    const isAdded = wechatData.addMessage(chat.id, messagePayload);

                    if (isAdded) {
                        addedCount++;
                    }
                });

                // 4.  终极防闪烁：只有真正写入了新消息时，才执行保存和UI刷新！
                if (addedCount > 0) {
                    wechatData.saveData();

                    // 如果微信正好是打开状态，静默刷新界面
                    const wechatApp = window.currentWechatApp || window.ggp_currentWechatApp;
                    if (wechatApp) {
                        const messagesDiv = document.getElementById('chat-messages');
                        // 如果用户正停留在该联系人的聊天窗口
                        if (messagesDiv && wechatApp.currentChat && wechatApp.currentChat.id === chat.id) {
                            const messages = wechatData.getMessages(chat.id);
                            const userInfo = wechatData.getUserInfo();
                            messagesDiv.innerHTML = wechatApp.chatView.renderMessagesWithDateDividers(messages, userInfo);
                            messagesDiv.scrollTop = messagesDiv.scrollHeight; // 自动滚到底部

                            // 重新绑定长按菜单等事件
                            if (wechatApp.chatView.bindMessageLongPressEvents) {
                                wechatApp.chatView.bindMessageLongPressEvents();
                            }
                        } else {
                            // 刷新外层视图（比如更新聊天列表最新的消息预览）
                            wechatApp.render();
                        }
                    }
                }
            }).catch(err => {
                console.error('❌ 解析用户<回复>标签失败:', err);
            });
        }
    }

    async function processWechatMomentsPayloads(text, metadata = {}) {
        const sourceText = maskPhoneParserReasoningBlocks(text);
        if (!/"moments"\s*:/.test(sourceText)) return null;

        try {
            const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
            if (!window.VirtualPhone) window.VirtualPhone = {};

            const context = getContext();
            const chatId = context?.chatId || 'default';
            const conversationId = getCurrentTavernConversationIdentity(context);
            if (_lastWechatConversationId && _lastWechatConversationId !== conversationId) {
                window.VirtualPhone.wechatApp = null;
                window.VirtualPhone.cachedWechatData = null;
                window.currentWechatApp = null;
                window.ggp_currentWechatApp = null;
            }
            _lastWechatConversationId = conversationId;

            const existingWechatData = window.VirtualPhone.cachedWechatData
                || window.VirtualPhone.wechatApp?.wechatData
                || null;
            if (!window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.cachedWechatData = existingWechatData
                    || new module.WechatData(storage);
            }
            if (window.VirtualPhone.wechatApp
                && window.VirtualPhone.wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
            }

            const wechatData = window.VirtualPhone.cachedWechatData;
            const floor = Number(metadata.tavernMessageIndex);
            if (!existingWechatData && metadata.fromMainChatTag === true && Number.isFinite(floor)) {
                if (metadata.exactReplayForMessage === true) {
                    wechatData.removeMainChatTagMessagesAtFloor?.(floor);
                } else {
                    wechatData.rollbackToFloor?.(floor);
                }
            }
            return wechatData.ingestMomentsFromChatResponse?.(sourceText, metadata) || null;
        } catch (error) {
            console.warn('⚠️ [朋友圈] 微信并行动态解析失败:', error);
            return null;
        }
    }

    async function processWechatOfflinePaymentTags(text, metadata = {}) {
        const payments = parseOfflineWechatPayments(text);
        if (payments.length === 0) return [];

        const sourceConversationId = getCurrentTavernConversationIdentity();
        const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
        if (getCurrentTavernConversationIdentity() !== sourceConversationId) {
            console.warn('⚠️ [线上支付] 扣款前会话已切换，丢弃旧会话回调');
            return [];
        }

        if (!window.VirtualPhone) window.VirtualPhone = {};
        if (_lastWechatConversationId && _lastWechatConversationId !== sourceConversationId) {
            window.VirtualPhone.wechatApp = null;
            window.VirtualPhone.cachedWechatData = null;
            window.currentWechatApp = null;
            window.ggp_currentWechatApp = null;
        }
        _lastWechatConversationId = sourceConversationId;

        const existingWechatData = window.VirtualPhone.cachedWechatData
            || window.VirtualPhone.wechatApp?.wechatData
            || null;
        if (!window.VirtualPhone.cachedWechatData) {
            window.VirtualPhone.cachedWechatData = existingWechatData || new module.WechatData(storage);
        }
        if (window.VirtualPhone.wechatApp
            && window.VirtualPhone.wechatApp.wechatData !== window.VirtualPhone.cachedWechatData) {
            window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
        }

        const wechatData = window.VirtualPhone.cachedWechatData;
        const floor = Number(metadata.tavernMessageIndex);
        if (!existingWechatData && Number.isFinite(floor)) {
            if (metadata.exactReplayForMessage === true) {
                wechatData.removeMainChatTagMessagesAtFloor?.(floor);
            } else {
                wechatData.rollbackToFloor?.(floor);
            }
        }

        const results = payments.map((payment, paymentIndex) => {
            const referenceId = `wechat_offline_payment:${Number.isFinite(floor) ? floor : 'unknown'}:${payment.sourceIndex}:${paymentIndex}`;
            const ledgerCopy = getOfflineWechatPaymentLedgerCopy(payment);
            const duplicate = wechatData.getWalletTransactions?.()
                .find(record => String(record?.referenceId || '') === referenceId);
            if (duplicate) {
                if (duplicate.title !== ledgerCopy.title || duplicate.detail !== ledgerCopy.detail) {
                    duplicate.title = ledgerCopy.title;
                    duplicate.detail = ledgerCopy.detail;
                    wechatData.saveData?.();
                }
                return { success: true, duplicate: true, payment, transaction: duplicate };
            }

            const transaction = {
                type: 'shopping',
                title: ledgerCopy.title,
                detail: ledgerCopy.detail,
                source: 'offline_story',
                sourceApp: 'wechat',
                referenceId,
                date: payment.date,
                time: payment.time,
                fromMainChatTag: true,
                tavernMessageIndex: Number.isFinite(floor) ? floor : undefined,
                batchId: String(metadata.batchId || '').trim()
            };
            const result = wechatData.spendWalletBalance(payment.amount, null, transaction);
            if (!result.success) {
                const reason = result.reason === 'insufficient_balance'
                    ? `余额不足（当前 ¥${Number(result.balanceBefore || 0).toFixed(2)}，需扣 ¥${Number(payment.amount).toFixed(2)}）`
                    : '扣款金额无效';
                console.warn(`⚠️ [线上支付] ${reason}`, payment);
            }
            return { ...result, payment };
        });

        if (results.some(result => result.success && !result.duplicate)) {
            const wechatApp = window.VirtualPhone.wechatApp || window.currentWechatApp || window.ggp_currentWechatApp;
            if (document.querySelector('.wechat-wallet-ledger-page')) {
                wechatApp?.showWalletPage?.();
            }
        }
        return results;
    }

    function processWechatLikeTagsInSourceOrder(text, tavernIndex, batchId, isHistoryReplay = false, exactReplayForMessage = false, sourceRole = 'assistant') {
        const sourceText = maskPhoneParserReasoningBlocks(text);
        if (!sourceText) return;

        const tasks = [];
        const replySource = decodePhoneTagBoundaryEntities(sourceText, ['回复']);
        const replyRegex = /<回复([^>]+?)>[\s\S]*?<\/回复\1>/gi;
        let replyMatch;
        while ((replyMatch = replyRegex.exec(replySource)) !== null) {
            tasks.push({
                kind: 'reply',
                index: replyMatch.index,
                raw: replyMatch[0]
            });
        }

        const wechatTagDataList = resolveOfflineWechatCallDecisions(parseLightweightWechatTag(sourceText), {
            enabled: true, isUserSender: isWechatSenderCurrentUser
        });
        const singleChatNames = new Set(wechatTagDataList
            .filter(data => data?.type === 'wechat_message' && String(data?.chatType || '').toLowerCase() !== 'group')
            .map(data => normalizeWechatChatIdentityKey(data?.contact))
            .filter(Boolean));
        wechatTagDataList.forEach((wechatTagData) => {
            if (wechatTagData?.type === 'empty') return;
            const contactKey = normalizeWechatChatIdentityKey(wechatTagData?.contact);
            wechatTagData.hasSameNameSingleInBatch = !!contactKey && singleChatNames.has(contactKey);
            tasks.push({
                kind: 'wechat',
                index: Number.isFinite(wechatTagData.sourceIndex) ? wechatTagData.sourceIndex : Number.MAX_SAFE_INTEGER,
                data: wechatTagData
            });
        });

        tasks
            .sort((a, b) => a.index - b.index)
            .forEach((task) => {
                if (task.kind === 'reply') {
                    processUserReplyTags(task.raw, tavernIndex, batchId, { sourceIndex: task.index, sourceRole });
                    return;
                }
                if (task.kind === 'wechat' && task.data) {
                    task.data.sourceRole = sourceRole;
                    task.data.isHistoryReplay = isHistoryReplay || exactReplayForMessage;
                    task.data.tavernMessageIndex = tavernIndex;
                    task.data.batchId = batchId;
                    handlePhoneTag(task.data);
                }
            });
    }

    async function ensureWangxiangApp() {
        const module = await import(`./apps/wangxiang/wangxiang-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WANGXIANG_MODULE_REVISION}`);
        if (!window.VirtualPhone.wangxiangApp) {
            window.VirtualPhone.wangxiangApp = new module.WangxiangApp(phoneShell, storage);
        }
        return window.VirtualPhone.wangxiangApp.attachRuntime?.(phoneShell, storage)
            || window.VirtualPhone.wangxiangApp;
    }

    async function rollbackWangxiangTaskProgress(floor, exact = false) {
        let app = window.VirtualPhone?.wangxiangApp || null;
        if (!app) {
            const saved = storage?.get?.('wangxiang_task_progress_history', null);
            const hasHistory = Array.isArray(saved)
                ? saved.length > 0
                : (typeof saved === 'string' && saved.trim() !== '' && saved.trim() !== '[]');
            if (!hasHistory) return false;
            app = await ensureWangxiangApp();
        }
        return exact
            ? app.rollbackTaskProgressAtFloor(floor)
            : app.rollbackTaskProgressToFloor(floor);
    }

    async function processWangxiangTaskProgressTags(text, source = {}) {
        if (!/<任务进度>[\s\S]*?<\/任务进度>/i.test(String(text || ''))) return null;
        const app = await ensureWangxiangApp();
        const result = await app.applyTaskProgressText(text, source);
        if (result?.changed && currentApp === 'wangxiang') {
            await app.render();
        }
        if (result?.completions?.length) {
            await app.wangxiangView.showTaskProgressPopup(result.completions);
        }
        return result;
    }

    async function processWangxiangMarketplaceDeliveries() {
        let app = window.VirtualPhone?.wangxiangApp || null;
        let orders = app?.getMarketplaceOrders?.() || null;
        if (!Array.isArray(orders)) {
            try {
                const saved = storage?.get?.('wangxiang_marketplace_orders', null);
                orders = typeof saved === 'string' ? JSON.parse(saved) : saved;
            } catch (error) {
                orders = [];
            }
        }
        if (!Array.isArray(orders) || !orders.some(order => order?.status === 'shipping' || order?.status === 'paid')) return [];

        app = app || await ensureWangxiangApp();
        const deliveredOrders = await app.checkMarketplaceDeliveries({ showPopup: false, refreshTime: true });
        if (!deliveredOrders.length) return [];
        if (currentApp === 'wangxiang') await app.render();
        await app.wangxiangView.showMarketplaceDeliveryPopup(deliveredOrders);
        return deliveredOrders;
    }

    function onMessageReceived(messageId) {
        try {
            const context = getContext();
            if (!context || !context.chat) return;

            const index = typeof messageId === 'number' ? messageId : context.chat.length - 1;
            const message = context.chat[index];

            if (!message) return;

            // 🔥 核心护盾：默认忽略“非最新楼层”的渲染事件，防止旧楼层在重绘时被误当新消息重解析。
            // 仅当该楼层被 Swipe/Regenerate 显式标记后，才允许重新解析。
            const latestIndex = Math.max(0, context.chat.length - 1);
            const forcedReplay = consumeForcedReplayFloor(index, context.chatId);
            if (!forcedReplay && index < latestIndex) {
                return;
            }

            const swipeIndex = Number.isInteger(message.swipe_id) ? message.swipe_id : 0;

            // 🔥 核心修复：精准区分"历史回放"和"重新生成/滑动"
            // _phone_processed 仅标记"是否曾经处理过"，但重新生成/滑动时内容已经改变，
            // 必须用 swipe_id 作为辅助判断：如果 swipe 分支变了，即使 _phone_processed=true，也不是回放！
            let isHistoryReplay = false;
            if (message._phone_processed) {
                // 检查 swipe 分支是否变化
                const lastSwipeId = message._phone_lastSwipeId;
                if (lastSwipeId !== undefined && lastSwipeId !== swipeIndex) {
                    // swipe 变了：这是滑动操作，不是历史回放
                    isHistoryReplay = false;
                } else if (lastSwipeId === swipeIndex) {
                    // swipe 没变且已处理过：这是真正的历史回放（如F5刷新）
                    isHistoryReplay = true;
                } else {
                    // lastSwipeId 不存在但 _phone_processed=true：
                    // 可能是重新生成（酒馆替换了消息内容但保留了 _phone_processed）
                    // 此时需要检查内容是否变化
                    const currentText = (Array.isArray(message.swipes) && message.swipes.length > 0)
                        ? String(message.swipes[swipeIndex] || '') : (message.mes || '');
                    const lastHash = message._phone_lastContentHash;
                    const currentHash = currentText.length + '_' + currentText.substring(0, 50);
                    if (lastHash && lastHash !== currentHash) {
                        // 内容变了：重新生成
                        isHistoryReplay = false;
                    } else {
                        isHistoryReplay = true;
                    }
                }
            }
            if (forcedReplay) {
                isHistoryReplay = false;
            }
            message._phone_processed = true;
            message._phone_lastSwipeId = swipeIndex;
            // 🔥 核心修复：优先从 swipes 获取原始文本，避免 message.mes 中的 markdown 链接被渲染成 HTML
            // SillyTavern 会把 [转账](金额：100元) 当作 markdown 链接渲染成 <a href="金额：100元">转账</a>
            // 导致解析时 (金额：100元) 部分被"吞掉"
            let text = '';
            if (Array.isArray(message.swipes) && message.swipes.length > 0) {
                text = String(message.swipes[swipeIndex] || message.swipes[0] || '');
            }
            if (!text) {
                text = message.mes || '';
            }

            // 🔥 保存内容哈希，用于下次判断内容是否变化（重新生成检测）
            message._phone_lastContentHash = text.length + '_' + text.substring(0, 50);

            // 🔒 流式生成中不要落库微信/手机标签：否则会出现“通知已弹出，但同楼层后续流式事件又回滚清掉消息”。
            // 等酒馆生成结束后再解析最终楼层内容，保证通知和聊天记录一致。
            if (!isHistoryReplay && !message.is_user && isTavernPrimaryGenerationBusy()) {
                if (message._phone_stream_parse_timer) {
                    clearTimeout(message._phone_stream_parse_timer);
                }
                message._phone_processed = false;
                message._phone_stream_parse_timer = setTimeout(() => {
                    message._phone_stream_parse_timer = null;
                    onMessageReceived(index);
                }, 900);
                return;
            }

            // 🔥 新增：生成当前解析批次ID，用于清洗流式输出导致的重复片段
            const currentContentKey = String(text.length || 0) + '_' + String(text || '').slice(0, 120);
            if (message._phone_batch_content_key !== currentContentKey) {
                message._phone_batch_content_key = currentContentKey;
                message._phone_stable_batch_id = `batch_${context.chatId || 'chat'}_${index}_${swipeIndex}_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
            }
            const currentBatchId = message._phone_stable_batch_id || `batch_${context.chatId || 'chat'}_${index}_${swipeIndex}`;

            // 单独拦截用户消息，处理微信回复和用户主动短信标签。
            if (message.is_user) {
                const listenUserMessages = isPhoneUserMessageListenerEnabled();
                const explicitSmsTag = hasExplicitSmsTag(text);
                if (isPhoneFeatureEnabled() && !isHistoryReplay && (listenUserMessages || hasExplicitUserReplyTag(text) || hasExplicitWechatTag(text))) {
                    processWechatLikeTagsInSourceOrder(text, index, currentBatchId, true, false, 'user');
                }
                if (isPhoneFeatureEnabled() && !isHistoryReplay && explicitSmsTag) {
                    processUserSmsTags(text, index, currentBatchId);
                }
                // 用户楼层同样参与微博自动触发判断
                if (listenUserMessages) {
                    scheduleAutoWeiboIfDue({ reason: 'user_message' });
                }
                syncMofoBubbleFromLatestMessage({ messageIndex: index, text })
                    .catch(e => console.warn('Mofo bubble sync error:', e));
                return; // 用户消息处理完毕后退出，不走下面的 AI 标签解析链路
            }

            // ==========================================
            // 🚫 以下功能，只有在手机启用时才解析
            // ==========================================
            let exactReplayForMessage = false;
            if (!isPhoneFeatureEnabled()) {
                syncMofoBubbleFromLatestMessage({ messageIndex: index, text, updates: [] })
                    .catch(e => console.warn('Mofo bubble sync error:', e));
            }
            if (isPhoneFeatureEnabled()) {
                // 🔥🔥🔥 核心修复：在解析新标签之前，先回滚该楼层的旧数据！🔥🔥🔥
                // 这样无论是 Regenerate 还是 Swipe，都能正确清除旧消息再写入新消息。
                // 只对 AI 消息且非历史回放时执行。
                if (!isHistoryReplay && !message.is_user) {
                    try {
                        const wechatDataInstance = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
                        exactReplayForMessage = consumeExactReplayFloor(index, context.chatId);
                        if (exactReplayForMessage && wechatDataInstance && typeof wechatDataInstance.removeMainChatTagMessagesAtFloor === 'function') {
                            wechatDataInstance.removeMainChatTagMessagesAtFloor(index);
                        } else if (wechatDataInstance && typeof wechatDataInstance.rollbackToFloor === 'function') {
                            // 回滚当前楼层（含）及之后的数据，为新内容腾出空间
                            wechatDataInstance.rollbackToFloor(index);
                        }
                        rollbackPhoneSmsToFloor(index, exactReplayForMessage);
                        rollbackWangxiangTaskProgress(index, exactReplayForMessage)
                            .catch(error => console.warn('[Wangxiang] 正文应用前任务进度回滚失败:', error));
                    } catch (e) {
                        console.warn('⚠️ [手机插件] 消息渲染前回滚失败:', e);
                    }
                }

                // 🔥 新增：让 AI 也能使用 <回复xx> 标签替用户发消息
                if (!isHistoryReplay) {
                    processWechatMomentsPayloads(text, {
                        tavernMessageIndex: index,
                        batchId: currentBatchId,
                        fromMainChatTag: true,
                        exactReplayForMessage,
                        markUnread: true
                    });
                    processWechatLikeTagsInSourceOrder(text, index, currentBatchId, isHistoryReplay, exactReplayForMessage);
                    processWechatFriendRequestTags(text, {
                        tavernMessageIndex: index,
                        swipeId: swipeIndex,
                        batchId: currentBatchId
                    });
                    processWechatGroupInvitationTags(text, {
                        tavernMessageIndex: index,
                        swipeId: swipeIndex,
                        batchId: currentBatchId
                    }).catch(error => console.warn('[微信群聊邀请] 处理失败:', error));
                    processWechatOfflinePaymentTags(text, {
                        tavernMessageIndex: index,
                        batchId: currentBatchId,
                        exactReplayForMessage
                    }).catch(e => console.warn('Wechat offline payment tag process error:', e));
                    processMofoTags(text, { source: 'assistant', messageIndex: index }).then(updates => {
                        return syncMofoBubbleFromLatestMessage({ messageIndex: index, text, updates });
                    }).catch(e => console.warn('Mofo tag process error:', e));
                    processWangxiangTaskProgressTags(text, {
                        tavernMessageIndex: index,
                        batchId: currentBatchId
                    })
                        .catch(e => console.warn('Wangxiang task progress tag process error:', e))
                        .then(() => processWangxiangMarketplaceDeliveries())
                        .catch(e => console.warn('Wangxiang marketplace delivery check error:', e));
                } else {
                    syncMofoBubbleFromLatestMessage({ messageIndex: index, text })
                        .catch(e => console.warn('Mofo history bubble sync error:', e));
                }
                // 历史重绘也做幂等补录，用于修复旧解析器漏掉的同楼层短信。
                processSmsTags(text, index, currentBatchId, { isHistoryReplay });
                // 兼容旧版 <Phone> 标签
                const commands = parsePhoneCommands(text);
                commands.forEach(cmd => executePhoneCommand(cmd));

                // 📞 解析来电标签
                const phoneTagMatch = text.match(/<Phone>([\s\S]*?)<\/Phone>/i);
                if (phoneTagMatch) {
                    const phoneContent = phoneTagMatch[1];
                    const callMatch = phoneContent.match(PHONE_CALL_REGEX);
                    const recipientMatch = phoneContent.match(PHONE_RECIPIENT_REGEX);
                    const recipientText = String(recipientMatch?.[1] || '').trim();
                    const canTriggerPhoneCall = !!recipientText && isWechatRecipientCurrentUser(recipientText);
                    if (!canTriggerPhoneCall) {
                        console.warn('⚠️ [Phone] 跳过非用户接听人的电话标签:', recipientText || '(未填写)');
                    }
                    // 旧楼层重放/刷新时只保留通话记录数据，不应再次触发来电弹窗。
                    if (callMatch && canTriggerPhoneCall && !isHistoryReplay) handleIncomingPhoneCall(callMatch[1].trim());
                }

                // 兼容旧版微信标签
                const wechatMessages = parseWechatMessages(text);
                if (wechatMessages.length > 0) {
                    wechatMessages.forEach(msg => {
                        if (window.currentWechatApp) {
                            window.currentWechatApp.receiveMessage({
                                chatId: msg.chatId, from: msg.from, message: msg.content,
                                timestamp: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
                            });
                        }
                    });
                }

                // 📱 解析 <Weibo> 标签
                const weiboTagMatch = text.match(/<Weibo>([\s\S]*?)<\/Weibo>/i);
                if (weiboTagMatch && !isHistoryReplay) {
                    try {
                        import('./apps/weibo/weibo-data.js').then(module => {
                            const weiboData = window.VirtualPhone.weiboApp?.weiboData || new module.WeiboData(storage);
                            const parsed = weiboData.parseWeiboContent(text);
                                if (parsed.posts.length > 0) {
                                    parsed.posts.forEach((post, idx) => {
                                        post.id = Date.now().toString(36) + idx.toString(36) + Math.random().toString(36).substr(2, 4);
                                        if (!post.likeList) post.likeList = [];
                                        if (!post.commentList) post.commentList = [];
                                    });
                                weiboData.saveRecommendPosts(parsed.posts);
                                if (parsed.hotSearches.length > 0) weiboData.saveHotSearches(parsed.hotSearches);
                                window.VirtualPhone?.weiboApp?.handleExternalRecommendUpdate?.();
                                const weiboApp = currentApps.find(a => a.id === 'weibo');
                                if (weiboApp) { weiboApp.badge = parsed.posts.length; saveData(); }
                                showUnifiedPhoneNotification('微博', `收到 ${parsed.posts.length} 条新微博`, '📱', {
                                    ...WEIBO_NOTIFY_AVATAR,
                                    name: '微博',
                                    content: `收到 ${parsed.posts.length} 条新微博`,
                                    timeText: '刚刚',
                                    senderKey: `weibo:feed:${Date.now()}`
                                });
                            }
                        }).catch(e => console.warn('📱 微博模块加载失败:', e));
                    } catch (e) { console.warn('⚠️ [微博] 解析Weibo标签失败:', e); }
                }
            }

            // ==========================================
            // 🎵 音乐功能（无视开关，永远执行解析）
            // ==========================================
            MUSIC_TAG_REGEX.lastIndex = 0;
            let musicMatch;
            let hasMusicTag = false;
            const musicBlocks = [];
            while ((musicMatch = MUSIC_TAG_REGEX.exec(text)) !== null) {
                const block = String(musicMatch[1] || '').trim();
                if (block) musicBlocks.push(block);
            }
            if (musicBlocks.length === 0) {
                const looksLikeLooseMusicCard = /\[\s*Char\s*[|｜]/i.test(text) && /\[\s*Media\s*[|｜]/i.test(text);
                if (looksLikeLooseMusicCard) {
                    musicBlocks.push(String(text || ''));
                }
            }
            const latestMusicContent = musicBlocks[musicBlocks.length - 1];
            if (latestMusicContent) {
                hasMusicTag = true;

                // 🔥 核心修复：防止 F5 刷新网页时，历史记录里的旧音乐卡片覆盖当前最新的状态
                if (!isHistoryReplay) try {
                    // 解析卡片字段
                    const parsed = parseMusicCard(latestMusicContent);

                    // 🔥 强制唤醒：不管音乐APP是否打开过，收到标签立刻初始化并塞入歌曲
                    import(`./apps/music/music-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`).then(module => {
                        if (!window.VirtualPhone.musicApp) {
                            window.VirtualPhone.musicApp = new module.MusicApp(phoneShell, storage);
                            window.VirtualPhone.musicApp.initFloatingWidget();
                        }
                        const musicApp = window.VirtualPhone.musicApp;

                        musicApp.updateCardData(parsed);

                        // 提取歌曲并加入队列
                        if (parsed.media && parsed.media.length >= 2) {
                            for (let i = 0; i < parsed.media.length - 1; i += 2) {
                                const songName = parsed.media[i].trim();
                                const artistName = parsed.media[i + 1].trim();
                                if (songName && artistName) {
                                    const added = musicApp.addSongToQueue(songName, artistName);
                                    if (added) {
                                        phoneShell?.showNotification('收到新推荐歌曲', `${songName} - ${artistName}`, '🎵');
                                    }
                                }
                            }
                        }
                    }).catch(e => console.warn('🎵 音乐模块加载失败:', e));

                } catch (e) {
                    console.warn('⚠️ [音乐] 解析Music标签失败:', e);
                }
            }

            // 🔥 核心联动修复：如果 AI 重新生成/滑动到了新的一层，且这一层出错了【没有输出音乐标签】
            // 强制触发一次倒序扫描，让它回退并显示真实的【倒数第二次】音乐卡片，防止面板被旧废案卡死。
            if (!hasMusicTag && !isHistoryReplay) {
                if (window.VirtualPhone && window.VirtualPhone.musicApp) {
                    // 传入一个 true 标记，告诉底层这是“补救扫描”，不要打断当前音乐播放
                    window.VirtualPhone.musicApp._scanLastMessageForCard(true);
                }
            }

            // 📱 解析 <Weibo> 标签
            const weiboTagMatch = text.match(/<Weibo>([\s\S]*?)<\/Weibo>/i);

            // 🔥 核心修复：防止 F5 刷新网页时，历史记录里的旧微博把你"重新生成"的新微博覆盖掉！
            if (weiboTagMatch && !isHistoryReplay) {
                try {
                    import('./apps/weibo/weibo-data.js').then(module => {
                        const weiboData = window.VirtualPhone.weiboApp?.weiboData
                            || new module.WeiboData(storage);

                        const parsed = weiboData.parseWeiboContent(text);

                        if (parsed.posts.length > 0) {
                            // 为每条微博添加ID
                            parsed.posts.forEach((post, idx) => {
                                post.id = Date.now().toString(36) + idx.toString(36) + Math.random().toString(36).substr(2, 4);
                                if (!post.likeList) post.likeList = [];
                                if (!post.commentList) post.commentList = [];
                            });

                            // 缓存推荐内容
                            weiboData.saveRecommendPosts(parsed.posts);

                            if (parsed.hotSearches.length > 0) {
                                weiboData.saveHotSearches(parsed.hotSearches);
                            }

                            window.VirtualPhone?.weiboApp?.handleExternalRecommendUpdate?.();

                            // 更新badge
                            const weiboApp = currentApps.find(a => a.id === 'weibo');
                            if (weiboApp) {
                                weiboApp.badge = parsed.posts.length;
                                saveData();
                            }

                            showUnifiedPhoneNotification('微博', `收到 ${parsed.posts.length} 条新微博`, '📱', {
                                ...WEIBO_NOTIFY_AVATAR,
                                name: '微博',
                                content: `收到 ${parsed.posts.length} 条新微博`,
                                timeText: '刚刚',
                                senderKey: `weibo:feed:${Date.now()}`
                            });
                        }
                    }).catch(e => console.warn('📱 微博模块加载失败:', e));
                } catch (e) {
                    console.warn('⚠️ [微博] 解析Weibo标签失败:', e);
                }
            }


            // 使用 TreeWalker 智能清理页面上的标签
            setTimeout(hidePhoneTags, 150);

            // 🔥 自动写日记检测
            try {
                const triggerCtx = getContext();
                const triggerChatId = String(triggerCtx?.chatMetadata?.file_name || triggerCtx?.chatId || 'default_chat');
                const triggerChatLength = Array.isArray(triggerCtx?.chat) ? triggerCtx.chat.length : 0;
                if (triggerChatLength > 0) {
                    const autoDiaryState = ensureAutoDiaryState();
                    const diaryGeneration = autoDiaryState._autoDiaryGeneration;
                    autoDiaryState._autoDiaryProbeCount += 1;
                    // 懒加载 DiaryData 检查楼层差
                    import('./apps/diary/diary-data.js?v=20261110-batch-notifications').then(module => {
                        const diaryData = window.VirtualPhone.diaryApp?.diaryData
                            || new module.DiaryData(storage);
                        const diaryConfig = diaryData.getAutoSettings();
                        if (!diaryConfig?.autoEnabled) return;

                        const autoFloor = diaryConfig.autoFloor || 50;

                        // 🔥 核心修改：使用专属的自动记录独立标记，不再被手动日记干扰
                        const rawLastIdx = parseInt(diaryData.getAutoLastFloor(), 10);
                        let lastIdx = Number.isFinite(rawLastIdx) ? rawLastIdx : 0;
                        const latestFloor = Math.max(0, triggerChatLength - 1);
                        lastIdx = Math.max(0, Math.min(lastIdx, latestFloor));
                        if (lastIdx !== rawLastIdx) diaryData.setAutoLastFloor(lastIdx);

                        if ((latestFloor - lastIdx) >= autoFloor) {
                            // 🔥 延迟 5-8 秒执行，防止与其他扩展 API 并发冲突；执行前校验会话，避免切窗串写
                            const delay = 5000 + Math.random() * 3000;
                            const taskKey = `diary:auto:${triggerChatId}:${lastIdx}->${latestFloor}`;
                            if (autoDiaryState._autoDiaryQueuedKeys.has(taskKey)
                                || autoDiaryState._autoDiaryRunningKeys.has(taskKey)) return;
                            autoDiaryState._autoDiaryQueuedKeys.add(taskKey);
                            setTimeout(async () => {
                                autoDiaryState._autoDiaryQueuedKeys.delete(taskKey);
                                if (autoDiaryState._autoDiaryGeneration !== diaryGeneration) return;
                                const currentCtx = getContext();
                                const currentChatId = String(currentCtx?.chatMetadata?.file_name || currentCtx?.chatId || 'default_chat');
                                if (currentChatId !== triggerChatId) return;
                                autoDiaryState._autoDiaryRunningKeys.add(taskKey);
                                try {
                                    await diaryData.autoGenerateDiary({ chatId: triggerChatId });
                                } finally {
                                    autoDiaryState._autoDiaryRunningKeys.delete(taskKey);
                                }
                            }, delay);
                        }
                    }).catch(e => console.warn('[Diary] 自动日记模块加载失败:', e))
                        .finally(() => {
                            autoDiaryState._autoDiaryProbeCount = Math.max(0, autoDiaryState._autoDiaryProbeCount - 1);
                        });
                }
            } catch (diaryErr) {
                console.warn('[Diary] 自动日记检测异常:', diaryErr);
            }

            // 📱 自动微博生成检测（统一调度）
            scheduleAutoWeiboIfDue({ reason: 'ai_message' });
            scheduleAutoCalendarIfNeeded({ reason: 'ai_message' });
            if (!isHistoryReplay) {
                scheduleStoryImageAutoForMessage(context, index, message);
            }

        } catch (e) {
            console.error('❌ 消息处理失败:', e);
        }
    }

    // 📞 处理微信来电全局唤醒
    async function triggerWechatIncomingCall(chatId, callerName, callType = 'voice', queuedLines = [], offlineDecision = null) {
        if (offlineDecision && getCurrentTavernConversationIdentity() !== offlineDecision.conversationId) return;
        console.log('📞 [微信来电] 触发全局唤醒:', callerName, callType, chatId);

        // 强制展开手机抽屉
        const phonePanel = document.getElementById('phone-panel');
        const drawerIcon = document.getElementById('phoneDrawerIcon');
        openPhonePanelWithOutsideClose(phonePanel, drawerIcon);
        phonePanel?.classList?.remove('hidden');
        phonePanel?.classList?.add('open');

        const content = document.getElementById('phone-panel-content');
        if (content && (!content.querySelector('.phone-in-panel') || !phoneShell)) {
            try {
                await createPhoneInPanel();
            } catch (e) {
                console.warn('⚠️ 微信来电时创建手机壳失败:', e);
            }
        }

        try {
            const module = await import(`./apps/wechat/wechat-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WECHAT_MODULE_REVISION}`);
            if (!window.VirtualPhone) window.VirtualPhone = {};

            // 单例复用
            if (!window.VirtualPhone.wechatApp) {
                window.VirtualPhone.wechatApp = new module.WechatApp(phoneShell, storage);
            }
            // 🔥🔥🔥 核心修复：每次都要同步最新的数据实例，防止后台写入的消息丢失！🔥🔥🔥
            if (window.VirtualPhone.cachedWechatData) {
                window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
            }

            const wechatApp = window.VirtualPhone.wechatApp;
            window.currentWechatApp = wechatApp;
            window.ggp_currentWechatApp = wechatApp;
            currentApp = 'wechat';

            // 强行切进目标联系人聊天页
            if (chatId) {
                // 1. 强制扒掉所有可能残留的第三方 App 全局皮肤（解决蜜语UI污染问题）
                document.querySelectorAll('.phone-body-panel-honey').forEach(el => el.classList.remove('phone-body-panel-honey'));

                // 2. 重建完整的物理视图栈，确保滑动返回路径平滑无白屏 (桌面 -> 微信列表 -> 聊天窗口)
                if (phoneShell) {
                    phoneShell.viewHistory = [];
                    // 先渲染桌面入栈作为最底层垫片
                    if (window.VirtualPhone && window.VirtualPhone.home) {
                        window.VirtualPhone.home.render();
                    }
                }

                // 3. 渲染微信主列表入栈作为第二层垫片
                wechatApp.currentView = 'chats';
                wechatApp.currentChat = null;
                wechatApp.render();

                // 4. 最后打开具体聊天窗口入栈（处于最顶层）
                wechatApp.openChat(chatId);
            } else {
                wechatApp.render();
            }

            const safeQueuedLines = Array.isArray(queuedLines) ? queuedLines : [];
            const targetChat = wechatApp.currentChat || wechatApp.wechatData?.getChat?.(chatId) || {
                id: chatId,
                name: callerName || '对方',
                avatar: '👤'
            };

            if (offlineDecision) {
                if (getCurrentTavernConversationIdentity() !== offlineDecision.conversationId) return;
                if (offlineDecision.outgoingPending) {
                    if (callType === 'video') wechatApp.chatView?.startVideoCall();
                    else wechatApp.chatView?.startVoiceCall();
                    return;
                }
                if (!wechatApp.wechatData.getMessages(chatId).some(message => message.id === offlineDecision.recordId)) return;
                const options = { initialUserLines: offlineDecision.userLines, initialTranscript: offlineDecision.transcript,
                    offlineRecordId: offlineDecision.recordId, offlineRecordSource: offlineDecision.recordSource,
                    initialElapsedSeconds: offlineDecision.initialElapsedSeconds, storyCallStart: offlineDecision.storyCallStart, callType };
                const greeting = Array.isArray(options.initialTranscript) ? '' : safeQueuedLines.join('\n');
                if (callType === 'video') wechatApp.chatView?.showVideoCallInterface(targetChat, greeting, options);
                else wechatApp.chatView?.showVoiceCallInterface(targetChat, greeting, options);
                return;
            }

            if (callType === 'video') {
                if (typeof wechatApp.chatView?.showIncomingVideoCall === 'function') {
                    wechatApp.chatView.showIncomingVideoCall(targetChat, safeQueuedLines);
                } else {
                    wechatApp.chatView?.showIncomingVoiceCall?.(targetChat, safeQueuedLines);
                }
            } else {
                wechatApp.chatView?.showIncomingVoiceCall?.(targetChat, safeQueuedLines);
            }
        } catch (err) {
            console.error('❌ 加载微信来电模块失败:', err);
        }
    }

    // 📞 处理来电
    function handleIncomingPhoneCall(callerName) {
        console.log('📞 [来电] 检测到来电:', callerName);

        // 自动打开手机面板（如果关闭）
        const phonePanel = document.getElementById('phone-panel');
        const drawerIcon = document.getElementById('phoneDrawerIcon');
        if (phonePanel && !phonePanel.classList.contains('phone-panel-open')) {
            openPhonePanelWithOutsideClose(phonePanel, drawerIcon);

            // 确保手机界面已创建
            const content = document.getElementById('phone-panel-content');
            if (content && !content.querySelector('.phone-in-panel')) {
                createPhoneInPanel();
            }
        }

        // 动态加载 phone-app.js 并创建单例
        import(`./apps/phone/phone-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_CALL_MODULE_REVISION}`).then(module => {
            if (!window.VirtualPhone.phoneApp) {
                window.VirtualPhone.phoneApp = new module.PhoneApp(phoneShell, storage);
            }
            window.VirtualPhone.phoneApp.attachEnvironment?.(phoneShell, storage);
            currentApp = 'phone';

            // 派发来电事件
            window.dispatchEvent(new CustomEvent('phone:incomingCall', {
                detail: { callerName }
            }));
        }).catch(err => {
            console.error('❌ 加载通话模块失败:', err);
        });
    }

    function onChatChanged() {
        window.VirtualPhone?.offlineWechat?.reset();
        activeWechatRequestItem = null;
        acceptedWechatGroupInvitationIds.clear();
        wechatFriendRequestPopupQueue.length = 0;
        wechatFriendRequestPopupActive = false;
        seenWechatFriendRequestFingerprints.clear();
        document.getElementById('st-phone-wechat-friend-request-modal')?.remove();
        // 🔄 切换会话时清空自动微博队列，避免旧会话任务串入新会话
        resetAutoWeiboQueue('chat_changed');
        resetAutoDiaryQueue('chat_changed');
        storyImageAutoScheduler?.reset?.('chat_changed');
        ensureWechatInteractionDefaults();
        invalidateMofoBubbleSync();

        // 🔥 切换会话时彻底清空微信单例缓存，防止数据串味
        if (window.VirtualPhone) {
            window.VirtualPhone.wechatApp = null;
            window.VirtualPhone.cachedWechatData = null;
            window.VirtualPhone.cachedMofoData = null;
            // 🔥 清空日记缓存，防止切换聊天后数据串味
            if (window.VirtualPhone.diaryApp) {
                window.VirtualPhone.diaryApp.clearCache();
            }
            // 🔥 清空通话缓存
            if (window.VirtualPhone.phoneApp) {
                window.VirtualPhone.phoneApp.clearCache();
            }
            window.VirtualPhone.cachedPhoneCallData?.clearCache?.();
            // 📱 清空微博缓存
            if (window.VirtualPhone.weiboApp) {
                window.VirtualPhone.weiboApp.clearCache();
            }
            // 𝕏 清空帖子与评论缓存，切换后重新读取当前聊天数据
            if (window.VirtualPhone.xApp) {
                window.VirtualPhone.xApp.clearCache();
            }
            // 🌐 清空万象任务缓存，切换后重新读取当前聊天文件
            if (window.VirtualPhone.wangxiangApp) {
                window.VirtualPhone.wangxiangApp.clearCache();
            }
            // 🍯 清空蜜语实例，避免切换会话后复用未绑定当前手机壳/旧会话数据的懒加载实例
            if (window.VirtualPhone.honeyApp) {
                try {
                    window.VirtualPhone.honeyApp.honeyData?.clearCache?.();
                    window.VirtualPhone.honeyApp.deactivate?.();
                } catch (e) {
                    console.warn('[ST-Phone] 切换会话清理 Honey 实例失败:', e);
                }
                window.VirtualPhone.honeyApp = null;
            }
            // 🪄 清空魔坊缓存
            if (window.VirtualPhone.mofoApp) {
                window.VirtualPhone.mofoApp.clearCache();
            }
            // 📅 清空日历缓存，防止设定节日/日程在切换会话后串味
            if (window.VirtualPhone.calendarApp) {
                window.VirtualPhone.calendarApp.clearCache();
            }
            if (window.VirtualPhone._calendarReminderApp) {
                window.VirtualPhone._calendarReminderApp.clearCache();
            }
            _lastCalendarReminderCheckTime = null;
            const autoCalendarState = ensureAutoCalendarState();
            autoCalendarState._autoCalendarGeneration += 1;
            autoCalendarState._autoCalendarQueued = false;
            // 🎵 音乐：清空缓存 + 刷新悬浮窗 + 扫描当前会话卡片
            if (window.VirtualPhone.musicApp) {
                window.VirtualPhone.musicApp.onChatChanged(storage);
            }
            // 🎮 猫盒：重新绑定当前会话存档，避免切换角色后沿用上一只小猫
            if (window.VirtualPhone.gamesApp) {
                window.VirtualPhone.gamesApp.onChatChanged?.(storage);
            }
        }
        window.currentWechatApp = null;
        window.ggp_currentWechatApp = null;
        _lastWechatConversationId = null;
        _forcedReplayFloors.clear();

        // 🔥 清除 timeManager 缓存，强制切换后重新从所有来源取最晚时间
        const tm = window.VirtualPhone?.timeManager;
        if (tm) {
            tm.clearCache();
        }

        applyPendingPhoneDataMigrationToCurrentChat();

        // 🔥 界面保护：如果手机正停留在应用界面，强制退回主屏幕
        if (currentApp !== null) {
            currentApp = null;
            if (phoneShell) {
                phoneShell.setContent('');
            }
            window.dispatchEvent(new Event('phone:goHome'));
        }

        loadData();

        setTimeout(() => {
            rebuildMofoStateAndSyncBubble()
                .then(() => refreshMofoInlineMessages())
                .catch(e => console.warn('Mofo chat change refresh error:', e));
        }, 120);

        // 🔥 切换会话时，按需加载 TimeManager 和 PromptManager
        // 这样聊天时提示词能正常注入，不需要先打开手机面板
        loadTimeManager();
        loadPromptManager();
        resetWechatOnlineProactiveSessionTimer('chat_changed');

        // 🎵 如果 musicApp 不存在但新会话开启了悬浮窗，需要创建
        if (!window.VirtualPhone?.musicApp && storage?.get('music_show_floating', false)) {
            import(`./apps/music/music-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`).then(module => {
                if (!window.VirtualPhone.musicApp) {
                    window.VirtualPhone.musicApp = new module.MusicApp(null, storage);
                    window.VirtualPhone.musicApp.initFloatingWidget();
                    window.VirtualPhone.musicApp._scanLastMessageForCard(true);
                }
            }).catch(e => console.warn('🎵 悬浮窗模块加载失败:', e));
        }

        if (homeScreen) {
            homeScreen.apps = currentApps;
            homeScreen.render();
        }

        phoneShell?.updateStatusBarTime?.();

        // 切换会话后重新处理标签隐藏
        setTimeout(hidePhoneTags, 500);
    }

    // <phone> 和来电标记由酒馆正则隐藏；其他协议仍由 hidePhoneTags 兼容处理。

    function getContext() {
        return (typeof SillyTavern !== 'undefined' && SillyTavern.getContext)
            ? SillyTavern.getContext()
            : null;
    }

    // 🔧 辅助函数：计算下一分钟
    function calculateNextMinute(time) {
        try {
            const [hour, minute] = time.split(':').map(Number);
            const totalMinutes = hour * 60 + minute + 1;
            const newHour = Math.floor(totalMinutes / 60) % 24;
            const newMinute = totalMinutes % 60;
            return `${String(newHour).padStart(2, '0')}:${String(newMinute).padStart(2, '0')}`;
        } catch (e) {
            return time;
        }
    }

    function normalizePhoneShellScalePercent(value) {
        const raw = Number.parseFloat(value);
        if (!Number.isFinite(raw)) return 100;
        return Math.max(80, Math.min(120, Math.round(raw)));
    }

    function applyPhoneShellScale(value) {
        const percent = normalizePhoneShellScalePercent(value);
        const widthScale = percent / 100;
        const heightScale = widthScale * 0.95;
        document.documentElement.style.setProperty('--phone-shell-width-scale', widthScale.toFixed(4));
        document.documentElement.style.setProperty('--phone-shell-height-scale', heightScale.toFixed(4));
        return percent;
    }

    const PHONE_FONT_SCALE_MIN = 70;
    const PHONE_FONT_SCALE_MAX = 130;
    const PHONE_FONT_SCALE_DEFAULT = 100;
    const globalFontScaleState = {
        percent: PHONE_FONT_SCALE_DEFAULT,
        root: null,
        observer: null,
        entries: new Map(),
        needsRescan: true,
        frameId: null
    };

    function normalizePhoneFontScalePercent(value) {
        const raw = Number.parseFloat(value);
        if (!Number.isFinite(raw)) return PHONE_FONT_SCALE_DEFAULT;
        return Math.max(PHONE_FONT_SCALE_MIN, Math.min(PHONE_FONT_SCALE_MAX, Math.round(raw)));
    }

    function isProtectedPhoneFontElement(element) {
        if (!(element instanceof HTMLElement)) return true;
        if (element.closest('.phone-statusbar')) return true;
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH', 'IMG', 'PICTURE', 'VIDEO', 'AUDIO', 'CANVAS', 'SOURCE', 'I'].includes(element.tagName)) {
            return true;
        }
        if (element.matches('[aria-hidden=true], [role=img], .app-icon-emoji, .emoji-icon, .material-icons, .material-symbols-outlined, .fa, .fas, .far, .fab, .fal, .fad, .fa-solid, .fa-regular, .fa-brands')) {
            return true;
        }
        return Array.from(element.classList).some((className) => /^fa-/.test(className));
    }

    function hasDirectPhoneText(element) {
        return Array.from(element.childNodes).some((node) => (
            node.nodeType === Node.TEXT_NODE && String(node.nodeValue || '').trim()
        ));
    }

    function shouldScalePhoneFontElement(element) {
        if (!(element instanceof HTMLElement) || isProtectedPhoneFontElement(element)) return false;
        if (element.matches('input, textarea, select, button, option, [contenteditable=true], [contenteditable=plaintext-only]')) {
            return true;
        }
        return hasDirectPhoneText(element);
    }

    function restorePhoneFontEntry(entry) {
        const { element, inlineFontSize, inlineFontSizePriority, inlineLineHeight, inlineLineHeightPriority } = entry;
        if (!element?.style) return;
        if (inlineFontSize) element.style.setProperty('font-size', inlineFontSize, inlineFontSizePriority);
        else element.style.removeProperty('font-size');
        if (inlineLineHeight) element.style.setProperty('line-height', inlineLineHeight, inlineLineHeightPriority);
        else element.style.removeProperty('line-height');
    }

    function capturePhoneFontEntry(element, mode = 'scale') {
        const computed = window.getComputedStyle(element);
        const baseFontSize = Number.parseFloat(computed.fontSize);
        if (!Number.isFinite(baseFontSize) || baseFontSize <= 0) return null;

        const computedLineHeight = Number.parseFloat(computed.lineHeight);
        const lineHeightRatio = computedLineHeight / baseFontSize;
        return {
            element,
            mode,
            baseFontSize,
            baseLineHeight: Number.isFinite(computedLineHeight) && lineHeightRatio >= 1 && lineHeightRatio <= 2.2
                ? computedLineHeight
                : null,
            inlineFontSize: element.style.getPropertyValue('font-size'),
            inlineFontSizePriority: element.style.getPropertyPriority('font-size'),
            inlineLineHeight: element.style.getPropertyValue('line-height'),
            inlineLineHeightPriority: element.style.getPropertyPriority('line-height')
        };
    }

    function rescanGlobalPhoneFonts(root) {
        globalFontScaleState.entries.forEach(restorePhoneFontEntry);

        const elements = [root, ...root.querySelectorAll('*')];
        const activeElements = new Set();
        elements.forEach((element) => {
            if (!(element instanceof HTMLElement)) return;
            const mode = isProtectedPhoneFontElement(element)
                ? 'protect'
                : (shouldScalePhoneFontElement(element) ? 'scale' : null);
            if (!mode) return;
            activeElements.add(element);
            const existing = globalFontScaleState.entries.get(element);
            if (!existing || existing.mode !== mode) {
                const entry = capturePhoneFontEntry(element, mode);
                if (entry) globalFontScaleState.entries.set(element, entry);
            }
        });

        globalFontScaleState.entries.forEach((entry, element) => {
            if (!element.isConnected || !root.contains(element) || !activeElements.has(element)) {
                restorePhoneFontEntry(entry);
                globalFontScaleState.entries.delete(element);
            }
        });
    }

    function renderGlobalPhoneFontScale() {
        globalFontScaleState.frameId = null;
        const root = document.getElementById('phone-panel-content');
        if (!root) return;

        if (globalFontScaleState.root !== root) {
            globalFontScaleState.observer?.disconnect();
            globalFontScaleState.entries.forEach(restorePhoneFontEntry);
            globalFontScaleState.entries.clear();
            globalFontScaleState.root = root;
            globalFontScaleState.needsRescan = true;
            globalFontScaleState.observer = new MutationObserver((mutations) => {
                const needsRescan = mutations.some((mutation) => {
                    if (mutation.type === 'characterData') {
                        return !globalFontScaleState.entries.has(mutation.target.parentElement);
                    }
                    const changedNodes = [...mutation.addedNodes, ...mutation.removedNodes];
                    if (changedNodes.some((node) => node.nodeType === Node.ELEMENT_NODE)) return true;
                    return !globalFontScaleState.entries.has(mutation.target);
                });
                if (!needsRescan) return;
                globalFontScaleState.needsRescan = true;
                requestGlobalPhoneFontScaleRender();
            });
            globalFontScaleState.observer.observe(root, {
                childList: true,
                subtree: true,
                characterData: true
            });
        }

        if (globalFontScaleState.needsRescan) {
            rescanGlobalPhoneFonts(root);
            globalFontScaleState.needsRescan = false;
        }

        const scale = globalFontScaleState.percent / 100;
        globalFontScaleState.entries.forEach((entry, element) => {
            if (!element.isConnected || !root.contains(element)) return;
            if (globalFontScaleState.percent === PHONE_FONT_SCALE_DEFAULT) {
                restorePhoneFontEntry(entry);
                return;
            }

            const fontSize = entry.mode === 'protect' ? entry.baseFontSize : entry.baseFontSize * scale;
            element.style.setProperty('font-size', `${fontSize.toFixed(2)}px`, 'important');
            if (entry.mode === 'scale' && entry.baseLineHeight) {
                element.style.setProperty('line-height', `${(entry.baseLineHeight * scale).toFixed(2)}px`, 'important');
            } else if (entry.inlineLineHeight) {
                element.style.setProperty('line-height', entry.inlineLineHeight, entry.inlineLineHeightPriority);
            } else {
                element.style.removeProperty('line-height');
            }
        });
    }

    function requestGlobalPhoneFontScaleRender() {
        if (globalFontScaleState.frameId !== null) return;
        globalFontScaleState.frameId = window.requestAnimationFrame(renderGlobalPhoneFontScale);
    }

    function applyGlobalFontScale(value) {
        const percent = normalizePhoneFontScalePercent(value);
        globalFontScaleState.percent = percent;
        document.documentElement.style.setProperty('--phone-font-scale', (percent / 100).toFixed(4));
        requestGlobalPhoneFontScaleRender();
        return percent;
    }

    function refreshGlobalFontScale() {
        globalFontScaleState.needsRescan = true;
        requestGlobalPhoneFontScaleRender();
    }

    function ensureGlobalTextColorOverrideStyle(color = null) {
        const safeColor = String(color || storage.get('phone-global-text') || '#000000').trim() || '#000000';
        const styleId = 'st-phone-global-text-color-override';
        const existing = document.getElementById(styleId);
        const style = existing || document.createElement('style');
        style.id = styleId;
        style.setAttribute('data-owner', 'yuzuki-phone');
        const cssText = `
            #phone-panel-content,
            #phone-panel-content .phone-screen,
            #phone-panel-content .phone-body-panel,
            #phone-panel-content .settings-app {
                --phone-global-text: ${safeColor} !important;
                --settings-text-color: ${safeColor} !important;
                --settings-muted-text-color: ${safeColor} !important;
            }

            #phone-panel-content .phone-screen:not(:has(.wechat-app)):not(:has(.honey-app)):not(:has(.games-app)):not(:has(.music-app)) :is(
                .app-name, .home-social-name, .home-mini-name,
                .home-card-title, .home-card-desc, .home-settings-title, .home-settings-chevron,
                .home-time, .time-large, .date, .home-time-date, .home-time-weekday,
                .setting-label, .setting-desc, .setting-value, .setting-info,
                .settings-subsection-title, .phone-shell-scale-value, .app-name-custom-label,
                .wechat-chat-name, .wechat-chat-last, .wechat-chat-time,
                .wechat-contact-name, .wechat-contact-signature,
                .message-text, .message-time,
                .album-title, .album-subtitle, .album-empty-title, .album-empty-copy,
                .album-preview-name, .album-preview-path, .album-source,
                .mofo-app, .yzp-calendar-settings-label, .yzp-calendar-settings-desc,
                .yzp-calendar-add-title, .yzp-calendar-add-date,
                .yzp-calendar-memo-text, .yzp-calendar-memo-time-inline,
                .yzp-calendar-detail-date, .yzp-calendar-detail-body
            ):not(
                .app-icon-emoji, .app-badge, .phone-punch-hole,
                .phone-statusbar *, .statusbar-left *, .statusbar-right *,
                .phone-call-active *, .phone-call-incoming *,
                .setting-btn[style*="color: #ff"], .setting-btn[style*="color:#ff"],
                .setting-btn[style*="color: #d9"], .setting-btn[style*="color:#d9"],
                .album-danger-btn, .yzp-calendar-delete-btn
            ) {
                color: ${safeColor} !important;
                text-shadow: none !important;
            }
        `;
        if (style.textContent !== cssText) style.textContent = cssText;
        if (!existing) document.head.appendChild(style);
    }

    function applyGlobalTextColor(color = null) {
        const safeColor = String(color || storage.get('phone-global-text') || '#000000').trim() || '#000000';
        document.documentElement.style.setProperty('--phone-global-text', safeColor);
        document.querySelectorAll('#phone-panel-content, #phone-panel-content .phone-screen, .phone-body-panel, .settings-app').forEach((root) => {
            root.style.setProperty('--phone-global-text', safeColor);
            root.style.setProperty('--settings-text-color', safeColor);
            root.style.setProperty('--settings-muted-text-color', safeColor);
        });
        ensureGlobalTextColorOverrideStyle(safeColor);
        return safeColor;
    }

    // 🎨 初始化颜色设置（新版：统一全局文字颜色）
    function initColors() {
        // 只读取全局文字颜色（默认黑色）
        const globalTextColor = storage.get('phone-global-text') || '#000000';
        const phoneFrameColor = storage.get('phone-frame-color') || '#1a1a1a';
        const receiptBackgroundColor = String(storage.get('phone-receipt-background') || '#fbfcff').trim();
        const phoneShellScale = storage.get('phone-shell-scale') || 100;
        const phoneFontScale = storage.get('phone-font-scale') || PHONE_FONT_SCALE_DEFAULT;

        // 设置CSS变量
        applyGlobalTextColor(globalTextColor);
        document.documentElement.style.setProperty('--phone-frame-color', phoneFrameColor);
        document.documentElement.style.setProperty('--phone-receipt-background', /^#[0-9a-f]{6}$/i.test(receiptBackgroundColor) ? receiptBackgroundColor : '#fbfcff');
        applyPhoneShellScale(phoneShellScale);
        applyGlobalFontScale(phoneFontScale);

    }

    async function ensureGlobalPhoneCSS() {
        const styleId = 'st-phone-global-css';
        const existing = document.getElementById(styleId);
        if (existing?.getAttribute('data-version') === ST_PHONE_VERSION
            && existing?.getAttribute('data-revision') === ST_PHONE_CSS_REVISION) {
            ensurePhoneCssIsolationGuard();
            return;
        }

        if (_globalCssLoadingPromise) {
            await _globalCssLoadingPromise;
            ensurePhoneCssIsolationGuard();
            return;
        }

        _globalCssLoadingPromise = (async () => {
            try {
                const resp = await fetch(ST_PHONE_GLOBAL_CSS_URL, { cache: 'no-cache' });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const cssText = await resp.text();
                let finalCssText = cssText;
                if (finalCssText.charCodeAt(0) === 0xFEFF) {
                    finalCssText = finalCssText.slice(1);
                }
                finalCssText = finalCssText.replaceAll(
                    './assets/vendor/fontawesome/fa-regular-400.woff2',
                    ST_PHONE_REGULAR_FONT_URL
                );

                const style = document.createElement('style');
                style.id = styleId;
                style.setAttribute('data-owner', 'yuzuki-phone');
                style.setAttribute('data-source', ST_PHONE_GLOBAL_CSS_URL);
                style.setAttribute('data-version', ST_PHONE_VERSION);
                style.setAttribute('data-revision', ST_PHONE_CSS_REVISION);
                style.textContent = finalCssText;
                existing?.remove();
                document.head.appendChild(style);
            } catch (err) {
                console.error('❌ phone.css 动态注入失败:', err);
            }
        })();

        await _globalCssLoadingPromise;
        ensurePhoneCssIsolationGuard();
    }

    function ensurePhoneCssIsolationGuard() {
        const head = document.head;
        if (!head) return;

        let guardStyle = document.getElementById('st-phone-css-isolation-guard');
        if (!guardStyle) {
            guardStyle = document.createElement('style');
            guardStyle.id = 'st-phone-css-isolation-guard';
            guardStyle.setAttribute('data-owner', 'yuzuki-phone');
            guardStyle.textContent = `
                /* Protect the phone from character-card/regex CSS injected into document.head. */
                #phone-panel-content .phone-screen .wechat-app.wechat-app {
                    width: 100% !important;
                    height: 100% !important;
                    min-width: 0 !important;
                    min-height: 0 !important;
                    display: flex !important;
                    flex-direction: column !important;
                    position: relative !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                    isolation: isolate !important;
                }

                #phone-panel-content .phone-screen .phone-view-current:has(> .wechat-app) {
                    display: block !important;
                    width: 100% !important;
                    height: 100% !important;
                    min-width: 0 !important;
                    min-height: 0 !important;
                    max-width: none !important;
                    max-height: none !important;
                    position: absolute !important;
                    inset: 0 !important;
                    overflow: hidden !important;
                    box-sizing: border-box !important;
                }

                #phone-panel-content .phone-screen .wechat-app > .wechat-header {
                    flex: 0 0 68px !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    height: 68px !important;
                    min-height: 68px !important;
                    max-height: 68px !important;
                    position: relative !important;
                    inset: auto !important;
                    box-sizing: border-box !important;
                }

                #phone-panel-content .phone-screen .wechat-app > .wechat-content.wechat-content {
                    display: flex !important;
                    flex: 1 1 0 !important;
                    flex-direction: column !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: 0 !important;
                    min-height: 0 !important;
                    max-height: none !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow-x: hidden !important;
                    overflow-y: auto !important;
                    box-sizing: border-box !important;
                    contain: layout style !important;
                    overscroll-behavior-y: contain !important;
                    touch-action: pan-y !important;
                    -webkit-overflow-scrolling: touch !important;
                }

                #phone-panel-content .phone-screen .wechat-app > .wechat-content.wechat-content:has(> .chat-room) {
                    overflow: hidden !important;
                    contain: layout paint !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-room.chat-room {
                    inset: 0 !important;
                    display: flex !important;
                    flex-direction: column !important;
                    background-color: transparent !important;
                    background-size: cover !important;
                    background-position: center !important;
                    background-repeat: no-repeat !important;
                    overflow: hidden !important;
                    width: auto !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    min-height: 0 !important;
                    max-height: none !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    box-sizing: border-box !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-messages.chat-messages {
                    flex: 1 1 0 !important;
                    min-width: 0 !important;
                    min-height: 0 !important;
                    overflow-x: hidden !important;
                    overflow-y: auto !important;
                    background: transparent !important;
                    box-sizing: border-box !important;
                    width: 100% !important;
                    max-width: none !important;
                    height: 0 !important;
                    max-height: none !important;
                    margin: 0 !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    contain: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area {
                    display: flex !important;
                    flex-direction: column !important;
                    align-items: stretch !important;
                    justify-content: flex-start !important;
                    gap: 0 !important;
                    width: 100% !important;
                    flex: 0 0 auto !important;
                    position: relative !important;
                    left: auto !important;
                    right: auto !important;
                    bottom: auto !important;
                    box-sizing: border-box !important;
                    height: auto !important;
                    min-height: 0 !important;
                    max-height: none !important;
                    margin: 0 !important;
                    padding-top: 0 !important;
                    background: transparent !important;
                    background-image: none !important;
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                    isolation: isolate !important;
                    overflow: hidden !important;
                    contain: none !important;
                    transform: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area::before {
                    content: '' !important;
                    position: absolute !important;
                    inset: 0 !important;
                    z-index: 0 !important;
                    pointer-events: none !important;
                    background: rgba(255, 255, 255, 0.15) !important;
                    backdrop-filter: blur(35px) saturate(200%) !important;
                    -webkit-backdrop-filter: blur(35px) saturate(200%) !important;
                    transform: translateZ(0) !important;
                    -webkit-transform: translateZ(0) !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area > * {
                    position: relative !important;
                    z-index: 1 !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area.has-quick-replies {
                    border-top: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area.has-quick-replies::before {
                    display: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area.has-quick-replies .chat-input-bar.chat-input-bar {
                    position: relative !important;
                    isolation: isolate !important;
                    overflow: hidden !important;
                    border-top: 0.5px solid rgba(0, 0, 0, 0.15) !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area.has-quick-replies .chat-input-bar.chat-input-bar::before {
                    content: '' !important;
                    position: absolute !important;
                    inset: 0 !important;
                    z-index: 0 !important;
                    pointer-events: none !important;
                    background: rgba(255, 255, 255, 0.15) !important;
                    backdrop-filter: blur(35px) saturate(200%) !important;
                    -webkit-backdrop-filter: blur(35px) saturate(200%) !important;
                    transform: translateZ(0) !important;
                    -webkit-transform: translateZ(0) !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area.chat-input-area.has-quick-replies .chat-input-bar.chat-input-bar > * {
                    position: relative !important;
                    z-index: 1 !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel,
                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel :is(
                    div, span, small, label, input, textarea, button
                ) {
                    color: #000000 !important;
                    -webkit-text-fill-color: #000000 !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel :is(input, textarea)::placeholder {
                    color: #000000 !important;
                    -webkit-text-fill-color: #000000 !important;
                    opacity: 0.45 !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel button.quick-reply-send {
                    color: #ffffff !important;
                    -webkit-text-fill-color: #ffffff !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel button.quick-reply-item > span:first-child {
                    background: #eef9f2 !important;
                    background-image: none !important;
                    border: 0.5px solid #bfe8cf !important;
                    box-shadow: 0 1px 5px rgba(7, 193, 96, 0.10) !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel button.quick-reply-item > span:first-child > i {
                    color: #65c88a !important;
                    -webkit-text-fill-color: #65c88a !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-bar.chat-input-bar {
                    width: 100% !important;
                    display: flex !important;
                    align-items: center !important;
                    justify-content: space-between !important;
                    gap: 4px !important;
                    padding: 6px 8px !important;
                    box-sizing: border-box !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-area,
                #phone-panel-content .phone-screen .wechat-app .chat-input-area *,
                #phone-panel-content .phone-screen .wechat-app .chat-input-area *::before,
                #phone-panel-content .phone-screen .wechat-app .chat-input-area *::after {
                    box-sizing: border-box !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-bar > div {
                    min-width: 0 !important;
                    max-width: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .chat-input-wrapper.chat-input-wrapper {
                    display: block !important;
                    flex: 1 1 0 !important;
                    width: auto !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow: visible !important;
                }

                #phone-panel-content .phone-screen .wechat-app :is(input, textarea).chat-input.chat-input {
                    appearance: none !important;
                    -webkit-appearance: none !important;
                    display: block !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    margin: 0 !important;
                    padding: 8px 10px !important;
                    position: relative !important;
                    transform: translateZ(0) !important;
                    -webkit-transform: translateZ(0) !important;
                    border-radius: 8px !important;
                    box-shadow: none !important;
                    font: inherit !important;
                    line-height: 1.45 !important;
                }

                #phone-panel-content .phone-screen .wechat-app button.input-btn.input-btn {
                    appearance: none !important;
                    -webkit-appearance: none !important;
                    display: inline-flex !important;
                    flex: 0 0 32px !important;
                    align-items: center !important;
                    justify-content: center !important;
                    width: 32px !important;
                    min-width: 32px !important;
                    max-width: 32px !important;
                    height: 32px !important;
                    min-height: 32px !important;
                    max-height: 32px !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: static !important;
                    inset: auto !important;
                    overflow: visible !important;
                    border: 0 !important;
                    border-radius: 0 !important;
                    background: transparent !important;
                    background-image: none !important;
                    box-shadow: none !important;
                    filter: none !important;
                    font: inherit !important;
                    line-height: 1 !important;
                }

                #phone-panel-content .phone-screen .wechat-app button.input-btn.input-btn > svg {
                    display: block !important;
                    flex: 0 0 auto !important;
                    width: 20px !important;
                    min-width: 20px !important;
                    max-width: 20px !important;
                    height: 20px !important;
                    min-height: 20px !important;
                    max-height: 20px !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: static !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow: visible !important;
                    border: 0 !important;
                    border-radius: 0 !important;
                    background: transparent !important;
                    box-shadow: none !important;
                    filter: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app button#quick-reply-btn > svg {
                    width: 22px !important;
                    min-width: 22px !important;
                    max-width: 22px !important;
                    height: 22px !important;
                    min-height: 22px !important;
                    max-height: 22px !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-panel.quick-reply-panel {
                    display: flex !important;
                    flex: 0 0 auto !important;
                    flex-direction: column !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    margin: 0 !important;
                    padding: 6px 10px 7px !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow: visible !important;
                    gap: 9px !important;
                }

                #phone-panel-content .phone-screen .wechat-app :is(.quick-reply-editor-card, .quick-reply-shortcut-card) {
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    margin: 0 !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .quick-reply-shortcut-card.quick-reply-shortcut-card {
                    display: grid !important;
                    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
                    gap: 6px !important;
                }

                #phone-panel-content .phone-screen .wechat-app button.quick-reply-item.quick-reply-item {
                    appearance: none !important;
                    -webkit-appearance: none !important;
                    display: flex !important;
                    flex-direction: column !important;
                    align-items: center !important;
                    justify-content: flex-start !important;
                    width: auto !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    min-height: 0 !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: static !important;
                    inset: auto !important;
                    transform: none !important;
                    border: 0 !important;
                    border-radius: 0 !important;
                    background: transparent !important;
                    background-image: none !important;
                    box-shadow: none !important;
                    filter: none !important;
                    line-height: normal !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-panel.more-panel {
                    display: block !important;
                    flex: 0 0 auto !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: none !important;
                    height: auto !important;
                    max-height: 160px !important;
                    margin: 0 !important;
                    padding: 10px 0 6px !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow-x: hidden !important;
                    overflow-y: auto !important;
                    background: transparent !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-grid.more-grid {
                    display: flex !important;
                    flex-wrap: wrap !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    padding: 0 10px !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-item.more-item {
                    display: flex !important;
                    flex: 0 0 25% !important;
                    flex-direction: column !important;
                    align-items: center !important;
                    width: 25% !important;
                    min-width: 0 !important;
                    max-width: 25% !important;
                    height: auto !important;
                    margin: 0 0 10px !important;
                    padding: 0 !important;
                    position: static !important;
                    transform: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon {
                    display: flex !important;
                    flex: 0 0 36px !important;
                    align-items: center !important;
                    justify-content: center !important;
                    width: 36px !important;
                    min-width: 36px !important;
                    max-width: 36px !important;
                    height: 36px !important;
                    min-height: 36px !important;
                    max-height: 36px !important;
                    margin: 0 0 4px !important;
                    padding: 0 !important;
                    position: relative !important;
                    inset: auto !important;
                    transform: none !important;
                    overflow: hidden !important;
                    background: #eef9f2 !important;
                    background-image: none !important;
                    border: 1px solid #bfe8cf !important;
                    box-shadow: 0 1px 5px rgba(7, 193, 96, 0.10) !important;
                    color: #65c88a !important;
                    -webkit-text-fill-color: #65c88a !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon > i,
                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon > svg {
                    color: #65c88a !important;
                    -webkit-text-fill-color: #65c88a !important;
                    display: block !important;
                    width: 20px !important;
                    max-width: 22px !important;
                    height: 20px !important;
                    max-height: 22px !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: absolute !important;
                    top: 50% !important;
                    left: 50% !important;
                    right: auto !important;
                    bottom: auto !important;
                    transform: translate(-50%, -50%) !important;
                    background: transparent !important;
                    border: 0 !important;
                    box-shadow: none !important;
                    fill: currentColor !important;
                    stroke: currentColor !important;
                    text-shadow: none !important;
                    line-height: 1 !important;
                    text-align: center !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon > svg > path {
                    color: #65c88a !important;
                    fill: #65c88a !important;
                    stroke: #65c88a !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon > i {
                    display: inline-flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    font-size: 14px !important;
                    line-height: 20px !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-icon.more-icon > i::before {
                    display: block !important;
                    width: auto !important;
                    height: auto !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    position: static !important;
                    inset: auto !important;
                    transform: none !important;
                    font-size: inherit !important;
                    line-height: 1 !important;
                    vertical-align: middle !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-item[data-action="redpacket"] .more-icon > svg > circle {
                    color: #eef9f2 !important;
                    fill: #eef9f2 !important;
                    stroke: #eef9f2 !important;
                }

                #phone-panel-content .phone-screen .wechat-app .more-name.more-name {
                    color: #000000 !important;
                    -webkit-text-fill-color: #000000 !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .wechat-image-source-sheet .wechat-image-source-btn,
                #phone-panel-content .phone-screen .wechat-app .wechat-image-source-sheet .wechat-image-source-btn > span,
                #phone-panel-content .phone-screen .wechat-app .wechat-image-source-sheet .wechat-image-source-btn > i,
                #phone-panel-content .phone-screen .wechat-app .wechat-image-source-sheet .wechat-image-source-btn > i::before {
                    color: #65c88a !important;
                    -webkit-text-fill-color: #65c88a !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .contact-action-menu .contact-menu-item[data-action="edit"] {
                    color: #07c160 !important;
                    -webkit-text-fill-color: #07c160 !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .contact-action-menu .contact-menu-item[data-action="delete"] {
                    color: #ff3b30 !important;
                    -webkit-text-fill-color: #ff3b30 !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app .profile-functions .function-icon-wrapper > i,
                #phone-panel-content .phone-screen .wechat-app .profile-functions .function-icon-wrapper > i::before {
                    color: #65c88a !important;
                    -webkit-text-fill-color: #65c88a !important;
                    text-shadow: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app.wechat-chatlist-bg-enabled :is(
                    .wechat-chat-list, .wechat-contacts, .contacts-scrollable,
                    .contacts-functions, .contacts-list, .wechat-profile
                ) {
                    background: transparent !important;
                    background-image: none !important;
                }

                #phone-panel-content .phone-screen .wechat-app.wechat-chatlist-bg-enabled :is(
                    .chat-item, .function-item, .contact-item, .contact-group-item,
                    .contacts-empty-row, .profile-card, .profile-functions, .profile-stats
                ) {
                    background: var(--wechat-glass-bg, rgba(255, 255, 255, 0.24)) !important;
                    box-sizing: border-box !important;
                }
            `;
        }

        const restorePhoneStyleOrder = () => {
            _phoneCssIsolationFrame = null;
            const orderedIds = [
                'st-phone-global-css',
                'wechat-styles',
                'wechat-custom-chat-style',
                'st-phone-global-text-color-override',
                'wechat-text-color-override',
                'st-phone-css-isolation-guard'
            ];
            const ownedStyles = orderedIds
                .map(id => document.getElementById(id))
                .filter(node => node?.parentNode === head);
            const allStyles = Array.from(head.children)
                .filter(node => node.matches('style, link[rel="stylesheet"]'));
            const tail = allStyles.slice(-ownedStyles.length);
            // 已处于目标顺序时不要移动，尤其不要重复摘下含 @font-face 的全局样式。
            if (ownedStyles.every((node, index) => tail[index] === node)) return;
            ownedStyles.forEach(node => head.appendChild(node));
        };

        const scheduleRestore = () => {
            if (_phoneCssIsolationFrame !== null) return;
            _phoneCssIsolationFrame = window.requestAnimationFrame(restorePhoneStyleOrder);
        };

        if (guardStyle.parentNode !== head) head.appendChild(guardStyle);
        restorePhoneStyleOrder();

        if (!_phoneCssIsolationObserver) {
            _phoneCssIsolationObserver = new MutationObserver((mutations) => {
                const ownedStyleIds = new Set([
                    'st-phone-global-css',
                    'wechat-styles',
                    'wechat-custom-chat-style',
                    'st-phone-global-text-color-override',
                    'wechat-text-color-override',
                    'st-phone-css-isolation-guard'
                ]);
                const hasExternalStyleChange = mutations.some((mutation) => {
                    if (mutation.type !== 'childList') return false;
                    const changedStyle = mutation.target instanceof HTMLElement
                        ? mutation.target.closest('style')
                        : mutation.target.parentElement?.closest?.('style');
                    if (changedStyle
                        && !ownedStyleIds.has(changedStyle.id)
                        && changedStyle.getAttribute('data-owner') !== 'yuzuki-phone') {
                        return true;
                    }
                    return [...mutation.addedNodes].some((node) => {
                        if (!(node instanceof HTMLElement)) return false;
                        if (!node.matches('style, link[rel="stylesheet"]')) return false;
                        return !ownedStyleIds.has(node.id) && node.getAttribute('data-owner') !== 'yuzuki-phone';
                    });
                });
                if (hasExternalStyleChange) scheduleRestore();
            });
            _phoneCssIsolationObserver.observe(head, { childList: true, subtree: true });
        }
    }

    // 初始化
    async function init() {
        if (typeof $ === 'undefined') {
            setTimeout(init, 500);
            return;
        }

        if (typeof SillyTavern === 'undefined') {
            setTimeout(init, 500);
            return;
        }

        try {
            
            // 🔥 第零阶段：只加载最核心的 2 个模块
            await loadCoreModules();
            let phonePromptHandler = async () => {};
            let phonePromptRunTail = Promise.resolve();
            const phonePromptRunsByChat = new WeakMap();
            const runPhonePromptHandler = (eventData, source = 'unknown') => {
                const chat = Array.isArray(eventData?.chat) ? eventData.chat : null;
                if (chat && phonePromptRunsByChat.has(chat)) {
                    return phonePromptRunsByChat.get(chat);
                }

                const run = phonePromptRunTail
                    .catch(() => undefined)
                    .then(() => phonePromptHandler(eventData));
                if (chat) {
                    phonePromptRunsByChat.set(chat, run);
                }
                phonePromptRunTail = run.catch((error) => {
                    console.warn(`[手机插件] ${source} 注入队列异常:`, error);
                });
                return run;
            };

            // 🔥 第一阶段：核心数据初始化
            loadData();

            // 🔥 VirtualPhone 全局对象（保留已挂载的方法，避免被覆盖）
            const previousVirtualPhone = (window.VirtualPhone && typeof window.VirtualPhone === 'object')
                ? window.VirtualPhone
                : {};
            window.VirtualPhone = {
                ...previousVirtualPhone,
                storage: storage,
                settings: settings,
                extensionBaseUrl: ST_PHONE_BASE_URL,
                version: ST_PHONE_VERSION,
                honeyAssetRevision: ST_PHONE_HONEY_ASSET_REVISION,
                updateInfo: ST_PHONE_CURRENT_UPDATE,
                apiManager: new ApiManager(storage),
                promptManager: null,
                ttsManager: ttsManager,
                imageGenerationManager: imageGenerationManager,
                imageAPI: createPublicImageAPI(() => window.VirtualPhone?.imageGenerationManager),
                worldbookManager: worldbookManager,
                applyPhoneShellScale: applyPhoneShellScale,
                applyGlobalFontScale: applyGlobalFontScale,
                refreshGlobalFontScale: refreshGlobalFontScale,
                applyGlobalTextColor: applyGlobalTextColor,
                refreshGlobalTextColorStyle: ensureGlobalTextColorOverrideStyle,
                syncFloatingEntry: syncPhoneFloatingEntry,
                refreshMofoInlineMessages: refreshMofoInlineMessages,
                syncMofoBubbleFromLatestMessage: syncMofoBubbleFromLatestMessage,
                home: null,
                wechatApp: null,
                mofoApp: null,
                cachedMofoData: null,
                notify: showUnifiedPhoneNotification,
                checkCalendarScheduleReminders: checkCalendarScheduleReminders,
                checkWalletCreditRepayments: checkWalletCreditRepayments,
                playWechatMessageSound: playWechatMessageSound,
                markWechatOnlineToOfflineTransferPending: markWechatOnlineToOfflineTransferPending,
                showCurrentUpdateInfo: async () => showPhoneUpdateModal('local', await fetchLocalUpdateNotes(ST_PHONE_VERSION), {
                    primaryText: '知道了'
                }),
                triggerWechatIncomingCall: triggerWechatIncomingCall,
                resetWechatOnlineProactiveSessionTimer: (reason = 'manual') => resetWechatOnlineProactiveSessionTimer(reason),
                loadTimeManager: loadTimeManager,
                loadPromptManager: loadPromptManager,
                _parseMusicCard: parseMusicCard,
                _scheduleAutoWeiboIfDue: scheduleAutoWeiboIfDue,
                _suppressAutoWeiboTrigger: suppressAutoWeiboTrigger,
                _scheduleAutoCalendarIfNeeded: scheduleAutoCalendarIfNeeded,
                triggerWechatOnlineProactive: (options = {}) => triggerWechatOnlineProactive(options),
                _autoWeiboQueue: [],
                _autoWeiboQueuedKeys: new Set(),
                _autoWeiboRunningKeys: new Set(),
                _autoWeiboQueueGeneration: 0,
                _autoWeiboWorkerRunning: false,
                _autoWeiboPending: false,
                _autoWeiboSuppressUntil: 0,
                _autoWeiboProbeCount: 0,
                _autoDiaryQueuedKeys: new Set(),
                _autoDiaryRunningKeys: new Set(),
                _autoDiaryGeneration: 0,
                _autoDiaryProbeCount: 0,
                _autoCalendarGeneration: 0,
                _autoCalendarRunning: false,
                _autoCalendarQueued: false,
                _autoCalendarProbeCount: 0,
                _storyImageAutoRunning: false
            };

            window.dispatchEvent(new CustomEvent('yuzuki-phone:image-api-ready', { detail: { version: 1 } }));

            try {
                registerPaymentMessageFormatter();
            } catch (paymentFormatterError) {
                console.warn('⚠️ [线上支付] 正文边界标记初始化失败:', paymentFormatterError);
            }

            try {
                await getOrCreateMofoData();
                if (registerMofoMessageFormatter()) {
                    setTimeout(refreshMofoInlineMessages, 0);
                }
            } catch (mofoFormatterError) {
                console.warn('⚠️ [魔坊] 正文渲染器初始化失败:', mofoFormatterError);
            }

            window.VirtualPhone.offlineWechat = createHosting({
                context: getContext, storage, active: isWechatOnlineOnlyModeEnabled,
                phone: () => window.VirtualPhone,
                busy: () => isPhoneApiBusy() || isTavernPrimaryGenerationBusy(),
                prepare: async () => {
                    await Promise.all([loadPromptManager(), loadTimeManager()]);
                    return ensureWechatAppForBackground();
                }
            });
            window.VirtualPhone.offlineWechat.start();
            window.addEventListener('phone:storyImageSettingsChanged', (event) => {
                if (event?.detail?.settings?.autoEnabled === false) {
                    storyImageAutoScheduler?.reset?.('auto-disabled');
                }
            });
            window.addEventListener('phone:floatingEntrySettingsChanged', hidePhoneTags);
            if (!window.__stPhoneWalletRepaymentTimeBound) {
                window.__stPhoneWalletRepaymentTimeBound = true;
                window.addEventListener('phone:timeUpdated', () => {
                    Promise.resolve().then(() => {
                        const latestTime = window.VirtualPhone?.timeManager?.getCurrentStoryTime?.();
                        return checkWalletCreditRepayments(latestTime);
                    }).catch(error => {
                        console.warn('[Wechat][Wallet] 时间更新后的自动还款检测失败:', error);
                    });
                });
            }

            // 🔥 关键修复：启动时就预热 TimeManager / PromptManager，
            // 避免“未切会话、未打开手机面板”时线下注入因懒加载对象仍为 null 而失效。
            try {
                await Promise.all([
                    loadTimeManager(),
                    loadPromptManager()
                ]);
                checkCalendarScheduleReminders(window.VirtualPhone?.timeManager?.getCurrentStoryTime?.());
            } catch (bootstrapManagerErr) {
                console.warn('⚠️ [手机插件] 预热管理器失败，后续将按需重试:', bootstrapManagerErr);
            }

            // 🔥 第二阶段：轮询等待酒馆加载界面消失后再注入 DOM，解决 WebKit 渲染残留 Bug
            async function injectWhenReady() {
                const stLoader = document.getElementById('loader') || document.getElementById('loading_screen');
                // 如果加载遮罩还在显示中，延迟 500ms 继续检查
                if (stLoader && window.getComputedStyle(stLoader).display !== 'none') {
                    setTimeout(injectWhenReady, 500);
                } else {
                    // 加载界面完全消失后，再安全地执行 DOM 注入
                    await ensureGlobalPhoneCSS();
                    initColors();
                    bindPhonePanelViewportGuards();
                    bindNewChatPhoneDataMigration();
                    createTopPanel();
                    syncPhoneFloatingEntry();
                    createInlineReplyButton();
                    schedulePhoneUpdateNotices();
                    startWechatOnlineProactiveScheduler();
                    scheduleHoneyAppPreload();
                    scheduleGamesAppPreload();

                    // 🎵 悬浮窗初始化：若开启了全局悬浮窗，懒加载音乐模块并创建
                    try {
                        const showFloating = storage?.get('music_show_floating', false);
                        if (showFloating) {
                            import(`./apps/music/music-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`).then(module => {
                                // 即使 phoneShell 为 null，也创建 musicApp 实例来管理悬浮窗
                                if (!window.VirtualPhone.musicApp) {
                                    window.VirtualPhone.musicApp = new module.MusicApp(null, storage);
                                }
                                window.VirtualPhone.musicApp.initFloatingWidget();
                            }).catch(e => console.warn('🎵 悬浮窗模块加载失败:', e));
                        }
                    } catch (e) {
                        console.warn('🎵 悬浮窗初始化失败:', e);
                    }
                }
            }
            injectWhenReady();

            // 🔥 wechat 标签隐藏已移至酒馆正则设置
            // 请在酒馆设置中添加正则：((?:<wechat>|^)[\s\S]*?<\/wechat>)

            // 文本拖选可能从手机内开始、在手机外释放。记录按下起点，避免尾随 click 误关手机。
            document.addEventListener('pointerdown', (e) => {
                const path = e.composedPath?.() || [];
                phonePointerSequenceStartedInside = path.some(el => {
                    if (!el) return false;
                    if (el.id === 'phoneDrawerIcon' || el.id === 'phoneDrawerToolEntry' || el.id === 'phoneDrawerToolRow') return true;
                    return !!(el.classList && el.classList.contains('phone-in-panel'));
                });
            }, true);

            // 🔥 全局极轻量级监听：三击空白处呼出/隐藏手机
            document.body.addEventListener('click', (e) => {
                const pointerSequenceStartedInside = phonePointerSequenceStartedInside;
                phonePointerSequenceStartedInside = false;

                // 如果功能被禁用，直接退出
                if (!isPhoneFeatureEnabled()) return;

                const target = e.target;

                // 【核心防误触】使用 composedPath 防止 DOM 刷新导致的误判
                const path = e.composedPath();
                const isInsidePhone = path.some(el => {
                    if (!el) return false;
                    if (el.id === 'phoneDrawerIcon' || el.id === 'phoneDrawerToolEntry' || el.id === 'phoneDrawerToolRow') return true;
                    return !!(el.classList && el.classList.contains('phone-in-panel'));
                });
                const drawerIcon = document.getElementById('phoneDrawerIcon');
                const drawerPanel = document.getElementById('phone-panel');
                const isSwipeTrailingClick = Date.now() < Number(phoneShell?._swipeClickGuardUntil || 0);

                // 桌面端手机是悬浮面板，打开后单击机身外部即可关闭；关闭状态仍保留三击唤醒。
                if (
                    drawerIcon
                    && drawerPanel?.classList.contains('phone-panel-open')
                    && isDesktopPhonePanelDragEnabled()
                    && !isInsidePhone
                    && !pointerSequenceStartedInside
                ) {
                    phoneTapCount = 0;
                    phoneLastTapTime = 0;
                    if (isSwipeTrailingClick) return;
                    toggleDrawer(drawerIcon, drawerPanel);
                    return;
                }

                // 用户可在设置中全局关闭三击唤醒，关闭后仅保留魔法棒入口
                if (!isPhoneTripleTapEnabled()) {
                    phoneTapCount = 0;
                    phoneLastTapTime = 0;
                    return;
                }

                // 【核心防误触】如果在酒馆加载界面，直接屏蔽手势
                const stLoader = document.getElementById('loader') || document.getElementById('loading_screen');
                if (stLoader && window.getComputedStyle(stLoader).display !== 'none') {
                    phoneTapCount = 0;
                    return;
                }

                // 如果点击的是特定元素或手机内部区域，则直接忽略
                if (
                    target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.closest('button') ||
                    target.closest('.mes_text') ||
                    isInsidePhone
                ) {
                    phoneTapCount = 0; // 打断连击
                    return;
                }

                const currentTime = new Date().getTime();
                const tapLength = currentTime - phoneLastTapTime;

                // 判断两次点击间隔是否小于 400 毫秒
                if (tapLength < 400 && tapLength > 0) {
                    phoneTapCount++;
                } else {
                    phoneTapCount = 1;
                }
                phoneLastTapTime = currentTime;

                // 触发三击
                if (phoneTapCount === 3) {
                    phoneTapCount = 0; // 重置连击

                    // 🔥 核心修复：直接调用 toggleDrawer 函数，不再使用无效的 .click() 模拟
                    if (drawerIcon && drawerPanel) {
                        if (!drawerPanel.classList.contains('phone-panel-open') && !checkBetaLock()) return;
                        try {
                            window.getSelection?.()?.removeAllRanges?.();
                        } catch (selectionError) {
                            console.warn('[VirtualPhone] 清理三击唤醒选区失败:', selectionError);
                        }
                        blurExternalEditableBeforePhoneOpen(drawerPanel);
                        toggleDrawer(drawerIcon, drawerPanel);
                    }
                }
            });

            function releasePhoneInactiveResources(activeAppId = null) {
                try {
                    const phone = window.VirtualPhone || {};
                    const appEntries = [
                        ['wechat', phone.wechatApp],
                        ['phone', phone.phoneApp],
                        ['honey', phone.honeyApp],
                        ['games', phone.gamesApp],
                        ['music', phone.musicApp],
                        ['weibo', phone.weiboApp],
                        ['x', phone.xApp],
                        ['diary', phone.diaryApp],
                        ['calendar', phone.calendarApp],
                        ['album', phone.albumApp],
                        ['mofo', phone.mofoApp],
                        ['settings', phone.settingsApp]
                    ];
                    appEntries.forEach(([appId, appInstance]) => {
                        if (appId === activeAppId) return;
                        appInstance?.deactivate?.();
                    });
                    if (activeAppId !== 'wechat') {
                        if (!phone.wechatApp?.deactivate) phone.wechatApp?.chatView?.releaseInactiveResources?.();
                    }
                    if (activeAppId !== 'phone') {
                        if (!phone.phoneApp?.deactivate && phone.phoneApp?.phoneCallView?.currentView !== 'active' && phone.phoneApp?.phoneCallView?.currentView !== 'incoming') {
                            phone.phoneApp?.phoneCallView?.releaseInactiveResources?.();
                        }
                    }
                    if (activeAppId !== 'honey') {
                        if (!phone.honeyApp?.deactivate) {
                            phone.honeyApp?.honeyView?.releaseInactiveResources?.();
                            phone.honeyApp?.honeyView?.removePhoneChromeTheme?.();
                        }
                    }
                    if (activeAppId !== 'games') {
                        if (!phone.gamesApp?.deactivate) {
                            phone.gamesApp?.clearPokerSession?.();
                            phone.gamesApp?.removePhoneChromeTheme?.();
                        }
                    }
                    if (activeAppId !== 'music') {
                        if (!phone.musicApp?.deactivate) phone.musicApp?.view?._stopProgressTimer?.();
                    }
                } catch (error) {
                    console.warn('[VirtualPhone] 低内存资源回收失败:', error);
                }
            }

            window.addEventListener('phone:callViewChanged', ({ detail }) => {
                currentApp = detail.appId;
                if (!currentApp) window.currentWechatApp = null;
            });

            // 监听返回主页
            window.addEventListener('phone:goHome', () => {
                phoneShell?.prepareHomeReturn?.();
                releasePhoneInactiveResources(null);
                currentApp = null;
                window.currentWechatApp = null;
                if (homeScreen) homeScreen.restore();
            });

            // 🔥 监听全局红点更新事件
            window.addEventListener('phone:updateGlobalBadge', () => {
                if (currentApps) {
                    totalNotifications = currentApps.reduce((sum, app) => sum + (app.badge || 0), 0);
                    updateNotificationBadge(totalNotifications);
                }
            });

            window.addEventListener('phone:wechatUnreadChanged', (event) => {
                syncWechatHomeBadge(event?.detail?.count);
            });

            // 监听打开APP
            window.addEventListener('phone:openApp', (e) => {
                const { appId, view, wechatChatId } = e.detail || {};
                const homeGuardUntil = Number.parseInt(String(window.VirtualPhone?._homeReturnGuardUntil || '0'), 10) || 0;
                if (Date.now() < homeGuardUntil) {
                    return;
                }
                releasePhoneInactiveResources(appId);
                currentApp = appId;

                const app = currentApps.find(a => a.id === appId);
                if (app) {
                    const prevBadge = app.badge || 0;
                    if (appId !== 'wechat') {
                        app.badge = 0;
                    }
                    totalNotifications = currentApps.reduce((sum, a) => sum + (a.badge || 0), 0);
                    updateNotificationBadge(totalNotifications);
                    if (prevBadge !== (app.badge || 0)) {
                        saveData();
                    }
                }

                // 打开对应的APP
                if (appId === 'settings') {
                    // 🔥 按需加载设置模块
                    loadSettingsModule().then(SettingsAppClass => {
                        // 🔥 单例模式：只在第一次打开时创建实例
                        if (!window.VirtualPhone.settingsApp) {
                            window.VirtualPhone.settingsApp = new SettingsAppClass(phoneShell, storage, settings);
                        }
                        window.VirtualPhone.settingsApp.render();
                    });
                } else if (appId === 'wechat') {
                    import(`./apps/wechat/wechat-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WECHAT_MODULE_REVISION}`)
                        .then(module => {
                            try {
                                // 🔥 单例模式：只在第一次打开时创建微信实例，拒绝重复绑定事件
                                if (!window.VirtualPhone.wechatApp) {
                                    window.VirtualPhone.wechatApp = new module.WechatApp(phoneShell, storage);
                                }
                                // 🔥🔥🔥 核心修复：每次打开微信都要同步最新的数据实例，防止后台写入的消息丢失！🔥🔥🔥
                                // 不管 wechatApp 是否已存在，只要 cachedWechatData 存在，就必须同步过去
                                if (window.VirtualPhone.cachedWechatData) {
                                    window.VirtualPhone.wechatApp.wechatData = window.VirtualPhone.cachedWechatData;
                                }

                                const wechatApp = window.VirtualPhone.wechatApp;
                                wechatApp.phoneShell = phoneShell;
                                window.currentWechatApp = wechatApp;

                                // 🔥 新增：加载待处理的联系人
                                const pendingContacts = storage.get('pending-contacts') || [];
                                if (pendingContacts.length > 0 && wechatApp.addContacts) {
                                    wechatApp.addContacts(pendingContacts);
                                    storage.set('pending-contacts', []); // 清空
                                }

                                const isCallOverlayVisible = !!document.querySelector('#phone-panel .phone-view-current .call-fullscreen');
                                if (isCallOverlayVisible) {
                                    return;
                                }

                                const renderWechatApp = (retry = false) => {
                                    try {
                                        if (wechatChatId) {
                                            wechatApp.openChat(wechatChatId);
                                        } else {
                                            wechatApp.render();
                                        }
                                    } catch (renderError) {
                                        if (!retry && /Cannot read properties of null|Cannot read property/i.test(String(renderError?.message || renderError))) {
                                            console.warn('⚠️ [微信] 首次渲染遇到移动端 DOM 时序问题，下一帧重试:', renderError);
                                            requestAnimationFrame(() => renderWechatApp(true));
                                            return;
                                        }
                                        throw renderError;
                                    }
                                };
                                renderWechatApp();

                            } catch (initError) {
                                console.error('❌ [调试] 创建/调用 WechatApp 失败:', initError);
                                phoneShell?.showNotification('错误', '微信初始化失败: ' + initError.message, '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ [调试] 导入 wechat-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '微信模块加载失败', '❌');
                        });
                } else if (appId === 'diary') {
                    import(`./apps/diary/diary-app.js?v=${ST_PHONE_VERSION}&r=20261129-worldbook-settings`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.diaryApp) {
                                    window.VirtualPhone.diaryApp = new module.DiaryApp(phoneShell, storage);
                                }
                                window.VirtualPhone.diaryApp.render();
                            } catch (initError) {
                                console.error('❌ [调试] 创建/调用 DiaryApp 失败:', initError);
                                phoneShell?.showNotification('错误', '日记初始化失败: ' + initError.message, '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ [调试] 导入 diary-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '日记模块加载失败', '❌');
                        });
                } else if (appId === 'phone') {
                    import(`./apps/phone/phone-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_CALL_MODULE_REVISION}`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.phoneApp) {
                                    window.VirtualPhone.phoneApp = new module.PhoneApp(phoneShell, storage);
                                }
                                window.VirtualPhone.phoneApp.attachEnvironment?.(phoneShell, storage);
                                window.VirtualPhone.phoneApp.render();
                            } catch (initError) {
                                console.error('❌ [调试] 创建/调用 PhoneApp 失败:', initError);
                                phoneShell?.showNotification('错误', '通话初始化失败: ' + initError.message, '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ [调试] 导入 phone-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '通话模块加载失败', '❌');
                        });
                } else if (appId === 'music') {
                    import(`./apps/music/music-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`)
                        .then(module => {
                            try {
                                // 检查是否已存在为悬浮窗创建的实例
                                if (window.VirtualPhone.musicApp) {
                                    // 把真实的 phoneShell 关联上
                                    window.VirtualPhone.musicApp.phoneShell = phoneShell;
                                } else {
                                    // 创建新实例
                                    window.VirtualPhone.musicApp = new module.MusicApp(phoneShell, storage);
                                }
                                window.VirtualPhone.musicApp.render();
                            } catch (initError) {
                                console.error('❌ [调试] 创建/调用 MusicApp 失败:', initError);
                                phoneShell?.showNotification('错误', '音乐初始化失败: ' + initError.message, '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ [调试] 导入 music-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '音乐模块加载失败', '❌');
                        });
                } else if (appId === 'weibo') {
                    import(`./apps/weibo/weibo-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WEIBO_MODULE_REVISION}`)
                        .then(module => {
                            if (currentApp !== 'weibo') return;
                            try {
                                if (!window.VirtualPhone.weiboApp) {
                                    window.VirtualPhone.weiboApp = new module.WeiboApp(phoneShell, storage);
                                }
                                window.VirtualPhone.weiboApp.render();
                            } catch (initError) {
                                console.error('❌ 微博APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '微博加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            if (currentApp !== 'weibo') return;
                            console.error('❌ 导入 weibo-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '微博模块加载失败', '❌');
                        });
                } else if (appId === 'x') {
                    import(`./apps/x/x-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_X_MODULE_REVISION}`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.xApp) {
                                    window.VirtualPhone.xApp = new module.XApp(phoneShell, storage);
                                }
                                window.VirtualPhone.xApp.attachRuntime?.(phoneShell, storage);
                                window.VirtualPhone.xApp.render();
                            } catch (initError) {
                                console.error('❌ X APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', 'X 加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 x-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', 'X 模块加载失败', '❌');
                        });
                } else if (appId === 'honey') {
                    const honeyCssReady = ensureHoneyCSSPreloaded();
                    const honeyThemeReady = ensureHoneyThemePreloaded();
                    const isHoneyStillActive = () => currentApp === 'honey';
                    if (!window.VirtualPhone.honeyApp) {
                        showHoneyLoadingView();
                    }
                    Promise.all([honeyCssReady, honeyThemeReady, loadHoneyModule()])
                        .then(([, , module]) => {
                            if (!isHoneyStillActive()) return;
                            try {
                                if (!window.VirtualPhone.honeyApp) {
                                    window.VirtualPhone.honeyApp = new module.HoneyApp(phoneShell, storage);
                                }
                                window.VirtualPhone.honeyApp.attachRuntime?.(phoneShell, storage);
                                window.VirtualPhone.honeyApp.render();
                            } catch (initError) {
                                console.error('❌ 蜜语APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '蜜语加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            if (!isHoneyStillActive()) return;
                            console.error('❌ 导入 honey-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '蜜语模块加载失败', '❌');
                        });
                } else if (appId === 'mofo') {
                    import(`./apps/mofo/mofo-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.mofoApp) {
                                    window.VirtualPhone.mofoApp = new module.MofoApp(phoneShell, storage);
                                }
                                if (window.VirtualPhone.cachedMofoData) {
                                    window.VirtualPhone.mofoApp.mofoData = window.VirtualPhone.cachedMofoData;
                                } else if (window.VirtualPhone.mofoApp?.mofoData) {
                                    window.VirtualPhone.cachedMofoData = window.VirtualPhone.mofoApp.mofoData;
                                }
                                window.VirtualPhone.mofoApp.render();
                            } catch (initError) {
                                console.error('❌ 魔坊APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '魔坊加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 mofo-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '魔坊模块加载失败', '❌');
                        });
                } else if (appId === 'wangxiang') {
                    import(`./apps/wangxiang/wangxiang-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WANGXIANG_MODULE_REVISION}`)
                        .then(async module => {
                            try {
                                if (!window.VirtualPhone.wangxiangApp) {
                                    window.VirtualPhone.wangxiangApp = new module.WangxiangApp(phoneShell, storage);
                                }
                                const app = window.VirtualPhone.wangxiangApp.attachRuntime?.(phoneShell, storage)
                                    || window.VirtualPhone.wangxiangApp;
                                await app.render();
                            } catch (initError) {
                                console.error('❌ 万象APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '万象加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 wangxiang-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '万象模块加载失败', '❌');
                        });
                } else if (appId === 'games') {
                    const gamesCssReady = ensureGamesCSSPreloaded();
                    if (!window.VirtualPhone.gamesApp) {
                        phoneShell?.setContent?.(`
                            <div class="games-app games-loading" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:radial-gradient(circle at 50% 34%, #286b5a 0%, #123f39 52%, #081f25 100%);color:#f7f3e8;font-size:13px;">
                                <i class="fa-solid fa-spinner fa-spin" style="font-size:22px;"></i>
                                <div>游戏加载中...</div>
                            </div>
                        `, 'games-loading');
                    }
                    Promise.all([gamesCssReady, loadGamesModule()])
                        .then(([, module]) => {
                            try {
                                if (!window.VirtualPhone.gamesApp) {
                                    window.VirtualPhone.gamesApp = new module.GamesApp(phoneShell, storage);
                                }
                                window.VirtualPhone.gamesApp.render();
                            } catch (initError) {
                                console.error('❌ 游戏APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '游戏加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 games-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '游戏模块加载失败', '❌');
                        });
                } else if (appId === 'album') {
                    import(`./apps/album/album-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_ALBUM_MODULE_REVISION}`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.albumApp) {
                                    window.VirtualPhone.albumApp = new module.AlbumApp(phoneShell, storage);
                                }
                                window.VirtualPhone.albumApp.attachRuntime?.(phoneShell, storage);
                                if (view === 'story-images') {
                                    window.VirtualPhone.albumApp.openStoryImageBrowser();
                                } else if (view === 'story-image-settings') {
                                    window.VirtualPhone.albumApp.openStoryImageSettings();
                                } else {
                                    window.VirtualPhone.albumApp.render();
                                }
                            } catch (initError) {
                                console.error('❌ 相册APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '相册加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 album-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '相册模块加载失败', '❌');
                        });
                } else if (appId === 'calendar') {
                    import(`./apps/calendar/calendar-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_APP_SWIPE_REVISION}`)
                        .then(module => {
                            try {
                                if (!window.VirtualPhone.calendarApp || !window.VirtualPhone.calendarApp.phoneShell?.setContent) {
                                    window.VirtualPhone.calendarApp = new module.CalendarApp(phoneShell, storage);
                                } else {
                                    window.VirtualPhone.calendarApp.attachPhoneShell?.(phoneShell);
                                }
                                window.VirtualPhone.calendarApp.render();
                            } catch (initError) {
                                console.error('❌ 日历APP初始化失败:', initError);
                                phoneShell?.showNotification('错误', '日历加载失败', '❌');
                            }
                        })
                        .catch(importError => {
                            console.error('❌ 导入 calendar-app.js 失败:', importError);
                            phoneShell?.showNotification('错误', '日历模块加载失败', '❌');
                        });
                } else {
                    phoneShell?.showNotification('APP', `${appId} 功能开发中...`, '🚧');
                }
            });

            // 监听从微信发送到聊天的消息
            window.addEventListener('phone:sendToChat', (e) => {
                const { message, chatId, chatName } = e.detail;

                const textarea = document.querySelector('#send_textarea');
                if (textarea) {
                    textarea.value = message;
                    textarea.dispatchEvent(new Event('input', { bubbles: true }));

                    const sendButton = document.querySelector('#send_but');
                    if (sendButton && settings.autoSend) {
                        setTimeout(() => sendButton.click(), 100);
                    }
                } else {
                    console.warn('找不到聊天输入框');
                }
            });

            // 🔥 辅助函数：全局擦除聊天文件里的标签
            async function scrubTagsFromChatHistory(tagRegexList) {
                const context = getContext();
                if (!context || !context.chat) return;

                let modified = false;
                context.chat.forEach(msg => {
                    if (msg.is_user) return;
                    tagRegexList.forEach(regex => {
                        regex.lastIndex = 0;
                        if (msg.mes && regex.test(msg.mes)) {
                            regex.lastIndex = 0;
                            msg.mes = msg.mes.replace(regex, '').trim();
                            modified = true;
                        }
                        if (msg.swipes) {
                            msg.swipes.forEach((swipe, idx) => {
                                regex.lastIndex = 0;
                                if (swipe && regex.test(swipe)) {
                                    regex.lastIndex = 0;
                                    msg.swipes[idx] = swipe.replace(regex, '').trim();
                                    modified = true;
                                }
                            });
                        }
                    });
                });

                if (modified && typeof context.saveChat === 'function') {
                    await context.saveChat();
                    console.log('[ST-Phone] 全局清理：已成功从源文件中擦除冗余标签');
                }
            }

            const clearGlobalCustomCssSettings = async () => {
                try {
                    await Promise.all([
                        storage.remove('phone_global_chat_css'),
                        storage.remove('phone_chat_css_profiles'),
                        storage.remove('phone_chat_css_active_profile'),
                        storage.remove('global_weibo_beautify')
                    ]);
                } catch (e) {
                    console.warn('[ST-Phone] 清理全局自定义 CSS 配置失败:', e);
                }

                document.getElementById('wechat-custom-chat-style')?.remove();
                document.getElementById('weibo-custom-avatar-frame-style')?.remove();
            };

            const cleanupWechatManagedMessageImagesBeforeStorageClear = async () => {
                try {
                    await loadUIModules();
                    if (!window.VirtualPhone) window.VirtualPhone = {};
                    if (!window.VirtualPhone.imageManager && ImageUploadManager) {
                        window.VirtualPhone.imageManager = new ImageUploadManager(storage);
                    }

                    let wechatData = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
                    if (!wechatData) {
                        const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
                        wechatData = new module.WechatData(storage);
                    }

                    if (!wechatData?.data?.chats || !wechatData?._cleanupManagedImagesForDeletedMessages) return;
                    const chatIds = Array.isArray(wechatData.data.chats) ? wechatData.data.chats.map(c => c?.id).filter(Boolean) : [];
                    chatIds.forEach(chatId => wechatData.getMessages?.(chatId));
                    const deletedMessages = Object.values(wechatData.data.messages || {})
                        .flatMap(messages => Array.isArray(messages) ? messages : []);
                    wechatData.data.messages = {};
                    wechatData._cleanupManagedImagesForDeletedMessages(deletedMessages);
                } catch (e) {
                    console.warn('[ST-Phone] 清理微信消息图片失败:', e);
                }
            };

            // 监听清空数据
            window.addEventListener('phone:clearCurrentData', async () => { // 🔥 加上 async
                await cleanupWechatManagedMessageImagesBeforeStorageClear();
                if (window.VirtualPhone?.honeyApp) {
                    try {
                        await window.VirtualPhone.honeyApp.honeyData?.cleanupGeneratedImageFiles?.([
                            window.VirtualPhone.honeyApp.currentSceneData,
                            window.VirtualPhone.honeyApp.selectedTopic,
                            window.VirtualPhone.honeyApp.recommendTopics
                        ]);
                    } catch (e) {
                        console.warn('[ST-Phone] 清理 Honey 生成图片失败:', e);
                    }
                }
                storage.clearCurrentData();
                currentApps = JSON.parse(JSON.stringify(APPS));
                totalNotifications = 0;
                updateNotificationBadge(0);
                // 清空内存缓存
                if (window.VirtualPhone) {
                    window.VirtualPhone.wechatApp = null;
                    window.VirtualPhone.cachedWechatData = null;
                    window.VirtualPhone.cachedMofoData = null;
                    if (window.VirtualPhone.diaryApp) window.VirtualPhone.diaryApp.clearCache();
                    if (window.VirtualPhone.calendarApp) window.VirtualPhone.calendarApp.clearCache();
                    if (window.VirtualPhone.phoneApp) window.VirtualPhone.phoneApp.clearCache();
                    window.VirtualPhone.cachedPhoneCallData?.clearCache?.();
                    if (window.VirtualPhone.weiboApp) window.VirtualPhone.weiboApp.clearCache();
                    if (window.VirtualPhone.xApp) window.VirtualPhone.xApp.clearCache();
                    if (window.VirtualPhone.mofoApp) {
                        window.VirtualPhone.mofoApp.clearCache();
                        window.VirtualPhone.mofoApp = null;
                    }
                    window.VirtualPhone.albumApp = null;
                    window.VirtualPhone.calendarApp = null;
                    if (window.VirtualPhone.musicApp) {
                        window.VirtualPhone.musicApp.clearCache();
                        window.VirtualPhone.musicApp.view.destroyFloatingWidget();
                    }
                    if (window.VirtualPhone.honeyApp) {
                        try {
                            window.VirtualPhone.honeyApp.honeyData?.clearGeneratedSessionData?.();
                            window.VirtualPhone.honeyApp.honeyData?.saveRecommendTopics?.([]);
                            window.VirtualPhone.honeyApp.honeyData?.clearCache?.();
                        } catch (e) {
                            console.warn('[ST-Phone] 清理 Honey 缓存失败:', e);
                        }
                        window.VirtualPhone.honeyApp = null;
                    }
                }
                window.currentWechatApp = null;
                window.ggp_currentWechatApp = null;
                if (homeScreen) {
                    homeScreen.apps = currentApps;
                    homeScreen.render();
                }

                // 🔥 联动擦除聊天记录源文件中的标签
                await scrubTagsFromChatHistory([
                    /<Weibo>[\s\S]*?<\/Weibo>/gi,
                    /<Honey>[\s\S]*?<\/Honey>/gi,
                    /<\s*短信\s*>[\s\S]*?<\s*\/\s*短信\s*>/gi
                ]);
                refreshMofoInlineMessages();
            });

            window.addEventListener('phone:clearAllData', async () => { // 🔥 加上 async
                await cleanupWechatManagedMessageImagesBeforeStorageClear();
                if (window.VirtualPhone?.honeyApp) {
                    try {
                        await window.VirtualPhone.honeyApp.honeyData?.cleanupGeneratedImageFiles?.([
                            window.VirtualPhone.honeyApp.currentSceneData,
                            window.VirtualPhone.honeyApp.selectedTopic,
                            window.VirtualPhone.honeyApp.recommendTopics
                        ]);
                    } catch (e) {
                        console.warn('[ST-Phone] 清理 Honey 生成图片失败:', e);
                    }
                }
                storage.clearAllData();
                await clearGlobalCustomCssSettings();
                currentApps = JSON.parse(JSON.stringify(APPS));
                totalNotifications = 0;
                updateNotificationBadge(0);
                // 清空所有内存缓存
                if (window.VirtualPhone) {
                    window.VirtualPhone.wechatApp = null;
                    window.VirtualPhone.cachedWechatData = null;
                    window.VirtualPhone.cachedMofoData = null;
                    window.VirtualPhone.imageManager = null;
                    if (window.VirtualPhone.diaryApp) window.VirtualPhone.diaryApp.clearCache();
                    if (window.VirtualPhone.calendarApp) {
                        window.VirtualPhone.calendarApp.clearCache();
                        window.VirtualPhone.calendarApp = null;
                    }
                    if (window.VirtualPhone.phoneApp) window.VirtualPhone.phoneApp.clearCache();
                    window.VirtualPhone.cachedPhoneCallData?.clearCache?.();
                    if (window.VirtualPhone.weiboApp) {
                        window.VirtualPhone.weiboApp.clearCache();
                        window.VirtualPhone.weiboApp = null;
                    }
                    if (window.VirtualPhone.xApp) {
                        window.VirtualPhone.xApp.clearCache();
                        window.VirtualPhone.xApp = null;
                    }
                    if (window.VirtualPhone.mofoApp) {
                        window.VirtualPhone.mofoApp.clearCache();
                        window.VirtualPhone.mofoApp = null;
                    }
                    if (window.VirtualPhone.musicApp) {
                        window.VirtualPhone.musicApp.clearCache();
                        window.VirtualPhone.musicApp.view.destroyFloatingWidget();
                        window.VirtualPhone.musicApp = null;
                    }
                    if (window.VirtualPhone.honeyApp) {
                        try {
                            window.VirtualPhone.honeyApp.honeyData?.clearGeneratedSessionData?.();
                            window.VirtualPhone.honeyApp.honeyData?.saveRecommendTopics?.([]);
                            window.VirtualPhone.honeyApp.honeyData?.clearCache?.();
                        } catch (e) {
                            console.warn('[ST-Phone] 清理 Honey 缓存失败:', e);
                        }
                        window.VirtualPhone.honeyApp = null;
                    }
                }
                window.currentWechatApp = null;
                window.ggp_currentWechatApp = null;
                if (homeScreen) {
                    homeScreen.apps = currentApps;
                    homeScreen.render();
                }

                // 🔥 联动擦除聊天记录源文件中的标签
                await scrubTagsFromChatHistory([
                    /<Weibo>[\s\S]*?<\/Weibo>/gi,
                    /<Honey>[\s\S]*?<\/Honey>/gi,
                    /<\s*短信\s*>[\s\S]*?<\s*\/\s*短信\s*>/gi
                ]);
                refreshMofoInlineMessages();
            });

            // 连接到酒馆
            const context = getContext();
            if (context && context.eventSource) {
                const registerPhonePromptMacros = () => {
                    if (window._stPhonePromptMacrosRegistered) return true;
                    let registered = 0;
                    PHONE_PROMPT_MACRO_NAMES.forEach((name) => {
                        try {
                            const marker = getPhonePromptMarker(name);
                            if (context.macros?.registry?.hasMacro?.(name)) {
                                registered += 1;
                                return;
                            }
                            if (typeof context.macros?.register === 'function') {
                                context.macros.register(name, {
                                    category: 'extension',
                                    description: `Yuzuki Phone placeholder for ${name}`,
                                    handler: () => marker
                                });
                                registered += 1;
                            } else if (typeof context.registerMacro === 'function') {
                                context.registerMacro(name, () => marker, `Yuzuki Phone placeholder for ${name}`);
                                registered += 1;
                            }
                        } catch (error) {
                            console.warn(`[手机插件] 注册 ${name} 宏失败:`, error);
                        }
                    });
                    window._stPhonePromptMacrosRegistered = registered === PHONE_PROMPT_MACRO_NAMES.length;
                    return window._stPhonePromptMacrosRegistered;
                };
                registerPhonePromptMacros();

                context.eventSource.on(
                    context.event_types.CHARACTER_MESSAGE_RENDERED,
                    onMessageReceived
                );

                if (context.event_types.USER_MESSAGE_RENDERED) {
                    context.eventSource.on(
                        context.event_types.USER_MESSAGE_RENDERED,
                        onMessageReceived
                    );
                }

                if (context.event_types.MESSAGE_DELETED) {
                    context.eventSource.on(context.event_types.MESSAGE_DELETED, async (eventData) => {
                        const deletedFloor = Number(eventData?.messageId ?? eventData?.id ?? eventData);
                        if (Number.isFinite(deletedFloor)) {
                            invalidateStoryImageAutoFromFloor(deletedFloor, 'message-deleted');
                            rollbackPhoneSmsToFloor(deletedFloor, false);
                            invalidateMofoBubbleSync();
                            setTimeout(() => {
                                rebuildMofoStateAndSyncBubble()
                                    .catch(e => console.warn('Mofo delete refresh error:', e));
                            }, 80);

                            try {
                                const sourceConversationId = getCurrentTavernConversationIdentity();
                                if (!window.VirtualPhone) window.VirtualPhone = {};

                                if (_lastWechatConversationId && _lastWechatConversationId !== sourceConversationId) {
                                    window.VirtualPhone.wechatApp = null;
                                    window.VirtualPhone.cachedWechatData = null;
                                    window.currentWechatApp = null;
                                    window.ggp_currentWechatApp = null;
                                }
                                _lastWechatConversationId = sourceConversationId;

                                let wechatDataInstance = window.VirtualPhone.wechatApp?.wechatData
                                    || window.VirtualPhone.cachedWechatData
                                    || null;
                                if (!wechatDataInstance && storage) {
                                    const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
                                    if (getCurrentTavernConversationIdentity() !== sourceConversationId) {
                                        console.warn('⚠️ 微信删楼回滚期间会话已切换，丢弃旧会话回调');
                                        return;
                                    }
                                    window.VirtualPhone.cachedWechatData = new module.WechatData(storage);
                                    wechatDataInstance = window.VirtualPhone.cachedWechatData;
                                }

                                if (window.VirtualPhone.wechatApp
                                    && wechatDataInstance
                                    && window.VirtualPhone.wechatApp.wechatData !== wechatDataInstance) {
                                    window.VirtualPhone.wechatApp.wechatData = wechatDataInstance;
                                }

                                const hasRolledBack = wechatDataInstance?.rollbackToFloor?.(deletedFloor) === true;
                                const activeWechatApp = window.currentWechatApp || window.ggp_currentWechatApp;
                                if (hasRolledBack && activeWechatApp && !document.querySelector('.phone-view-current .call-fullscreen')) {
                                    setTimeout(() => activeWechatApp.render(), 20);
                                }
                            } catch (error) {
                                console.warn('⚠️ [手机插件] 删除楼层后回滚微信数据失败:', error);
                            }
                        }
                    });
                }

                if (context.event_types.GENERATION_STARTED) {
                    context.eventSource.on(
                        context.event_types.GENERATION_STARTED,
                        (type, params = {}, isDryRun = false) => {
                            interruptStoryImageAutoForForegroundGeneration(type, params, isDryRun);
                            markPhoneForegroundGeneration(type, 'generation_started', isDryRun);
                        }
                    );
                }
                if (context.event_types.GENERATION_ENDED) {
                    context.eventSource.on(context.event_types.GENERATION_ENDED, clearPhoneForegroundGeneration);
                }
                if (context.event_types.GENERATION_STOPPED) {
                    context.eventSource.on(context.event_types.GENERATION_STOPPED, clearPhoneForegroundGeneration);
                }

                context.eventSource.on(
                    context.event_types.CHAT_CHANGED,
                    onChatChanged
                );
                for (const name of ['MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'GENERATION_ENDED', 'WORLDINFO_UPDATED']) {
                    if (context.event_types[name]) context.eventSource.on(context.event_types[name], () => window.VirtualPhone?.offlineWechat?.changed());
                }

                // ⏪⏪⏪ 核心修复 1：监听滑动事件，斩杀废案，并完美防抢跑 ⏪⏪⏪
                if (context.event_types.MESSAGE_SWIPED) {
                    context.eventSource.on(context.event_types.MESSAGE_SWIPED, function (id) {
                        invalidateStoryImageAutoFromFloor(id, 'message-swiped');
                        markForcedReplayFloor(id, 180000);
                        markPromptCleanupFloor(id, 180000);
                        
                        // 第一步：雷霆手段！只要发生滑动，立刻、无条件斩杀当前楼层的旧微信数据！
                        try {
                            const wechatDataInstance = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
                            let hasRolledBack = false;
                            if (wechatDataInstance && typeof wechatDataInstance.removeMainChatTagMessagesAtFloor === 'function') {
                                hasRolledBack = wechatDataInstance.removeMainChatTagMessagesAtFloor(id);
                            } else if (wechatDataInstance && typeof wechatDataInstance.rollbackToFloor === 'function') {
                                hasRolledBack = wechatDataInstance.rollbackToFloor(id);
                            }
                            hasRolledBack = rollbackPhoneSmsToFloor(id, true) || hasRolledBack;
                            rollbackWangxiangTaskProgress(id, true)
                                .catch(error => console.warn('[Wangxiang] 滑动任务进度回滚失败:', error));
                            // 🔥 终极防闪退保护
                            if (hasRolledBack && window.currentWechatApp) {
                                const isCallOverlayVisible = !!document.querySelector('.phone-view-current .call-fullscreen');
                                if (!isCallOverlayVisible) {
                                    setTimeout(() => window.currentWechatApp.render(), 10);
                                }
                            }
                        } catch(e) {}

                        // 第二步：智能防抢跑解析！
                        setTimeout(() => {
                            try {
                                // 🔥 终极修复：如果酒馆正在生成新消息，绝对不要在这里提前解析！
                                // 否则会提前读取到旧文本，导致立刻弹出旧气泡，且生成结束后被误判为历史重绘而不弹新气泡。
                                if (isTavernPrimaryGenerationBusy()) {
                                    console.log('🔄 [手机插件] 滑动触发了新生成，跳过提前解析，交由渲染完成事件处理');
                                    return; // 直接退出，等 AI 生成完毕后，酒馆的 CHARACTER_MESSAGE_RENDERED 事件会自动处理
                                }

                                // 只有在“非生成状态”（比如用户滑动查看以前已经生成好的分支）时，才重新解析当前分支
                                onMessageReceived(id);
                                
                                // 再次刷新界面，显示气泡
                                if (window.currentWechatApp) {
                                    setTimeout(() => window.currentWechatApp.render(), 50);
                                }
                            } catch(e) {
                                console.warn('[手机插件] 滑动解析失败:', e);
                            }
                        }, 150); 
                    });
                }

                $(document).on('click', '.swipe_left, .swipe_right', function () {
                    const mesEl = $(this).closest('.mes');
                    const mesId = parseInt(mesEl.attr('mesid'), 10);
                    if (!Number.isNaN(mesId)) {
                        invalidateStoryImageAutoFromFloor(mesId, 'swipe-clicked');
                        markForcedReplayFloor(mesId, 180000);
                        markPromptCleanupFloor(mesId, 180000);
                    }
                });

                // 🔥 监听编辑按钮点击，退出编辑后重新隐藏标签；保存正文编辑时精确重放该楼层微信标签
                $(document).on('click', '.mes_edit_done, .mes_edit_ok', function () {
                    const mesEl = $(this).closest('.mes');
                    const mesId = parseInt(mesEl.attr('mesid'), 10);
                    if (!Number.isNaN(mesId)) {
                        invalidateStoryImageAutoFromFloor(mesId, 'message-edited');
                        markExactReplayFloor(mesId, 120000);
                        setTimeout(() => {
                            try {
                                onMessageReceived(mesId);
                                const isCallOverlayVisible = !!document.querySelector('.phone-view-current .call-fullscreen');
                                if (window.currentWechatApp && !isCallOverlayVisible) {
                                    setTimeout(() => window.currentWechatApp.render(), 40);
                                }
                            } catch (e) {
                                console.warn('[手机插件] 正文编辑后重放微信标签失败:', e);
                            }
                        }, 350);
                    }
                    setTimeout(hidePhoneTags, 300);
                });
                $(document).on('click', '.mes_edit_cancel, .mes_edit_button', () => {
                    setTimeout(hidePhoneTags, 300);
                });

                // ⏪⏪⏪ 核心修复 3：直接监听"重新生成"按钮点击，瞬间回滚小手机数据 ⏪⏪⏪
                $(document).on('click', '[data-i18n="Regenerate"]', function () {
                    // 获取当前点击的重新生成按钮所在的楼层；底部全局“重新生成”按钮不在 .mes 内，需要兜底到最后一条 AI 楼层。
                    const mesId = getRegenerateTargetFloor(this);
                    if (!Number.isNaN(mesId)) {
                        invalidateStoryImageAutoFromFloor(mesId, 'message-regenerated');
                        markForcedReplayFloor(mesId, 180000);
                        markPromptCleanupFloor(mesId, 180000);
                        setTimeout(() => {
                            try {
                                const wechatDataInstance = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
                                let hasRolledBack = false;
                                if (wechatDataInstance && typeof wechatDataInstance.removeMainChatTagMessagesAtFloor === 'function') {
                                    hasRolledBack = wechatDataInstance.removeMainChatTagMessagesAtFloor(mesId) || hasRolledBack;
                                }
                                if (wechatDataInstance && typeof wechatDataInstance.rollbackToFloor === 'function') {
                                    // 瞬间斩除废案数据
                                    hasRolledBack = wechatDataInstance.rollbackToFloor(mesId) || hasRolledBack;
                                    // 🔥 终极防闪退保护
                                    if (hasRolledBack && window.currentWechatApp) {
                                        const isCallOverlayVisible = !!document.querySelector('.phone-view-current .call-fullscreen');
                                        if (!isCallOverlayVisible) {
                                            setTimeout(() => window.currentWechatApp.render(), 20);
                                        }
                                    }
                                }
                                hasRolledBack = rollbackPhoneSmsToFloor(mesId, false) || hasRolledBack;
                                rollbackWangxiangTaskProgress(mesId, false)
                                    .catch(error => console.warn('[Wangxiang] 重新生成任务进度回滚失败:', error));
                            } catch(e) {}
                        }, 10); // 极小延迟确保 DOM 不阻塞
                    }
                });

                // 🟢🟢🟢 手机消息注入监听器 (升级现代 Hook，解决移动端时序丢失) 🟢🟢🟢
                // ========================================
                // 🔥 核心修复：加上 async 关键字，让它有能力等待异步加载
                phonePromptHandler = async (eventData) => {
                        // 🔥 强制等待核心管理器就绪 (防止由于休眠或点太快导致的 null)
                        if (!promptManager) await loadPromptManager();
                        if (!timeManager) await loadTimeManager();

                        // 🔥 终极护盾：专门为懒加载失败、页面休眠、提前退出准备的清洗器
                        const forceFallbackCleanup = (chatArray) => {
                            if (!Array.isArray(chatArray)) return;
                            chatArray.forEach(msg => {
                                // 🌟 兼容移动端特殊请求体格式读取
                                let c = msg.content || msg.mes || msg.text || (msg.parts && msg.parts[0] ? msg.parts[0].text : '') || '';
                                if (typeof c === 'string') {
                                    const cleaned = stripPhonePromptPlaceholders(c);
                                    if (cleaned.changed) {
                                        c = cleaned.text;
                                        // 🌟 兼容移动端特殊请求体格式写入
                                        if (msg.content !== undefined) msg.content = c;
                                        if (msg.mes !== undefined) msg.mes = c;
                                        if (msg.text !== undefined) msg.text = c;
                                        if (msg.parts && msg.parts[0] !== undefined) msg.parts[0].text = c;
                                    }
                                }
                            });
                        };

                        // 🔥 第二层防线：全量捕获异常
                        try {
                            // 检查全局对象
                            if (!window.VirtualPhone || !window.VirtualPhone.storage) {
                                console.warn('⚠️ [手机插件] 全局对象未初始化，跳过注入');
                                forceFallbackCleanup(eventData.chat);
                                return;
                            }

                            // 🔥 核心修复 1：精准区分请求来源（防止异步后台任务误杀正文变量）
                            
                            // 1. 如果是手机内部独立API发起的请求（认准特定消息上的标记，绝不使用全局变量）
                            const lastMsg = eventData.chat[eventData.chat.length - 1];
                            if (lastMsg && lastMsg.isVirtualPhoneApiCall) {
                                forceFallbackCleanup(eventData.chat);
                                return; 
                            }

                            const requirePhoneInjectionVariable = isPhoneInjectionVariableRequired();
                            const requestHasPhoneMacro = (() => {
                                try {
                                    return PHONE_REQUEST_MACRO_PATTERN.test(JSON.stringify({
                                        chat: eventData.chat,
                                        prompt: eventData.prompt
                                    }));
                                } catch (_error) {
                                    return false;
                                }
                            })();
                            const requestHasInjectedPhoneMessages = [eventData.chat, eventData.prompt]
                                .some(list => Array.isArray(list) && list.some(msg => msg?.isPhoneMessage && msg?.identifier));
                            const hasWechatOnlineToOfflinePending = !!getWechatOnlineToOfflineTransferPending();

                            // prompt-ready 可能被多个官方/兼容入口依次处理。变量已替换成手机消息后，
                            // 后续入口必须保留现有注入，不能先删除消息再因找不到变量而退出。
                            if (requirePhoneInjectionVariable && !requestHasPhoneMacro && !hasWechatOnlineToOfflinePending) {
                                if (requestHasInjectedPhoneMessages) return;
                                forceFallbackCleanup(eventData.chat);
                                forceFallbackCleanup(eventData.prompt);
                                return;
                            }

                            // 2. 如果是酒馆正文发起的请求（比如点击正文发送、重新生成、继续生成）
                            if (eventData.chat && Array.isArray(eventData.chat)) {
                                // 🧹 清理重绘缓存：
                                // 如果是重新生成，数组里可能残留着上一次插件注入的 system 提示块。
                                // 我们必须先砍掉旧的，后面才会重新注入带有最新数据的块。
                                for (let i = eventData.chat.length - 1; i >= 0; i--) {
                                    const msg = eventData.chat[i];
                                    // 🔥 修复：去掉 role === 'system' 的限制，兼容 Gemini 的 user 伪装注入
                                    if (msg.isPhoneMessage && msg.identifier) {
                                        eventData.chat.splice(i, 1);
                                    }
                                }
                            }
                            // 注意：此处不写 return！让代码继续往下跑后面的“收集数据”和“替换变量”逻辑。
                            if (eventData.prompt && Array.isArray(eventData.prompt)) {
                                for (let i = eventData.prompt.length - 1; i >= 0; i--) {
                                    const msg = eventData.prompt[i];
                                    if (msg.isPhoneMessage && msg.role === 'system' && msg.identifier) {
                                        eventData.prompt.splice(i, 1);
                                    }
                                }
                            }

                            // 📱 收集手机活动记录
                            const wechatOfflineChats = [];
                            const honeyOfflineSummaryByName = new Map();
                            const honeyOfflineSummaryByText = new Map();
                            const honeyOfflineSummaryByHost = new Map();
                            let wechatDataForOfflineInjection = null;
                            const storage = window.VirtualPhone.storage;
                            const isPhoneEnabled = isPhoneFeatureEnabled();
                            const isStorageToggleOn = (key) => {
                                if (!storage) return false;
                                const raw = storage.get(key);
                                return raw === true || raw === 'true' || raw === 1;
                            };
                            const isWechatInteropEnabled = isStorageToggleOn('wechat_online_mode');

                            // 🔥 手机休眠或功能关闭时：不注入任何手机上下文，但必须强制清洗掉占位符！
                            if (!isPhoneEnabled) {
                                forceFallbackCleanup(eventData.chat);
                                return;
                            }

                            // ⏪⏪⏪ 核心修复 2：发送给AI之前，彻底斩断幽灵数据（完美兼容重新生成与滑动）！ ⏪⏪⏪
                            // 🔥 终极数学判定法：
                            // 无论是正常发送、重新生成(Regenerate)还是滑动(Swipe)。
                            // 当准备发送给AI时，ctx.chat 就是要发给大模型的上下文。
                            // ctx.chat.length 就是即将生成的新消息的楼层索引！
                            // 我们只需无脑斩断 >= ctx.chat.length 的所有微信数据，即可完美防止废案污染上下文！
                            try {
                                const ctx = getContext();
                                if (ctx && ctx.chat) {
                                    let hasRolledBack = false;
                                    const cleanupFloors = consumePromptCleanupFloors(ctx.chatId);
                                    const targetFloor = cleanupFloors.length > 0
                                        ? Math.min(...cleanupFloors)
                                        : ctx.chat.length;
                                    let wechatDataInstance = window.VirtualPhone?.wechatApp?.wechatData || window.VirtualPhone?.cachedWechatData;
                                    if (!wechatDataInstance && storage) {
                                        try {
                                            const module = await import('./apps/wechat/wechat-data.js?v=20261120-story-call-end');
                                            if (!window.VirtualPhone) window.VirtualPhone = {};
                                            window.VirtualPhone.cachedWechatData = new module.WechatData(storage);
                                            wechatDataInstance = window.VirtualPhone.cachedWechatData;
                                        } catch (e) {
                                            console.warn('[手机插件] 请求前初始化微信数据失败，跳过微信楼层清理:', e);
                                        }
                                    }
                                    if (wechatDataInstance && typeof wechatDataInstance.removeMainChatTagMessagesAtFloor === 'function') {
                                        cleanupFloors.forEach((floor) => {
                                            if (floor >= 0) {
                                                hasRolledBack = wechatDataInstance.removeMainChatTagMessagesAtFloor(floor) || hasRolledBack;
                                            }
                                        });
                                    }
                                    if (wechatDataInstance && typeof wechatDataInstance.rollbackToFloor === 'function') {
                                        // 物理抹除：以真实的酒馆将要生成的楼层为准，彻底斩除未来废案！
                                        hasRolledBack = wechatDataInstance.rollbackToFloor(targetFloor) || hasRolledBack;

                                        // 🔥 终极防闪退保护：只有真正删除了废案，并且【当前屏幕上没有通话弹窗】时，才允许刷新界面！
                                        if (hasRolledBack && window.currentWechatApp) {
                                            const isCallOverlayVisible = !!document.querySelector('.phone-view-current .call-fullscreen');
                                            if (!isCallOverlayVisible) {
                                                setTimeout(() => window.currentWechatApp.render(), 50);
                                            } else {
                                                console.log('📞 [手机防闪退] 拦截了一次会导致通话界面消失的全局渲染');
                                            }
                                        }
                                    }
                                    hasRolledBack = rollbackPhoneSmsToFloor(targetFloor, false) || hasRolledBack;
                                    hasRolledBack = await rollbackWangxiangTaskProgress(targetFloor, false) || hasRolledBack;
                                }
                            } catch(e) {
                                console.warn('[手机插件] 幽灵数据斩断保护异常:', e);
                            }

                            // 🔥 仅在微信互通模式开启时，才收集并注入微信线下上下文
                            if (storage && isPhoneEnabled && isWechatInteropEnabled) {
                                try {
                                    let userAliasNotice = '';
                                    // 🔥 性能优化：优先从内存中读取已有的 wechatApp 实例，避免全量 JSON.parse
                                    let wechatDataParsed = null;
                                    const wechatDataInstance =
                                        window.VirtualPhone?.wechatApp?.wechatData ||
                                        window.VirtualPhone?.cachedWechatData ||
                                        window.ggp_currentWechatApp?.wechatData ||
                                        null;

                                    // 方式1：从已打开的微信APP读取（最快）
                                    if (wechatDataInstance?.data) {
                                        wechatDataParsed = wechatDataInstance.data;
                                    }
                                    // 方式2：最后才从 storage 读取（最慢，需要 JSON.parse）
                                    else {
                                        const savedData = storage.get('wechat_data', false);
                                        if (savedData) {
                                            wechatDataParsed = typeof savedData === 'string' ? JSON.parse(savedData) : savedData;
                                        }
                                    }
                                    wechatDataForOfflineInjection = wechatDataParsed;

                                    if (wechatDataParsed) {
                                        const allChats = Array.isArray(wechatDataParsed.chats)
                                            ? [...wechatDataParsed.chats].sort((a, b) => (a?.timestamp || 0) - (b?.timestamp || 0))
                                            : [];

                                        // 🔥 性能优化：在循环外获取context和limit配置，避免重复调用
                                        const ctx = getContext();
                                        const userName = ctx?.name1 || '用户';
                                        const wechatUserName = String(wechatDataParsed?.userInfo?.name || '').trim();
                                        userAliasNotice = wechatUserName && wechatUserName !== userName
                                            ? `【用户身份别名】酒馆正文中的“${userName}”与小手机微信昵称“${wechatUserName}”是同一个人，均指代{{user}}。解析微信/电话/微博/朋友圈等手机内容时，不要把这两个名字当成两个人。\n\n`
                                            : '';
                                        const singleLimit = parseInt(storage.get('offline-single-chat-limit')) || 30;
                                        const groupLimit = parseInt(storage.get('offline-group-chat-limit')) || 10;
                                        const singleInjectRaw = storage.get('offline-single-chat-enabled');
                                        const groupInjectRaw = storage.get('offline-group-chat-enabled');
                                        const includeSingleOffline = singleInjectRaw !== false && singleInjectRaw !== 'false';
                                        const includeGroupOffline = groupInjectRaw !== false && groupInjectRaw !== 'false';
                                        const includeHoneyOfflineRaw = storage.get('offline-honey-chat-enabled');
                                        const includeHoneyOffline = includeHoneyOfflineRaw === true || includeHoneyOfflineRaw === 'true' || includeHoneyOfflineRaw === 1;
                                        const contacts = Array.isArray(wechatDataParsed.contacts) ? wechatDataParsed.contacts : [];
                                        const hiddenOfflineContactIds = new Set(
                                            (Array.isArray(wechatDataParsed?.userInfo?.offlinePromptHiddenContactIds)
                                                ? wechatDataParsed.userInfo.offlinePromptHiddenContactIds
                                                : [])
                                                .map(id => String(id || '').trim())
                                                .filter(Boolean)
                                        );
                                        const normalizeOfflineContactAlias = value => String(value || '').trim().toLowerCase();
                                        const hiddenOfflineContactAliases = new Set(
                                            contacts
                                                .filter(contact => hiddenOfflineContactIds.has(String(contact?.id || '').trim()))
                                                .flatMap(contact => [contact?.name, contact?.nickname, contact?.remark, contact?.realName])
                                                .map(normalizeOfflineContactAlias)
                                                .filter(Boolean)
                                        );
                                        const isOfflinePromptHiddenSingleChat = (chat) => {
                                            if (!chat || chat.type === 'group') return false;
                                            const contactId = String(chat.contactId || '').trim();
                                            if (contactId && hiddenOfflineContactIds.has(contactId)) return true;
                                            if (hiddenOfflineContactIds.has(String(chat.id || '').trim())) return true;
                                            return hiddenOfflineContactAliases.has(normalizeOfflineContactAlias(chat.name));
                                        };
                                        const customEmojis = Array.isArray(wechatDataParsed.customEmojis) ? wechatDataParsed.customEmojis : [];
                                        const contactMap = new Map(
                                            contacts
                                                .filter(contact => contact?.id)
                                                .map(contact => [String(contact.id), contact])
                                        );
                                        const normalizeHoneyOfflineName = (value) => String(value || '')
                                            .trim()
                                            .replace(/\s+/g, '')
                                            .replace(/[（(][^（）()]*[）)]/g, '')
                                            .toLowerCase();
                                        const resolveHoneyOfflineHostName = (item) => {
                                            const direct = String(item?.honeyHostName || item?.extra?.honeyHostName || '').trim();
                                            if (direct) return direct;
                                            const source = String(item?.honeySource || item?.extra?.honeySource || '').trim();
                                            if (source && !/^(?:关注主播|直播间|好友|蜜语|主播)$/i.test(source)) return source;
                                            return String(item?.name || '').trim();
                                        };
                                        const addHoneyOfflineSummary = (name, summaryText, hostName = '') => {
                                            const safeName = String(name || '').trim();
                                            const safeHostName = String(hostName || safeName).trim();
                                            const safeSummary = String(summaryText || '').trim();
                                            const key = normalizeHoneyOfflineName(safeName);
                                            const hostKey = normalizeHoneyOfflineName(safeHostName);
                                            if (!key || !safeSummary || honeyOfflineSummaryByName.has(key)) return;
                                            const existingByHost = hostKey ? honeyOfflineSummaryByHost.get(hostKey) : null;
                                            if (existingByHost) {
                                                if (!existingByHost.names.some(item => normalizeHoneyOfflineName(item) === key)) {
                                                    existingByHost.names.push(safeName);
                                                }
                                                honeyOfflineSummaryByName.set(key, existingByHost);
                                                return;
                                            }
                                            const summaryKey = safeSummary.replace(/\s+/g, '');
                                            const existing = honeyOfflineSummaryByText.get(summaryKey);
                                            if (existing) {
                                                if (!existing.names.some(item => normalizeHoneyOfflineName(item) === key)) {
                                                    existing.names.push(safeName);
                                                }
                                                honeyOfflineSummaryByName.set(key, existing);
                                                if (hostKey) honeyOfflineSummaryByHost.set(hostKey, existing);
                                                return;
                                            }
                                            const item = { names: [safeName], hostName: safeHostName, summary: safeSummary };
                                            honeyOfflineSummaryByText.set(summaryKey, item);
                                            if (hostKey) honeyOfflineSummaryByHost.set(hostKey, item);
                                            honeyOfflineSummaryByName.set(key, item);
                                        };
                                        const isHoneySource = (item) => item?.sourceApp === 'honey'
                                            || item?.sourceLabel === '蜜语'
                                            || item?.sourceLabel === '主播';
                                        const readHoneyOfflineSummary = async (nameOrContact) => {
                                            const safeName = typeof nameOrContact === 'object'
                                                ? resolveHoneyOfflineHostName(nameOrContact)
                                                : String(nameOrContact || '').trim();
                                            if (!safeName) return '';
                                            let honeyData = window.VirtualPhone?.honeyApp?.honeyData;
                                            if (!honeyData?.getHostHistorySummary) {
                                                try {
                                                    const honeyApp = await ensureHoneyAppReady();
                                                    honeyData = honeyApp?.honeyData;
                                                } catch (e) {
                                                    honeyData = null;
                                                }
                                            }
                                            if (!honeyData?.getHostHistorySummary) return '';
                                            const summary = honeyData.getHostHistorySummary(safeName);
                                            return typeof honeyData.formatHostHistorySummaryForContext === 'function'
                                                ? honeyData.formatHostHistorySummaryForContext(summary)
                                                : String(summary?.text || '').trim();
                                        };
                                        if (includeHoneyOffline) {
                                            for (const contact of contacts) {
                                                if (hiddenOfflineContactIds.has(String(contact?.id || '').trim())) continue;
                                                if (!isHoneySource(contact)) continue;
                                                const honeyHostName = resolveHoneyOfflineHostName(contact);
                                                const honeySummary = await readHoneyOfflineSummary(contact);
                                                if (honeySummary) addHoneyOfflineSummary(contact?.name || honeyHostName, honeySummary, honeyHostName);
                                            }
                                        }
                                        const normalizeCustomEmojiImageKey = (value) => {
                                            const raw = String(value || '').trim();
                                            if (!raw) return '';
                                            try {
                                                const parsed = new URL(raw, window.location?.origin || 'http://localhost');
                                                return `${parsed.origin}${parsed.pathname}`.toLowerCase();
                                            } catch (e) {
                                                return raw.replace(/\\/g, '/').toLowerCase();
                                            }
                                        };
                                        const customEmojiByImage = new Map(
                                            customEmojis
                                                .filter(item => item?.image)
                                                .map(item => [
                                                    normalizeCustomEmojiImageKey(item.image),
                                                    String(item.description || item.name || '').trim()
                                                ])
                                                .filter(([key, description]) => key && description)
                                        );
                                        const normalizeWeiboCardText = (value) => String(value || '')
                                            .replace(/\r\n/g, '\n')
                                            .replace(/&nbsp;/gi, ' ')
                                            .replace(/\u00a0/g, ' ')
                                            .replace(/\u3000/g, ' ')
                                            .split('\n')
                                            .map(line => line.trim())
                                            .join('\n')
                                            .replace(/\n{3,}/g, '\n\n')
                                            .trim();
                                        const formatWeiboCardForOfflinePrompt = (msg = {}) => {
                                            const isPlaceholderOnly = (value) => {
                                                const text = normalizeWeiboCardText(value);
                                                return !text || /^\[(?:微博分享|微博新闻|weibo_card)\]$/i.test(text);
                                            };
                                            const formatMedia = (raw, index) => {
                                                const text = normalizeWeiboCardText(raw);
                                                if (!text) return '';
                                                const tagged = text.match(/^\[(用户照片|个人图片|图片|视频)\]\s*([\s\S]*)$/);
                                                if (tagged) {
                                                    const type = tagged[1] || '图片';
                                                    const desc = String(tagged[2] || '').trim();
                                                    return desc ? `[${type}]${desc}` : `[${type}${index ? index + 1 : ''}]`;
                                                }
                                                if (/^(?:https?:|data:image|blob:)/i.test(text) || /\.(?:png|jpe?g|gif|webp|avif)(?:[?#].*)?$/i.test(text)) {
                                                    return `[图片${index ? index + 1 : ''}]`;
                                                }
                                                return text;
                                            };

                                            const wb = msg?.weiboData && typeof msg.weiboData === 'object' ? msg.weiboData : {};
                                            const hasWeiboData = Object.keys(wb).length > 0;
                                            const fullContent = normalizeWeiboCardText(msg.content);
                                            if (!hasWeiboData) {
                                                return isPlaceholderOnly(fullContent) ? '[微博分享]' : (fullContent || '[微博分享]');
                                            }

                                            const lines = [];
                                            const blogger = normalizeWeiboCardText(wb.blogger || '');
                                            const bloggerType = normalizeWeiboCardText(wb.bloggerType || '');
                                            const body = normalizeWeiboCardText(wb.content || '');
                                            const time = normalizeWeiboCardText(wb.originalTime || wb.time || '');
                                            const device = normalizeWeiboCardText(wb.device || '');
                                            const forward = Number.parseInt(wb.forward, 10) || 0;
                                            const commentsCount = Number.parseInt(wb.comments, 10) || (Array.isArray(wb.commentList) ? wb.commentList.length : 0);
                                            const likes = Number.parseInt(wb.likes, 10) || 0;

                                            lines.push(`[微博分享]${blogger ? ` ${blogger}${bloggerType ? `（${bloggerType}）` : ''}` : ''}`);
                                            if (time || device) lines.push(`时间：${[time, device ? `来自${device}` : ''].filter(Boolean).join(' ')}`);
                                            if (body) lines.push(`正文：${body}`);

                                            const mediaLines = (Array.isArray(wb.images) ? wb.images : [])
                                                .map((item, index) => formatMedia(item, index))
                                                .filter(Boolean);
                                            if (mediaLines.length > 0) lines.push(`配图：${mediaLines.join(' ')}`);
                                            if (forward || commentsCount || likes) lines.push(`数据：转发 ${forward} | 评论 ${commentsCount} | 点赞 ${likes}`);

                                            const commentLines = (Array.isArray(wb.commentList) ? wb.commentList : [])
                                                .map((comment) => {
                                                    const name = normalizeWeiboCardText(comment?.name || '网友');
                                                    const replyTo = normalizeWeiboCardText(comment?.replyTo || '');
                                                    const location = normalizeWeiboCardText(comment?.location || '');
                                                    const text = normalizeWeiboCardText(comment?.text || '');
                                                    if (!text) return '';
                                                    const replyText = replyTo ? `回复${replyTo}` : '';
                                                    const locationText = location ? `（ip${location}）` : '';
                                                    return `${name}${locationText}${replyText}：${text}`;
                                                })
                                                .filter(Boolean);
                                            if (commentLines.length > 0) {
                                                lines.push('评论区：');
                                                lines.push(...commentLines);
                                            }

                                            const rebuilt = lines.filter(Boolean).join('\n').trim();
                                            if (rebuilt && rebuilt !== '[微博分享]') return rebuilt;
                                            return isPlaceholderOnly(fullContent) ? '[微博分享]' : (fullContent || '[微博分享]');
                                        };
                                        const formatXCardForOfflinePrompt = (msg = {}) => {
                                            const xData = msg?.xData && typeof msg.xData === 'object' ? msg.xData : {};
                                            const fullContent = normalizeWeiboCardText(msg.content);
                                            if (Object.keys(xData).length === 0) return fullContent || '[X分享]';

                                            const author = xData.author && typeof xData.author === 'object' ? xData.author : {};
                                            const authorName = normalizeWeiboCardText(author.name || 'X 用户') || 'X 用户';
                                            const accountType = String(author.accountType || '').trim().toLowerCase();
                                            const accountLabel = accountType === 'official'
                                                ? '（官方认证）'
                                                : accountType === 'advertiser'
                                                    ? '（广告账号）'
                                                    : '';
                                            const body = normalizeWeiboCardText(xData.content || '');
                                            const time = normalizeWeiboCardText(xData.originalTime || xData.time || '');
                                            const imageStates = Array.isArray(xData.imageGenerationStates) ? xData.imageGenerationStates : [];
                                            const images = Array.isArray(xData.images) ? xData.images : [];
                                            const mediaLines = images.map((raw, index) => {
                                                const state = imageStates[index] || {};
                                                const description = normalizeWeiboCardText(state.description || '');
                                                if (description) return `[图片${index ? index + 1 : ''}]（${description}）`;
                                                const text = normalizeWeiboCardText(raw);
                                                if (!text) return '';
                                                const tagged = text.match(/^\[(用户照片|个人图片|图片|视频)\]\s*([\s\S]*)$/);
                                                if (tagged) return tagged[2] ? `[${tagged[1]}${index ? index + 1 : ''}]${tagged[2]}` : `[${tagged[1]}${index ? index + 1 : ''}]`;
                                                if (/^(?:https?:|data:image|blob:|\/backgrounds\/)/i.test(text) || /\.(?:png|jpe?g|gif|webp|avif)(?:[?#].*)?$/i.test(text)) {
                                                    return `[图片${index ? index + 1 : ''}]`;
                                                }
                                                return text;
                                            }).filter(Boolean);
                                            imageStates.slice(images.length).forEach((state, offset) => {
                                                const index = images.length + offset;
                                                const description = normalizeWeiboCardText(state?.description || '');
                                                if (description || state?.generatedImageUrl) {
                                                    mediaLines.push(description ? `[图片${index ? index + 1 : ''}]（${description}）` : `[图片${index ? index + 1 : ''}]`);
                                                }
                                            });

                                            const comments = Array.isArray(xData.commentList) ? xData.commentList : [];
                                            const namesByTarget = new Map();
                                            comments.forEach(comment => {
                                                const name = normalizeWeiboCardText(comment?.name || 'X 用户') || 'X 用户';
                                                if (comment?.id) namesByTarget.set(String(comment.id), name);
                                                if (comment?.handle) namesByTarget.set(String(comment.handle), name);
                                            });
                                            const commentLines = comments.map(comment => {
                                                const text = normalizeWeiboCardText(comment?.text || '');
                                                if (!text) return '';
                                                const name = normalizeWeiboCardText(comment?.name || 'X 用户') || 'X 用户';
                                                const rawReplyTo = String(comment?.replyTo || '').trim();
                                                const replyTo = namesByTarget.get(rawReplyTo) || normalizeWeiboCardText(rawReplyTo.replace(/^@/, ''));
                                                return `${name}${replyTo ? ` 回复 ${replyTo}` : ''}：${text}`;
                                            }).filter(Boolean);

                                            const commentsCount = Math.max(Number.parseInt(xData.comments, 10) || 0, comments.length);
                                            const likes = Math.max(0, Number.parseInt(xData.likes, 10) || 0);
                                            const lines = [`[X分享] ${authorName}${accountLabel}`];
                                            if (time) lines.push(`时间：${time}`);
                                            if (body) lines.push(`正文：${body}`);
                                            if (mediaLines.length > 0) lines.push(`配图：${mediaLines.join(' ')}`);
                                            if (commentsCount || likes) lines.push(`数据：回复 ${commentsCount} | 喜欢 ${likes}`);
                                            if (commentLines.length > 0) lines.push('评论区：', ...commentLines);
                                            return lines.join('\n').trim() || fullContent || '[X分享]';
                                        };
                                        const formatWangxiangTaskForOfflinePrompt = (msg = {}) => {
                                            const fullContent = String(msg.content || '').trim();
                                            const task = msg.wangxiangTaskData && typeof msg.wangxiangTaskData === 'object'
                                                ? msg.wangxiangTaskData
                                                : {};
                                            const isConfirmation = msg.type === 'wangxiang_task_confirmation';
                                            const isInvitation = msg.type === 'wangxiang_task_invitation';
                                            const invitationStatus = String(msg.taskInvitationStatus || 'pending');
                                            const isPlaceholder = !fullContent
                                                || /^\[(?:wangxiang_task_card|wangxiang_task_confirmation|wangxiang_task_invitation|万象任务申请|万象任务邀请|任务已确认派发|任务派发确认：未匹配)\](?:\s+.*)?$/i.test(fullContent);
                                            if (!isConfirmation && !isInvitation && !isPlaceholder) return fullContent;
                                            if (Object.keys(task).length === 0) {
                                                return fullContent || (isInvitation ? '[万象任务邀请]' : isConfirmation ? '[万象任务确认]' : '[万象任务申请]');
                                            }

                                            const objectives = (Array.isArray(task.objectives) ? task.objectives : [])
                                                .map(item => {
                                                    const title = String(item?.title || '完成任务要求').trim();
                                                    const current = Number(item?.current || 0);
                                                    const total = Math.max(1, Number(item?.total || 1));
                                                    return `${title}（${current}/${total}）`;
                                                })
                                                .filter(Boolean);
                                            const rewards = [
                                                task.reward ? `${task.reward} 信用点` : '',
                                                task.prestige ? `${task.prestige} 声望值` : '',
                                                task.extraReward && task.extraReward !== '无' ? `额外奖励：${task.extraReward}` : ''
                                            ].filter(Boolean);
                                            const lines = [
                                                isInvitation
                                                    ? `[万象任务邀请：${invitationStatus === 'accepted' ? '用户已同意并加入我的任务' : invitationStatus === 'cancelled' ? '用户已取消' : '等待用户处理'}]`
                                                    : isConfirmation
                                                        ? `[万象任务确认：${msg.assignmentMatched === false ? '未匹配到任务' : '已确认派发'}]`
                                                        : '[万象任务申请]',
                                                task.title ? `任务名称：${task.title}` : '',
                                                task.publisher ? `发布者：${task.publisher}` : '',
                                                task.description ? `任务描述：${task.description}` : '',
                                                task.location ? `任务地点：${task.location}` : '',
                                                objectives.length ? `任务目标：${objectives.join('；')}` : '',
                                                rewards.length ? `任务奖励：${rewards.join('；')}` : '',
                                                task.publishedAt ? `发布时间：${task.publishedAt}` : '',
                                                (task.startsAt || task.startTime) ? `任务开始时间：${task.startsAt || task.startTime}` : '',
                                                task.estimatedDuration ? `预估耗时：${task.estimatedDuration}` : ''
                                            ].filter(Boolean);
                                            return lines.join('\n');
                                        };
                                        const honeyInviteStates = [];
                                        allChats.forEach((chat) => {
                                            if (!chat || chat.type === 'group' || !chat.honeyInviteState) return;
                                            if (isOfflinePromptHiddenSingleChat(chat)) return;
                                            const state = chat.honeyInviteState;
                                            const decision = String(state?.decision || '').trim();
                                            if (!decision) return;
                                            honeyInviteStates.push({
                                                name: String(chat.name || '').trim(),
                                                decision,
                                                at: String(state?.at || '').trim(),
                                                message: String(state?.message || '').trim()
                                            });
                                        });
                                        if (honeyInviteStates.length > 0) {
                                            wechatOfflineChats.push({
                                                chatId: '__honey_invite_state__',
                                                chatName: '微信蜜语邀约状态',
                                                messages: honeyInviteStates.slice(-20).map(item => ({
                                                    speaker: '系统',
                                                    content: `${item.name || '未知联系人'} 的蜜语邀约已${item.decision === 'accepted' ? '接受' : item.decision === 'rejected' ? '拒绝' : item.decision}${item.message ? `（${item.message}）` : ''}`,
                                                    time: '',
                                                    date: item.at || ''
                                                }))
                                            });
                                        }
                                        const parseDateTimeToTs = (dateText, timeText) => {
                                            const dateRaw = String(dateText || '').trim();
                                            const timeRaw = String(timeText || '').trim().replace('：', ':');
                                            if (!dateRaw || !timeRaw) return NaN;
                                            const dateMatch = dateRaw.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
                                            const timeMatch = timeRaw.match(/(\d{1,2}):(\d{2})/);
                                            if (!dateMatch || !timeMatch) return NaN;
                                            const year = Number(dateMatch[1]);
                                            const month = Number(dateMatch[2]);
                                            const day = Number(dateMatch[3]);
                                            const hour = Number(timeMatch[1]);
                                            const minute = Number(timeMatch[2]);
                                            if (![year, month, day, hour, minute].every(Number.isFinite)) return NaN;
                                            return new Date(year, month - 1, day, hour, minute).getTime();
                                        };
                                        const getMessageSortTs = (msg, fallbackIndex) => {
                                            const directTs = Number(msg?.timestamp || 0);
                                            if (Number.isFinite(directTs) && directTs > 0) return directTs;
                                            const fallbackTs = parseDateTimeToTs(msg?.date, msg?.time);
                                            if (Number.isFinite(fallbackTs) && fallbackTs > 0) return fallbackTs;
                                            return Number(fallbackIndex) || 0;
                                        };

                                        // 🔥 线下模式：使用线下专属的条数限制
                                        for (const chat of allChats) {
                                            if (isOfflinePromptHiddenSingleChat(chat)) {
                                                continue;
                                            }
                                            const offlineHistoryInjectRaw = chat?.injectOfflineHistoryEnabled;
                                            const shouldInjectOfflineHistory = offlineHistoryInjectRaw !== false
                                                && offlineHistoryInjectRaw !== 'false'
                                                && offlineHistoryInjectRaw !== 0
                                                && offlineHistoryInjectRaw !== '0';
                                            if (!shouldInjectOfflineHistory) {
                                                continue;
                                            }
                                            const linkedContact = chat?.contactId
                                                ? contactMap.get(String(chat.contactId))
                                                : null;
                                            const isHoneyChat = isHoneySource(chat) || isHoneySource(linkedContact);
                                            if (!includeHoneyOffline && isHoneyChat) {
                                                continue;
                                            }
                                            if (includeHoneyOffline && isHoneyChat) {
                                                const honeyHostName = linkedContact ? resolveHoneyOfflineHostName(linkedContact) : String(chat?.honeyHostName || chat?.honeySource || chat?.name || '').trim();
                                                const honeySummary = await readHoneyOfflineSummary(linkedContact || chat);
                                                if (honeySummary) addHoneyOfflineSummary(linkedContact?.name || chat?.name || honeyHostName, honeySummary, honeyHostName);
                                            }
                                            const isGroup = chat.type === 'group';
                                            if (isGroup && !includeGroupOffline) {
                                                continue;
                                            }
                                            if (!isGroup && !includeSingleOffline) {
                                                continue;
                                            }

                                            let chatMessages = [];

                                            // 方式1：优先走 WechatData.getMessages（兼容懒加载与独立存储）
                                            if (wechatDataInstance && typeof wechatDataInstance.getMessages === 'function') {
                                                try {
                                                    chatMessages = wechatDataInstance.getMessages(chat.id) || [];
                                                } catch (e) {
                                                    chatMessages = [];
                                                }
                                            }

                                            // 方式2：兼容旧格式，消息仍在 wechat_data.messages 中
                                            if ((!chatMessages || chatMessages.length === 0) && wechatDataParsed?.messages?.[chat.id]) {
                                                chatMessages = wechatDataParsed.messages[chat.id] || [];
                                            }

                                            // 方式3：兼容新格式，消息存储在独立键 wechat_msg_${chatId}
                                            if (!chatMessages || chatMessages.length === 0) {
                                                const msgRaw = storage.get(`wechat_msg_${chat.id}`, false);
                                                if (Array.isArray(msgRaw)) {
                                                    chatMessages = msgRaw;
                                                } else if (typeof msgRaw === 'string' && msgRaw.trim() !== '') {
                                                    try {
                                                        chatMessages = JSON.parse(msgRaw);
                                                    } catch (e) {
                                                        chatMessages = [];
                                                    }
                                                }
                                            }

                                            if (chatMessages && chatMessages.length > 0) {
                                                const limit = isGroup ? groupLimit : singleLimit;
                                                const recentMessages = chatMessages
                                                    .filter(msg => msg && msg.hiddenFromPrompt !== true && msg.isTimeMarker !== true && msg.type !== 'time_marker')
                                                    .map((msg, index) => ({
                                                        msg,
                                                        index,
                                                        sortTs: getMessageSortTs(msg, index)
                                                    }))
                                                    .sort((a, b) => {
                                                        if (a.sortTs !== b.sortTs) return a.sortTs - b.sortTs;
                                                        return a.index - b.index;
                                                    })
                                                    .slice(-limit)
                                                    .map(entry => entry.msg);
                                                const formattedMessages = [];

                                                recentMessages.forEach(msg => {
                                                    // 🔥 修复：群聊发送者名称判断
                                                    let speaker = chat.name;
                                                    if (msg.from === 'me') {
                                                        speaker = userName;
                                                    } else if (chat.type === 'group' && msg.from && msg.from !== 'system') {
                                                        // 群聊且非自己发送时，使用实际的发送者名字，而不是群名
                                                        speaker = msg.from;
                                                    }

                                                    let content = msg.content || '[未知消息]';

                                                    // 🔥 修复：去除消息内容开头的 "发送者: " 或 "发送者：" 前缀
                                                    // 使用准确的 speaker 进行匹配，而不是 chat.name
                                                    if (msg.from !== 'me') {
                                                        if (content.startsWith(speaker + ':')) {
                                                            content = content.substring(speaker.length + 1).trim();
                                                        } else if (content.startsWith(speaker + '：')) {
                                                            content = content.substring(speaker.length + 1).trim();
                                                        }
                                                        // 兼容：也检查 chat.name 前缀（防止旧数据）
                                                        if (content.startsWith(chat.name + ':')) {
                                                            content = content.substring(chat.name.length + 1).trim();
                                                        } else if (content.startsWith(chat.name + '：')) {
                                                            content = content.substring(chat.name.length + 1).trim();
                                                        }
                                                    }

                                                    if (msg.from === 'system' || msg.type === 'system') {
                                                        speaker = '系统';
                                                        content = String(msg.content || '').trim();
                                                        if (!content) return;
                                                    } else if (msg.type === 'image') {
                                                        // 线下主聊天注入走 system 文本，Markdown 图片常被当普通文本忽略
                                                        // 这里改为显式文本标记，确保“发过图”信息稳定进入上下文
                                                        const imgUrl = String(msg.content || '').trim();
                                                        const customEmojiDescription = String(
                                                            msg.customEmojiDescription ||
                                                            msg.customEmojiName ||
                                                            customEmojiByImage.get(normalizeCustomEmojiImageKey(imgUrl)) ||
                                                            ''
                                                        ).trim();
                                                        content = customEmojiDescription
                                                            ? `[表情包]（${customEmojiDescription}）`
                                                            : (imgUrl ? `[发送了图片] 图片地址: ${imgUrl}` : '[发送了图片]');
                                                    } else if (msg.type === 'weibo_card') {
                                                        content = formatWeiboCardForOfflinePrompt(msg);
                                                    } else if (msg.type === 'x_card') {
                                                        content = formatXCardForOfflinePrompt(msg);
                                                    } else if (msg.type === 'wangxiang_task_card' || msg.type === 'wangxiang_task_confirmation' || msg.type === 'wangxiang_task_invitation') {
                                                        content = formatWangxiangTaskForOfflinePrompt(msg);
                                                    } else if (msg.type === 'file_card') {
                                                        content = formatWechatFile(msg.fileTitle, msg.fileText);
                                                    } else if (msg.type === 'forward_card') {
                                                        // 转发卡片的 content 保存了完整原文和原消息时间，不能走类型占位符兜底。
                                                        const savedContent = String(msg.content || '').trim();
                                                        const entries = Array.isArray(msg.forwardEntries) ? msg.forwardEntries : [];
                                                        const entryContent = entries.map(entry => {
                                                            const originalTime = [entry.date, entry.time].filter(Boolean).join(' ');
                                                            return `${entry.sender || '未知发言人'}${originalTime ? `（${originalTime}）` : ''}：${entry.content || ''}`;
                                                        }).join('\n\n');
                                                        content = savedContent || (entryContent ? `【转发聊天记录】\n${entryContent}` : '[聊天记录内容缺失]');
                                                    } else if (msg.type === 'poker_card') {
                                                        const poker = msg.pokerData || {};
                                                        content = poker.content || poker.desc || msg.content || '[德州扑克分享]';
                                                    } else if (msg.type === 'werewolf_card') {
                                                        const werewolf = msg.werewolfData || {};
                                                        content = werewolf.content || werewolf.desc || msg.content || '[狼人杀复盘分享]';
                                                    } else if (msg.type === 'undercover_card') {
                                                        const undercover = msg.undercoverData || {};
                                                        content = undercover.content || undercover.desc || msg.content || '[谁是卧底战绩分享]';
                                                    } else if (msg.type === 'call_record') {
                                                        const callTypeName = msg.callType === 'video' ? '视频' : '语音';
                                                        const callStatusText = msg.status === 'answered'
                                                            ? `通话时长 ${msg.duration || '未知'}`
                                                            : (msg.status === 'rejected' || msg.status === 'declined')
                                                                ? '对方已拒绝'
                                                                : msg.status === 'cancelled'
                                                                    ? '已取消'
                                                                    : '未接听';
                                                        const callSummary = `[${callTypeName}通话 ${callStatusText}]`;
                                                        formattedMessages.push({
                                                            speaker,
                                                            content: callSummary,
                                                            time: msg.time,
                                                            date: msg.date || ''
                                                        });

                                                        if (msg.status === 'answered' && Array.isArray(msg.transcript) && msg.transcript.length > 0) {
                                                            const parseDurationToSeconds = (durationValue) => {
                                                                const raw = String(durationValue || '').trim();
                                                                if (!raw) return 0;
                                                                if (/^\d+$/.test(raw)) return Number(raw);

                                                                const colonMatch = raw.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
                                                                if (colonMatch) {
                                                                    if (typeof colonMatch[3] !== 'undefined') {
                                                                        return (Number(colonMatch[1]) * 3600) + (Number(colonMatch[2]) * 60) + Number(colonMatch[3]);
                                                                    }
                                                                    return (Number(colonMatch[1]) * 60) + Number(colonMatch[2]);
                                                                }

                                                                const hourMatch = raw.match(/(\d+)\s*小时/);
                                                                const minuteMatch = raw.match(/(\d+)\s*分/);
                                                                const secondMatch = raw.match(/(\d+)\s*秒/);
                                                                if (hourMatch || minuteMatch || secondMatch) {
                                                                    const hours = Number(hourMatch?.[1] || 0);
                                                                    const minutes = Number(minuteMatch?.[1] || 0);
                                                                    const seconds = Number(secondMatch?.[1] || 0);
                                                                    return (hours * 3600) + (minutes * 60) + seconds;
                                                                }

                                                                return 0;
                                                            };
                                                            const formatDateText = (dateObj) => `${dateObj.getFullYear()}年${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
                                                            const formatTimeText = (dateObj) => `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;

                                                            const transcriptItems = msg.transcript.filter(item => String(item?.text || '').trim());
                                                            const transcriptCount = transcriptItems.length;
                                                            const callEndTs = parseDateTimeToTs(msg?.date, msg?.time);
                                                            const durationSeconds = parseDurationToSeconds(msg?.duration);
                                                            const durationMs = Math.max(0, durationSeconds * 1000);
                                                            const minStepMs = 60 * 1000;
                                                            const hasValidTimeline = Number.isFinite(callEndTs) && callEndTs > 0 && transcriptCount > 0;
                                                            const callStartTs = hasValidTimeline ? Math.max(0, callEndTs - durationMs) : NaN;

                                                            transcriptItems.forEach((item, idx) => {
                                                                const lineText = String(item?.text || '').trim();
                                                                const lineSpeakerRaw = String(item?.from || '').trim();
                                                                const lineSpeaker = lineSpeakerRaw === 'me'
                                                                    ? userName
                                                                    : (lineSpeakerRaw || (isGroup ? '群成员' : chat.name));
                                                                let lineDate = msg.date || '';
                                                                let lineTime = msg.time;

                                                                if (hasValidTimeline) {
                                                                    let lineTs = callEndTs;
                                                                    if (transcriptCount === 1) {
                                                                        lineTs = durationMs > 0 ? callStartTs : callEndTs;
                                                                    } else {
                                                                        const minWindowMs = (transcriptCount - 1) * minStepMs;
                                                                        if (durationMs >= minWindowMs && durationMs > 0) {
                                                                            const stepMs = durationMs / (transcriptCount - 1);
                                                                            lineTs = callStartTs + Math.round(stepMs * idx);
                                                                        } else {
                                                                            // 时长过短会导致显示同一分钟，这里按分钟阶梯向前展开，避免线下注入全部同一时间
                                                                            lineTs = callEndTs - ((transcriptCount - 1 - idx) * minStepMs);
                                                                        }
                                                                    }
                                                                    const lineDateObj = new Date(lineTs);
                                                                    if (!Number.isNaN(lineDateObj.getTime())) {
                                                                        lineDate = formatDateText(lineDateObj);
                                                                        lineTime = formatTimeText(lineDateObj);
                                                                    }
                                                                }
                                                                formattedMessages.push({
                                                                    speaker: lineSpeaker,
                                                                    content: `[通话] ${lineText}`,
                                                                    time: lineTime,
                                                                    date: lineDate
                                                                });
                                                            });
                                                        }
                                                        return;
                                                    } else if (msg.type !== 'text') {
                                                        const paymentStatus = String(msg.status || '').trim();
                                                        const imagePromptType = msg.useUserReference
                                                            ? '用户照片'
                                                            : (msg.usePersonalReference ? '个人图片' : (msg.mediaType || '图片'));
                                                        const typeMap = {
                                                            'image_prompt': `[${imagePromptType}]（${String(msg.imagePrompt || msg.content || '待生成图片').trim()}）`,
                                                            'sticker': `[表情包](${String(msg.keyword || msg.content || '表情').trim() || '表情'})`,
                                                            'voice': `[语音 ${msg.duration || '3秒'}]`,
                                                            'location': `[定位]（${String(msg.locationText || msg.locationAddress || msg.content || '未知位置').trim() || '未知位置'}）`,
                                                            'video': '[视频通话]',
                                                            'transfer': `[转账 ¥${msg.amount}]（状态：${paymentStatus === 'received' ? '已收款' : (paymentStatus === 'refunded' ? '已退回' : '未收款')}）`,
                                                            'redpacket': `[红包 ¥${msg.amount}]（状态：${wechatDataInstance?.getRedPacketStatusText?.(msg) || (paymentStatus === 'opened' ? '已领取' : (paymentStatus === 'refunded' ? '已退回' : '未领取'))}）`
                                                        };
                                                        content = typeMap[msg.type] || `[${msg.type}]`;
                                                    }

                                                    formattedMessages.push({
                                                        speaker,
                                                        content,
                                                        time: msg.time,
                                                        date: msg.date || ''
                                                    });
                                                });

                                                if (formattedMessages.length > 0) {
                                                    wechatOfflineChats.push({
                                                        chatId: chat.id,
                                                        chatName: chat.name,
                                                        chatType: isGroup ? 'group' : 'single',
                                                        members: isGroup && Array.isArray(chat.members)
                                                            ? chat.members.map(item => String(item || '').trim()).filter(Boolean)
                                                            : [],
                                                        aliases: !isGroup
                                                            ? [chat.name, linkedContact?.name, linkedContact?.remark]
                                                                .map(item => String(item || '').trim())
                                                                .filter(Boolean)
                                                            : [],
                                                        messages: formattedMessages
                                                    });
                                                }
                                            }
                                        }
                                    }
                                } catch (e) {
                                    console.error('❌ 读取微信数据失败:', e);
                                }
                            }

                            // 📱 注入手机消息块（🔥 修改：只要手机功能启用就注入）
                            if (wechatOfflineChats.length > 0 || isPhoneEnabled) {
                                const messages = eventData.chat;

                                if (messages && Array.isArray(messages)) {
                                    // 🔥 获取当前剧情时间
                                    let latestPhoneTime = '未知';
                                    let latestPhoneDate = '未知';
                                    let timeIsUncertain = false; // 标记：时间是否不确定（首次消息、无历史记录）

                                    const timeManager = window.VirtualPhone?.timeManager;
                                    if (timeManager) {
                                        try {
                                            const currentTime = timeManager.getCurrentStoryTime();
                                            // 如果返回的是默认时间或现实时间（无法确定剧情时间），标记为不确定
                                            if (currentTime.isDefault || currentTime.isReal) {
                                                timeIsUncertain = true;
                                                latestPhoneTime = '（请根据角色设定和故事背景自行确定当前时间）';
                                                latestPhoneDate = '（请根据角色设定和故事背景自行确定当前日期）';
                                            } else {
                                                latestPhoneTime = currentTime.time || '21:30';
                                                latestPhoneDate = currentTime.date || '2044年09月05日';
                                            }
                                        } catch (e) {
                                            latestPhoneTime = '21:30';
                                            latestPhoneDate = '2044年09月05日';
                                        }
                                    }

                                    // 🔥🔥🔥 核心修改：把所有手机内容合并成一条消息，避免与记忆插件冲突 🔥🔥🔥
                                    // SillyTavern 会合并相邻的 system 消息，所以我们主动合并，确保格式清晰

                                    // 将规则与聊天记录分离为多个变量
                                    let phoneRulesContent = '';
                                    let phoneHistoryContent = '';
                                    let phoneAppHistoryContent = '';
                                    let momentsHistoryContent = '';
                                    let honeyHistoryContent = '';
                                    let weiboHistoryContent = '';
                                    let mofoPromptContent = '';
                                    let diaryHistoryContent = '';
                                    let calendarReminderContent = '';
                                    let wangxiangTaskContent = '';
                                    let wangxiangOrderContent = '';
                                    let weiboInjectEnabled = false;

                                    // 🔥 确保 promptManager 已加载（修复懒加载导致的 null 问题）
                                    if (promptManager && !promptManager._loaded) {
                                        promptManager.ensureLoaded();
                                    }

                                    // 1️⃣ 添加手机核心提示词（如果启用）
                                    if (promptManager?.prompts?.core?.enabled) {
                                        try {
                                            const corePrompt = promptManager.getPromptForFeature('core');
                                            if (corePrompt) {
                                                phoneRulesContent += `【手机系统】\n${corePrompt}\n\n${userAliasNotice}`;
                                            }
                                        } catch (e) {
                                            console.warn('⚠️ [手机] 获取核心提示词失败');
                                        }
                                    }

                                    // 2️⃣ 添加微信线下模式提示词（如果启用且互通模式开启）
                                    const wechatOfflinePromptRaw = storage.get('offline-wechat-prompt-enabled');
                                    const includeWechatOfflinePrompt = wechatOfflinePromptRaw !== false && wechatOfflinePromptRaw !== 'false';
                                    if (isWechatInteropEnabled && includeWechatOfflinePrompt && promptManager?.getPromptForFeature) {
                                        try {
                                            let wechatPrompt = promptManager.getPromptForFeature('wechat', 'offline');
                                            if (wechatPrompt) {
                                                // 替换时间占位符
                                                const nextMinute = timeIsUncertain
                                                    ? latestPhoneTime
                                                    : calculateNextMinute(latestPhoneTime);

                                                // 🔥 获取微信好友和群聊名称列表
                                                let wechatContactsList = '';
                                                let wechatFriendsList = '';
                                                let wechatGroupsList = '';
                                                let wechatUserName = '未设置';
                                                let wechatWalletBalance = '未初始化';
                                                let personalImageTagInfo = '暂无';
                                                try {
                                                    let wechatDataParsed = null;
                                                    if (window.VirtualPhone?.wechatApp?.wechatData?.data) {
                                                        wechatDataParsed = window.VirtualPhone.wechatApp.wechatData.data;
                                                    } else if (window.VirtualPhone?.cachedWechatData?.data) {
                                                        wechatDataParsed = window.VirtualPhone.cachedWechatData.data;
                                                    } else {
                                                        const savedData = storage.get('wechat_data', false);
                                                        if (savedData) {
                                                            wechatDataParsed = typeof savedData === 'string' ? JSON.parse(savedData) : savedData;
                                                        }
                                                    }

                                                    if (wechatDataParsed) {
                                                        const savedWechatUserName = String(wechatDataParsed?.userInfo?.name || '').trim();
                                                        if (savedWechatUserName) wechatUserName = savedWechatUserName;
                                                        const runtimeWechatData = window.VirtualPhone?.wechatApp?.wechatData
                                                            || window.VirtualPhone?.cachedWechatData
                                                            || null;
                                                        const runtimeBalance = runtimeWechatData?.getWalletBalance?.();
                                                        const storedBalance = wechatDataParsed?.walletByChat?.__default__
                                                            ?? wechatDataParsed?.userInfo?.walletBalance;
                                                        const walletBalance = Number(runtimeBalance ?? storedBalance);
                                                        if ((runtimeBalance ?? storedBalance) !== null
                                                            && (runtimeBalance ?? storedBalance) !== undefined
                                                            && Number.isFinite(walletBalance)) {
                                                            wechatWalletBalance = `¥${walletBalance.toLocaleString('zh-CN', {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2
                                                            })}`;
                                                        }
                                                        const contactNames = [];
                                                        const personalImageRealNames = [];
                                                        const groupItems = [];
                                                        const hiddenOfflineContactIds = new Set(
                                                            (Array.isArray(wechatDataParsed?.userInfo?.offlinePromptHiddenContactIds)
                                                                ? wechatDataParsed.userInfo.offlinePromptHiddenContactIds
                                                                : [])
                                                                .map(id => String(id || '').trim())
                                                                .filter(Boolean)
                                                        );
                                                        const contacts = wechatDataParsed.contacts || [];
                                                        contacts.forEach(c => {
                                                            if (hiddenOfflineContactIds.has(String(c?.id || '').trim())) return;
                                                            const name = String(c?.remark || c?.nickname || c?.name || c?.realName || '').trim();
                                                            if (name) contactNames.push(c?.blocked ? `${name}（已拉黑）` : name);
                                                            const realName = String(c?.realName || '').replace(/[{}\r\n]/g, '').trim();
                                                            const hasFixedImageTags = String(c?.naiPromptTags || c?.imageTags || '')
                                                                .split(/[,，\n]+/)
                                                                .some(tag => tag.trim());
                                                            if (realName && hasFixedImageTags && !personalImageRealNames.includes(realName)) {
                                                                personalImageRealNames.push(realName);
                                                            }
                                                        });
                                                        const chats = wechatDataParsed.chats || [];
                                                        chats.forEach(chat => {
                                                            if (chat.type === 'group' && chat.name) {
                                                                const members = Array.isArray(chat.members)
                                                                    ? chat.members.map(item => String(item || '').trim()).filter(Boolean)
                                                                    : [];
                                                                groupItems.push(members.length > 0
                                                                    ? `${chat.name}（成员：${members.join('、')}）`
                                                                    : `${chat.name}（成员：暂无记录）`);
                                                            }
                                                        });
                                                        wechatFriendsList = contactNames.length > 0 ? contactNames.join('、') : '暂无好友';
                                                        wechatGroupsList = groupItems.length > 0 ? groupItems.join('；') : '暂无群聊';
                                                        const parts = [];
                                                        if (contactNames.length > 0) parts.push(`好友：${wechatFriendsList}`);
                                                        if (groupItems.length > 0) parts.push(`群聊：${wechatGroupsList}`);
                                                        wechatContactsList = parts.join('；') || '暂无联系人';
                                                        personalImageTagInfo = personalImageRealNames.length > 0 ? personalImageRealNames.join('\n') : '暂无';
                                                    } else {
                                                        wechatContactsList = '暂无联系人';
                                                        wechatFriendsList = '暂无好友';
                                                        wechatGroupsList = '暂无群聊';
                                                        personalImageTagInfo = '暂无';
                                                    }
                                                } catch (e) {
                                                    console.warn('⚠️ 获取微信联系人列表失败:', e);
                                                    wechatContactsList = '暂无联系人';
                                                    wechatFriendsList = '暂无好友';
                                                    wechatGroupsList = '暂无群聊';
                                                    personalImageTagInfo = '暂无';
                                                }

                                                wechatPrompt = wechatPrompt
                                                    .replace(/当前剧情时间/g, '当前手机时间')
                                                    .replace(/\{\{STORY_TIME\}\}/g, latestPhoneTime)
                                                    .replace(/\{\{STORY_DATE\}\}/g, latestPhoneDate)
                                                    .replace(/\{\{STORY_TIME\+1\}\}/g, nextMinute)
                                                    .replace(/\{\{wechatFriends\}\}/g, wechatFriendsList)
                                                    .replace(/\{\{wechatGroups\}\}/g, wechatGroupsList)
                                                    .replace(/\{\{wechatContacts\}\}/g, wechatContactsList)
                                                    .replace(/\{\{wechatUserName\}\}/g, wechatUserName)
                                                    .replace(/\{\{wechatWalletBalance\}\}/g, wechatWalletBalance)
                                                    .replace(/\{\{personalImageTagInfo\}\}/g, personalImageTagInfo);
                                                phoneRulesContent += `【微信线下模式】\n${wechatPrompt}\n\n`;
                                            }
                                        } catch (e) {
                                            console.warn('⚠️ [手机] 获取微信线下提示词失败');
                                        }
                                    }

                                    // 2.4️⃣ 朋友圈独立变量注入：仅使用动态保存的手机剧情时间
                                    try {
                                        const momentsInjectEnabled = isStorageToggleOn('offline-moments-history-enabled');
                                        const moments = Array.isArray(wechatDataForOfflineInjection?.moments)
                                            ? wechatDataForOfflineInjection.moments
                                            : [];
                                        if (isWechatInteropEnabled && momentsInjectEnabled && moments.length > 0) {
                                            const configuredLimit = Number.parseInt(storage?.get('wechat-moments-context-limit'), 10);
                                            const momentsLimit = Number.isFinite(configuredLimit)
                                                ? Math.max(1, Math.min(100, configuredLimit))
                                                : 30;
                                            const recentMoments = moments.slice(0, momentsLimit);
                                            const formatMomentTime = (moment) => {
                                                const date = String(moment?.date || '').trim();
                                                const time = String(moment?.time || '').trim();
                                                if (date && time) return `${date} ${time}`;
                                                return time || date || '手机时间未知';
                                            };
                                            const formatMomentImage = (moment, image, index) => {
                                                const imageState = Array.isArray(moment?.imageGenerationStates)
                                                    ? moment.imageGenerationStates[index]
                                                    : null;
                                                const description = String(imageState?.description || imageState?.prompt || '').trim();
                                                if (description) return `配图${index + 1}：${description}`;

                                                const raw = typeof image === 'string'
                                                    ? image.trim()
                                                    : String(image?.description || image?.prompt || '').trim();
                                                if (!raw || /^(?:\[(?:图片|视频)\])?(?:data:|blob:|https?:\/\/|\/backgrounds\/)/i.test(raw)) {
                                                    return `配图${index + 1}：已发布图片`;
                                                }
                                                return `配图${index + 1}：${raw}`;
                                            };
                                            const lines = [
                                                '【手机朋友圈已有动态】',
                                                '以下是手机中已经发布的朋友圈及其真实互动。每条动态彼此独立；评论和回复属于对应动态，不要将其误当成本轮新消息，也不要逐字重复生成。'
                                            ];

                                            recentMoments.forEach((moment, index) => {
                                                const authorName = String(moment?.name || '').trim() || '未知发布者';
                                                const text = String(moment?.text || '').trim();
                                                const images = Array.isArray(moment?.images) ? moment.images : [];
                                                const likeList = (Array.isArray(moment?.likeList) ? moment.likeList : [])
                                                    .map(name => String(name || '').trim())
                                                    .filter(Boolean);
                                                const comments = (Array.isArray(moment?.commentList) ? moment.commentList : [])
                                                    .map(comment => ({
                                                        name: String(comment?.name || '').trim(),
                                                        text: String(comment?.text || '').trim(),
                                                        replyTo: String(comment?.replyTo || '').trim()
                                                    }))
                                                    .filter(comment => comment.name && comment.text);

                                                lines.push('', `--- 朋友圈动态 ${index + 1} ---`);
                                                lines.push(`发布者：${authorName}`);
                                                lines.push(`发布时间：${formatMomentTime(moment)}`);
                                                lines.push(`正文：${text || (images.length > 0 ? '无文字，仅发布配图' : '无文字')}`);
                                                images.forEach((image, imageIndex) => lines.push(formatMomentImage(moment, image, imageIndex)));
                                                lines.push(`点赞：${likeList.length > 0 ? likeList.join('、') : '无'}`);
                                                if (comments.length > 0) {
                                                    lines.push('评论：');
                                                    comments.forEach((comment) => {
                                                        const replyText = comment.replyTo ? ` 回复 ${comment.replyTo}` : '';
                                                        lines.push(`- ${comment.name}${replyText}：${comment.text}`);
                                                    });
                                                } else {
                                                    lines.push('评论：无');
                                                }
                                            });
                                            momentsHistoryContent = lines.join('\n').trim();
                                        }
                                    } catch (e) {
                                        momentsHistoryContent = '';
                                        console.warn('⚠️ [手机] 注入朋友圈记录失败:', e);
                                    }

                                    // 2.5️⃣ 魔坊线下提示词注入（按条目勾选过滤）
                                    try {
                                        mofoPromptContent = await buildMofoOfflinePromptContent();
                                    } catch (e) {
                                        mofoPromptContent = '';
                                        console.warn('⚠️ [手机] 获取魔坊线下提示词失败');
                                    }

                                    // 2.6️⃣ 日记线下变量注入（隐藏日记不注入）
                                    try {
                                        const diaryInjectEnabledRaw = storage?.get('offline-diary-history-enabled');
                                        const diaryInjectEnabled = diaryInjectEnabledRaw === true || diaryInjectEnabledRaw === 'true' || diaryInjectEnabledRaw === 1;
                                        if (diaryInjectEnabled) {
                                            let diaryData = window.VirtualPhone?.diaryApp?.diaryData || null;
                                            if (!diaryData) {
                                                const diaryModule = await import('./apps/diary/diary-data.js?v=20261110-batch-notifications');
                                                diaryData = new diaryModule.DiaryData(storage);
                                            }
                                            diaryHistoryContent = diaryData?.buildOfflineInjectionContent?.() || '';
                                        } else {
                                            diaryHistoryContent = '';
                                        }
                                    } catch (e) {
                                        diaryHistoryContent = '';
                                        console.warn('⚠️ [手机] 注入日记记录失败:', e);
                                    }

                                    // 2.7️⃣ 日历全局提醒变量：只注入当天被闹钟标记的事项
                                    try {
                                        const dateMatch = String(latestPhoneDate || '').match(/(\d{1,6})[-\/年]\s*(\d{1,2})[-\/月]\s*(\d{1,2})\s*日?/);
                                        if (dateMatch) {
                                            const dateKey = [
                                                String(dateMatch[1]).padStart(4, '0'),
                                                String(Number.parseInt(dateMatch[2], 10)).padStart(2, '0'),
                                                String(Number.parseInt(dateMatch[3], 10)).padStart(2, '0')
                                            ].join('-');
                                            let calendarData = window.VirtualPhone?.calendarApp?.calendarData
                                                || window.VirtualPhone?._calendarReminderApp?.calendarData
                                                || null;
                                            if (!calendarData) {
                                                const calendarModule = await import('./apps/calendar/calendar-data.js?v=20260527-calendar-polish');
                                                calendarData = new calendarModule.CalendarData(storage);
                                            }
                                            const reminderMemos = calendarData?.getGlobalReminderItemsByDate?.(dateKey)
                                                || calendarData?.getGlobalReminderMemosByDate?.(dateKey)
                                                || [];
                                            if (reminderMemos.length > 0) {
                                                const lines = reminderMemos.map(memo => {
                                                    const timeText = String(memo?.time || '').trim();
                                                    const titleText = String(memo?.title || '').replace(/\s+/g, ' ').trim();
                                                    const typeText = memo?.isHoliday === true ? '节日：' : '';
                                                    return timeText ? `${timeText} ${typeText}${titleText}` : `${typeText}${titleText}`;
                                                }).filter(Boolean);
                                                if (lines.length > 0) {
                                                    calendarReminderContent = [
                                                        '【今日日历提醒】',
                                                        `当前日期：${latestPhoneDate}`,
                                                        '以下是用户在日历中标记为全局提醒、需要你注意的事项；未列出的日历事项只是给用户查看，不要主动提及。',
                                                        ...lines.map(line => `- ${line}`)
                                                    ].join('\n');
                                                }
                                            }
                                        }
                                    } catch (e) {
                                        calendarReminderContent = '';
                                        console.warn('⚠️ [手机] 注入日历全局提醒失败:', e);
                                    }

                                    // 万象当前任务变量：只在正文存在变量时注入已接取任务
                                    try {
                                        const hasWangxiangTaskMacro = messages.some(msg => {
                                            const content = msg?.content || msg?.mes || msg?.text || msg?.parts?.[0]?.text || '';
                                            return typeof content === 'string' && /\{\{\s*WANGXIANG_TASKS\s*\}\}/i.test(content);
                                        });
                                        if (hasWangxiangTaskMacro) {
                                            window.VirtualPhone?.wangxiangApp?._syncTaskDataScope?.();
                                            let managedTasks = window.VirtualPhone?.wangxiangApp?.getManagedTasks?.() || null;
                                            if (!Array.isArray(managedTasks)) {
                                                const saved = storage?.get('wangxiang_managed_tasks', null);
                                                const parsed = typeof saved === 'string' ? JSON.parse(saved) : saved;
                                                managedTasks = Array.isArray(parsed) ? parsed : [];
                                            }
                                            const wangxiangModule = await import(`./apps/wangxiang/wangxiang-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WANGXIANG_MODULE_REVISION}`);
                                            wangxiangTaskContent = wangxiangModule.buildWangxiangTaskInjectionContent(managedTasks);
                                        }
                                    } catch (e) {
                                        wangxiangTaskContent = '';
                                        console.warn('⚠️ [手机] 注入万象已接任务失败:', e);
                                    }

                                    // 万象配送订单变量：只注入已支付并处于配送中的订单
                                    try {
                                        const hasWangxiangOrderMacro = messages.some(msg => {
                                            const content = msg?.content || msg?.mes || msg?.text || msg?.parts?.[0]?.text || '';
                                            return typeof content === 'string' && /\{\{\s*WANGXIANG_ORDERS\s*\}\}/i.test(content);
                                        });
                                        if (hasWangxiangOrderMacro) {
                                            window.VirtualPhone?.wangxiangApp?._syncTaskDataScope?.();
                                            let orders = window.VirtualPhone?.wangxiangApp?.getMarketplaceOrders?.() || null;
                                            if (!Array.isArray(orders)) {
                                                const saved = storage?.get('wangxiang_marketplace_orders', null);
                                                const parsed = typeof saved === 'string' ? JSON.parse(saved) : saved;
                                                orders = Array.isArray(parsed) ? parsed : [];
                                            }
                                            const wangxiangModule = await import(`./apps/wangxiang/wangxiang-app.js?v=${ST_PHONE_VERSION}&r=${ST_PHONE_WANGXIANG_MODULE_REVISION}`);
                                            const currentUserName = String(SillyTavern?.getContext?.()?.name1 || '用户');
                                            wangxiangOrderContent = wangxiangModule.buildWangxiangOrderInjectionContent(orders, currentUserName);
                                        }
                                    } catch (e) {
                                        wangxiangOrderContent = '';
                                        console.warn('⚠️ [手机] 注入万象配送订单失败:', e);
                                    }

                                    // 2.9️⃣ 添加蜜语直播总结（用于线下正文延续蜜语主播关系）
                                    if (honeyOfflineSummaryByName.size > 0) {
                                        honeyHistoryContent += `【蜜语直播总结】\n`;
                                        honeyHistoryContent += `以下是蜜语主播直播间历史总结，会影响线下剧情中的关系背景和时间线；不要逐字复述。\n\n`;
                                        honeyOfflineSummaryByText.forEach(item => {
                                            const names = Array.isArray(item.names) && item.names.length > 0 ? item.names.join('、') : '蜜语主播';
                                            honeyHistoryContent += `━━━ ${names} 的蜜语直播总结 ━━━\n`;
                                            honeyHistoryContent += `${item.summary}\n\n`;
                                        });
                                    }

                                    // 3️⃣ 添加微信聊天记录（按会话窗口分组显示，含日期）
                                    if (isWechatInteropEnabled && wechatOfflineChats.length > 0) {
                                        phoneHistoryContent += `【手机微信已有消息】\n`;
                                        phoneHistoryContent += `以下是用户手机已经存在的微信消息记录。使用微信时，请严格遵守【微信线下模式】的全部规则，不得重复生成以下已经存在的历史微信消息记录。\n\n`;

                                        wechatOfflineChats.forEach(chatHistory => {
                                            phoneHistoryContent += `━━━ ${chatHistory.chatName} 的聊天记录 ━━━\n`;
                                            let lastDate = '';
                                            chatHistory.messages.forEach(msg => {
                                                if (msg.date && msg.date !== lastDate) {
                                                    phoneHistoryContent += `--- ${msg.date} ---\n`;
                                                    lastDate = msg.date;
                                                }
                                                phoneHistoryContent += `[${msg.time}] ${msg.speaker}: ${msg.content}\n`;
                                            });
                                            phoneHistoryContent += `\n`;
                                        });

                                        const normalizeWechatHistoryName = (value) => String(value || '')
                                            .trim()
                                            .replace(/\s+/g, '')
                                            .replace(/[（(][^（）()]*[）)]/g, '')
                                            .toLowerCase();
                                        const singleHistoryByName = new Map();
                                        wechatOfflineChats
                                            .filter(chat => chat?.chatType === 'single' && Array.isArray(chat.messages) && chat.messages.length > 0)
                                            .forEach(chat => {
                                                const aliases = Array.isArray(chat.aliases) && chat.aliases.length > 0 ? chat.aliases : [chat.chatName];
                                                aliases.forEach(alias => {
                                                    const key = normalizeWechatHistoryName(alias);
                                                    if (key && !singleHistoryByName.has(key)) singleHistoryByName.set(key, chat);
                                                });
                                            });

                                        const relatedLines = [];
                                        wechatOfflineChats
                                            .filter(chat => chat?.chatType === 'group' && Array.isArray(chat.members) && chat.members.length > 0)
                                            .forEach(groupChat => {
                                                const usedSingleIds = new Set();
                                                const relatedNames = [];
                                                groupChat.members.forEach(member => {
                                                    const singleChat = singleHistoryByName.get(normalizeWechatHistoryName(member));
                                                    if (!singleChat || usedSingleIds.has(singleChat.chatId)) return;
                                                    usedSingleIds.add(singleChat.chatId);
                                                    relatedNames.push(singleChat.chatName);
                                                });
                                                if (relatedNames.length > 0) {
                                                    relatedLines.push(`- ${groupChat.chatName}：可参考同名群成员单聊窗口 ${relatedNames.join('、')}`);
                                                }
                                            });

                                        if (relatedLines.length > 0) {
                                            phoneHistoryContent += `【群成员单聊参考索引】\n`;
                                            phoneHistoryContent += `上方【手机微信已有消息】已完整列出各窗口记录；以下只说明群聊可参考哪些同名成员单聊窗口，不要重复读取或复述同一段聊天。\n`;
                                            phoneHistoryContent += `${relatedLines.join('\n')}\n`;
                                        }
                                    }

                                    // 3.5️⃣ 添加通话 APP 记录（通话与短信共用 {{PHONE_APP_HISTORY}}）
                                    try {
                                        const callHistoryEnabledRaw = storage?.get('offline-phone-call-history-enabled');
                                        const callHistoryEnabled = callHistoryEnabledRaw === true || callHistoryEnabledRaw === 'true';

                                        if (callHistoryEnabled) {
                                            const phoneCallData = window.VirtualPhone?.phoneApp?.phoneCallData;
                                            const historyLimitRaw = parseInt(storage?.get('phone-call-limit'));
                                            const historyLimit = Math.max(1, Math.min(9999, Number.isFinite(historyLimitRaw) ? historyLimitRaw : 10));
                                            const userName = context?.name1 || '用户';
                                            let callHistory = [];
                                            let smsConversations = [];

                                            if (phoneCallData) {
                                                callHistory = phoneCallData.getCallHistory();
                                                smsConversations = phoneCallData.getSmsConversations();
                                            } else {
                                                const savedCallHistory = storage?.get('phone_call_history', null);
                                                if (savedCallHistory) {
                                                    callHistory = typeof savedCallHistory === 'string' ? JSON.parse(savedCallHistory) : savedCallHistory;
                                                }
                                                const savedSmsConversations = storage?.get('phone_call_sms_conversations', null);
                                                if (savedSmsConversations) {
                                                    smsConversations = typeof savedSmsConversations === 'string'
                                                        ? JSON.parse(savedSmsConversations)
                                                        : savedSmsConversations;
                                                }
                                            }

                                            if (Array.isArray(callHistory) && callHistory.length > 0) {
                                                const parseCallDateTimeToTs = (dateText, timeText) => {
                                                    const dateRaw = String(dateText || '').trim();
                                                    const timeRaw = String(timeText || '').trim().replace('：', ':');
                                                    if (!dateRaw || !timeRaw) return NaN;
                                                    const dateMatch = dateRaw.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
                                                    const timeMatch = timeRaw.match(/(\d{1,2}):(\d{2})/);
                                                    if (!dateMatch || !timeMatch) return NaN;
                                                    const year = Number(dateMatch[1]);
                                                    const month = Number(dateMatch[2]);
                                                    const day = Number(dateMatch[3]);
                                                    const hour = Number(timeMatch[1]);
                                                    const minute = Number(timeMatch[2]);
                                                    if (![year, month, day, hour, minute].every(Number.isFinite)) return NaN;
                                                    return new Date(year, month - 1, day, hour, minute).getTime();
                                                };
                                                const parseCallSortTs = (record, fallbackIndex) => {
                                                    const idTs = Number(record?.id || 0);
                                                    if (Number.isFinite(idTs) && idTs > 0) return idTs;
                                                    const fallbackTs = parseCallDateTimeToTs(record?.date, record?.time);
                                                    if (Number.isFinite(fallbackTs) && fallbackTs > 0) return fallbackTs;
                                                    return Number(fallbackIndex) || 0;
                                                };
                                                const answeredCalls = callHistory
                                                    .map((record, index) => ({ record, index, sortTs: parseCallSortTs(record, index) }))
                                                    .filter(item => item.record?.status === 'answered' && item.record?.transcript && item.record.transcript.length > 0)
                                                    .sort((a, b) => {
                                                        if (a.sortTs !== b.sortTs) return a.sortTs - b.sortTs;
                                                        return a.index - b.index;
                                                    })
                                                    .map(item => item.record);

                                                if (answeredCalls.length > 0) {
                                                    phoneAppHistoryContent += `【手机通话记录】\n`;
                                                    answeredCalls.forEach(record => {
                                                        const callerName = String(record?.caller || '未知联系人').trim();
                                                        const recentTranscript = record.transcript.slice(-historyLimit);
                                                        phoneAppHistoryContent += `━━━ 与 ${callerName} 的通话 ━━━\n`;
                                                        if (record.date || record.time) phoneAppHistoryContent += `${record.date || ''} ${record.time || ''}\n`;
                                                        recentTranscript.forEach(msg => {
                                                            const text = String(msg?.text || '').trim();
                                                            if (!text) return;
                                                            const speaker = msg.from === 'me' ? userName : callerName;
                                                            phoneAppHistoryContent += `${speaker}: ${text}\n`;
                                                        });
                                                        phoneAppHistoryContent += `\n`;
                                                    });
                                                }
                                            }

                                            if (Array.isArray(smsConversations) && smsConversations.length > 0) {
                                                const normalizedSmsConversations = smsConversations
                                                    .map((conversation, index) => {
                                                        const messages = Array.isArray(conversation?.messages)
                                                            ? conversation.messages.filter(message => String(message?.text || message?.content || '').trim())
                                                            : [];
                                                        const latestMessage = messages[messages.length - 1];
                                                        const sortTs = Number(conversation?.updatedAt || latestMessage?.createdAt || conversation?.createdAt || index);
                                                        return { conversation, messages, index, sortTs: Number.isFinite(sortTs) ? sortTs : index };
                                                    })
                                                    .filter(item => item.messages.length > 0)
                                                    .sort((a, b) => {
                                                        if (a.sortTs !== b.sortTs) return a.sortTs - b.sortTs;
                                                        return a.index - b.index;
                                                    });

                                                if (normalizedSmsConversations.length > 0) {
                                                    phoneAppHistoryContent += `【手机短信记录】\n`;
                                                    normalizedSmsConversations.forEach(({ conversation, messages: smsMessages }) => {
                                                        const contactName = String(conversation?.name || '未知联系人').trim();
                                                        phoneAppHistoryContent += `━━━ 与 ${contactName} 的短信 ━━━\n`;
                                                        let lastDate = '';
                                                        smsMessages.slice(-historyLimit).forEach(message => {
                                                            const date = String(message?.date || '').trim();
                                                            const weekday = String(message?.weekday || '').trim();
                                                            if (date && date !== lastDate) {
                                                                phoneAppHistoryContent += `--- ${date}${weekday ? ` ${weekday}` : ''} ---\n`;
                                                                lastDate = date;
                                                            }
                                                            const time = String(message?.time || '').trim();
                                                            const text = String(message?.text || message?.content || '').trim();
                                                            const isOutgoing = message?.direction === 'outgoing' || message?.from === 'me';
                                                            const speaker = isOutgoing ? userName : contactName;
                                                            phoneAppHistoryContent += `${time ? `[${time}] ` : ''}${speaker}: ${text}\n`;
                                                        });
                                                        phoneAppHistoryContent += `\n`;
                                                    });
                                                }
                                            }
                                        }
                                    } catch (e) {
                                        console.warn('⚠️ [手机] 注入通话 APP 记录失败:', e);
                                    }

                                    // 3.6️⃣ 添加微博记录（可选：支持变量 {{WEIBO_HISTORY}} 控制注入位置）
                                    try {
                                        const weiboInjectEnabledRaw = storage?.get('offline-weibo-history-enabled');
                                        weiboInjectEnabled = weiboInjectEnabledRaw === true || weiboInjectEnabledRaw === 'true' || weiboInjectEnabledRaw === 1;

                                        if (weiboInjectEnabled) {
                                            const weiboLimitRaw = parseInt(storage?.get('offline-weibo-history-limit'));
                                            const weiboLimit = Math.max(1, Math.min(50, Number.isFinite(weiboLimitRaw) ? weiboLimitRaw : 5));

                                            let userPostsList = [];
                                            let hotSearches = [];

                                            const weiboData = window.VirtualPhone?.weiboApp?.weiboData;
                                            const parseMaybeArray = (raw) => {
                                                if (!raw) return [];
                                                if (Array.isArray(raw)) return raw;
                                                if (typeof raw === 'string') {
                                                    try {
                                                        const parsed = JSON.parse(raw);
                                                        return Array.isArray(parsed) ? parsed : [];
                                                    } catch (e) {
                                                        return [];
                                                    }
                                                }
                                                return [];
                                            };

                                            if (weiboData) {
                                                // 精准读取专属的 UserPosts 池子
                                                userPostsList = parseMaybeArray(weiboData.getUserPosts?.());
                                                hotSearches = parseMaybeArray(weiboData.getHotSearches?.());
                                            } else {
                                                userPostsList = parseMaybeArray(storage?.get('weibo_user_posts'));
                                                hotSearches = parseMaybeArray(storage?.get('weibo_hot_searches'));
                                            }

                                            const cleanText = (text, maxLen = 220) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
                                            const formatWeiboMediaForOfflineContext = (rawMedia) => {
                                                const mediaText = String(rawMedia || '').replace(/\s+/g, ' ').trim();
                                                if (!mediaText) return '';

                                                const buildTaggedDesc = (type, desc) => {
                                                    const cleanDesc = cleanText(desc, 120);
                                                    return cleanDesc ? `[${type}](${cleanDesc})` : `[${type}](未提供描述)`;
                                                };

                                                // 支持格式：[图片]（描述）/[图片](描述)/[视频]（描述）/[视频](描述)
                                                const taggedWithDesc = mediaText.match(/^\[(图片|视频)\]\s*[（(]\s*([^)）]+?)\s*[)）]\s*$/);
                                                if (taggedWithDesc) {
                                                    const mediaType = taggedWithDesc[1];
                                                    const mediaDesc = cleanText(taggedWithDesc[2], 120);
                                                    if (/^(data:image\/|https?:\/\/|\/)/i.test(mediaDesc)) {
                                                        return `[${mediaType}](用户上传文件)`;
                                                    }
                                                    return buildTaggedDesc(mediaType, mediaDesc);
                                                }

                                                // 兼容异常格式：[图片]https://... / [视频]/path/to/file
                                                const taggedLoose = mediaText.match(/^\[(图片|视频)\]\s*(.+)\s*$/);
                                                if (taggedLoose) {
                                                    const mediaType = taggedLoose[1];
                                                    let looseDesc = String(taggedLoose[2] || '').trim();
                                                    // 清理重复前缀，避免出现 [图片][图片]https://... 这类脏数据
                                                    looseDesc = looseDesc.replace(/^(?:\[(?:图片|视频)\]\s*)+/, '').trim();
                                                    // 清理一层包裹括号
                                                    const wrapped = looseDesc.match(/^[（(]\s*([^)）]+?)\s*[)）]$/);
                                                    if (wrapped) looseDesc = String(wrapped[1] || '').trim();

                                                    if (/^(data:image\/|https?:\/\/|\/)/i.test(looseDesc)) {
                                                        return `[${mediaType}](用户上传文件)`;
                                                    }
                                                    return buildTaggedDesc(mediaType, looseDesc || '未提供描述');
                                                }

                                                // 兼容只有标签无描述（如 [图片]）
                                                const taggedOnly = mediaText.match(/^\[(图片|视频)\]\s*$/);
                                                if (taggedOnly) {
                                                    return `[${taggedOnly[1]}](未提供描述)`;
                                                }

                                                // URL/base64 等真实文件路径，给线下上下文做轻量提示，避免塞入长 URL 污染上下文
                                                if (/^(data:image\/|https?:\/\/|\/)/i.test(mediaText)) {
                                                    const looksLikeVideo = /\.(mp4|mov|webm|m4v)(?:[?#]|$)/i.test(mediaText);
                                                    return looksLikeVideo ? '[视频](用户上传文件)' : '[图片](用户上传文件)';
                                                }

                                                // 兜底：把纯文本当成图片描述
                                                const fallbackDesc = cleanText(mediaText.replace(/^\[|\]$/g, ''), 120);
                                                return fallbackDesc ? `[图片](${fallbackDesc})` : '';
                                            };
                                            const buildWeiboMediaSummary = (post) => {
                                                const medias = Array.isArray(post?.images) ? post.images : [];
                                                if (medias.length === 0) return '';

                                                const normalized = medias
                                                    .map(formatWeiboMediaForOfflineContext)
                                                    .filter(Boolean)
                                                    .slice(0, 9);
                                                return normalized.join(' ');
                                            };
                                            const userName = context?.name1 || '用户';
                                            
                                            // 🔥 核心逻辑：设置的限制数字仅用来截取最新的 N 条用户微博
                                            const userPosts = userPostsList.slice(0, weiboLimit);
                                            // 热搜不受限制，全量注入
                                            const hotTop = hotSearches;

                                            if (userPosts.length > 0 || hotTop.length > 0) {
                                                if (userPosts.length > 0) {
                                                    weiboHistoryContent += `【 微博用户已发动态】\n`;
                                                    userPosts.forEach((post, idx) => {
                                                        const blogger = cleanText(post.blogger || userName, 40);
                                                        const content = cleanText(post.content || '');
                                                        const mediaSummary = buildWeiboMediaSummary(post);
                                                        
                                                        // 🔥 解除限制：获取该条微博的所有评论，全量注入！
                                                        const comments = Array.isArray(post.commentList) ? post.commentList : [];

                                                        weiboHistoryContent += `--- 微博${idx + 1} ---\n`;
                                                        if (post.time) weiboHistoryContent += `时间: ${cleanText(post.time, 20)}\n`;
                                                        weiboHistoryContent += `博主: ${blogger}\n`;
                                                        weiboHistoryContent += `正文: ${content || '[空内容]'}\n`;
                                                        if (mediaSummary) {
                                                            weiboHistoryContent += `配图: ${mediaSummary}\n`;
                                                        }

                                                        if (comments.length > 0) {
                                                            weiboHistoryContent += `评论:\n`;
                                                            comments.forEach(c => {
                                                                const cName = cleanText(c?.name || '网友', 40);
                                                                const cText = cleanText(c?.text || '', 140);
                                                                if (!cText) return;
                                                                weiboHistoryContent += `- ${cName}: ${cText}\n`;
                                                            });
                                                        }
                                                        weiboHistoryContent += `\n`;
                                                    });
                                                }

                                                if (hotTop.length > 0) {
                                                    weiboHistoryContent += `【 微博最新热搜】\n`;
                                                    hotTop.forEach((item, idx) => {
                                                        const title = typeof item === 'string'
                                                            ? cleanText(item, 60)
                                                            : cleanText(item?.title || item?.name || item?.keyword || '', 60);
                                                        if (!title) return;
                                                        weiboHistoryContent += `${idx + 1}. ${title}\n`;
                                                    });
                                                    weiboHistoryContent += `\n`;
                                                }
                                            }
                                        }
                                    } catch (e) {
                                        console.warn('⚠️ [手机] 注入微博记录失败:', e);
                                    }

                                    // 🌟 辅助函数：深拷贝并保留多模态属性的切割器
                                    const cloneSplitMessage = (originalMsg, newText) => {
                                        // 深拷贝原消息，保留图片、扩展数据等所有原生属性
                                        const cloned = JSON.parse(JSON.stringify(originalMsg));
                                        
                                        // 覆盖文本字段
                                        if (cloned.content !== undefined) cloned.content = newText;
                                        if (cloned.mes !== undefined) cloned.mes = newText;
                                        if (cloned.text !== undefined) cloned.text = newText;
                                        
                                        // 针对 Gemini 的 parts 结构特殊处理，防止图片丢失
                                        if (Array.isArray(cloned.parts) && cloned.parts.length > 0) {
                                            // 假设文本总是在第一个 part
                                            if (cloned.parts[0].text !== undefined) {
                                                cloned.parts[0].text = newText;
                                            }
                                        }
                                        return cloned;
                                    };

                                    const findLastNormalUserMessageIndex = () => {
                                        for (let i = messages.length - 1; i >= 0; i--) {
                                            const msg = messages[i];
                                            const isUserMessage = msg?.role === 'user'
                                                || msg?.is_user === true
                                                || msg?.is_user === 'true';
                                            if (isUserMessage && !msg?.isPhoneMessage && !msg?.isMusicMessage) return i;
                                        }
                                        return -1;
                                    };

                                    const allowVariablelessFallback = !requirePhoneInjectionVariable;

                                    // 🔥 辅助函数：原地拆分注入 (Gaigai 终极防弹版)
                                    const injectIntoMessages = (targetVar, contentToInject, identifier, fallbackWhenMissing = allowVariablelessFallback) => {
                                        const normalizedVarName = String(targetVar || '').replace(/[{}]/g, '').trim();
                                        const spacedVarRegex = normalizedVarName
                                            ? new RegExp(`\\{\\{\\s*${normalizedVarName}\\s*\\}\\}`, 'i')
                                            : null;
                                        const stableMarker = getPhonePromptMarker(normalizedVarName);
                                        // 1. 如果没有内容要注入，执行安全清洗，把占位符彻底删掉
                                        if (!contentToInject) {
                                            for (let i = 0; i < messages.length; i++) {
                                                let msg = messages[i];
                                                let msgContent = msg.content || msg.mes || msg.text || (msg.parts && msg.parts[0] ? msg.parts[0].text : '') || '';
                                                const hasExact = typeof msgContent === 'string' && msgContent.includes(targetVar);
                                                const hasSpaced = typeof msgContent === 'string' && !!spacedVarRegex && spacedVarRegex.test(msgContent);
                                                const hasStableMarker = typeof msgContent === 'string' && msgContent.includes(stableMarker);
                                                if (hasExact || hasSpaced || hasStableMarker) {
                                                    let cleanedText = String(msgContent || '');
                                                    if (hasExact) cleanedText = cleanedText.split(targetVar).join('');
                                                    if (hasSpaced && spacedVarRegex) {
                                                        const spacedVarGlobalRegex = new RegExp(`\\{\\{\\s*${normalizedVarName}\\s*\\}\\}`, 'gi');
                                                        cleanedText = cleanedText.replace(spacedVarGlobalRegex, '');
                                                    }
                                                    if (hasStableMarker) cleanedText = cleanedText.split(stableMarker).join('');
                                                    cleanedText = cleanedText.trim();
                                                    if (!cleanedText) {
                                                        messages.splice(i, 1);
                                                        i--;
                                                        continue;
                                                    }
                                                    if (msg.content !== undefined) msg.content = cleanedText;
                                                    if (msg.mes !== undefined) msg.mes = cleanedText;
                                                    if (msg.text !== undefined) msg.text = cleanedText;
                                                    if (msg.parts && msg.parts[0] !== undefined) msg.parts[0].text = cleanedText;
                                                }
                                            }
                                            return;
                                        }

                                        // 2. 准备要插入的系统块
                                        const resolvedContentToInject = substitutePhoneInjectedMacros(contentToInject, getContext());
                                        const isGemini = messages.length > 0 && messages[0].parts !== undefined;
                                        const resolveInjectedSystemName = (id, text) => {
                                            if (id === 'weibo_system_history') return 'SYSTEM (微博)';
                                            if (id === 'phone_system_history') return 'SYSTEM (微信历史)';
                                            if (id === 'phone_app_system_history') return 'SYSTEM (通话APP记录)';
                                            if (id === 'moments_system_history') return 'SYSTEM (朋友圈记录)';
                                            if (id === 'honey_system_history') return 'SYSTEM (蜜语)';
                                            if (id === 'mofo_system_prompt') return 'SYSTEM (魔坊)';
                                            if (id === 'diary_system_history') return 'SYSTEM (日记)';
                                            if (id === 'calendar_system_reminder') return 'SYSTEM (日历)';
                                            if (id === 'wangxiang_active_tasks') return 'SYSTEM (万象已接任务)';
                                            if (id === 'phone_system_rules') {
                                                const source = String(text || '');
                                                const tags = [];
                                                if (source.includes('【🎵 音乐状态栏】') || source.includes('音乐状态栏')) tags.push('音乐');
                                                if (source.includes('【微博') || source.includes('微博')) tags.push('微博');
                                                if (source.includes('【微信线下模式】')) tags.push('微信线下');
                                                return tags.length > 0 ? `SYSTEM (${Array.from(new Set(tags)).join('+')})` : 'SYSTEM (手机规则)';
                                            }
                                            return 'SYSTEM (系统)';
                                        };
                                        const msgObj = {
                                            role: isGemini ? 'user' : 'system', // Gemini不允许塞system
                                            content: resolvedContentToInject,
                                            isPhoneMessage: true,
                                            identifier: identifier,
                                            name: resolveInjectedSystemName(identifier, resolvedContentToInject)
                                        };
                                        if (isGemini) msgObj.parts = [{ text: resolvedContentToInject }];

                                        // 3. 开始遍历并原地切割注入
                                        let replaced = false;
                                        for (let i = 0; i < messages.length; i++) {
                                            let msg = messages[i];
                                            let msgContent = msg.content || msg.mes || msg.text || (msg.parts && msg.parts[0] ? msg.parts[0].text : '') || '';

                                            if (typeof msgContent === 'string') {
                                                let varIndex = msgContent.indexOf(targetVar);
                                                let varLen = targetVar.length;
                                                if (varIndex < 0 && spacedVarRegex) {
                                                    const match = msgContent.match(spacedVarRegex);
                                                    if (match && typeof match.index === 'number') {
                                                        varIndex = match.index;
                                                        varLen = match[0].length;
                                                    }
                                                }
                                                const markerIndex = msgContent.indexOf(stableMarker);
                                                if (markerIndex >= 0 && (varIndex < 0 || markerIndex < varIndex)) {
                                                    varIndex = markerIndex;
                                                    varLen = stableMarker.length;
                                                }
                                                if (varIndex < 0) continue;

                                                const preText = msgContent.substring(0, varIndex).trim();
                                                const postText = msgContent.substring(varIndex + varLen).trim();

                                                const newMessages = [];
                                                
                                                // 压入前半段（保留所有原生属性）
                                                if (preText) newMessages.push(cloneSplitMessage(msg, preText));
                                                // 压入手机系统块
                                                newMessages.push(msgObj);
                                                // 压入后半段
                                                if (postText) newMessages.push(cloneSplitMessage(msg, postText));

                                                // 🌟 神之一手：原地替换，数组长度自动扩容
                                                messages.splice(i, 1, ...newMessages);
                                                replaced = true;
                                                break; // 替换完成，立刻跳出循环
                                            }
                                        }

                                        // 4. 兼容旧行为：允许缺失变量兜底时，插入到最后一条 user 消息之前
                                        if (!replaced && fallbackWhenMissing) {
                                            let insertPos = messages.length;
                                            for (let i = messages.length - 1; i >= 0; i--) {
                                                if (messages[i].role === 'user') {
                                                    insertPos = i;
                                                    break;
                                                }
                                            }
                                            messages.splice(insertPos, 0, msgObj);
                                        }
                                    };

                                    // 🔥 分别注入规则和历史记录
                                    injectIntoMessages('{{PHONE_PROMPT}}', phoneRulesContent, 'phone_system_rules');
                                    injectIntoMessages('{{MOMENTS_HISTORY}}', momentsHistoryContent, 'moments_system_history');
                                    injectIntoMessages('{{PHONE_HISTORY}}', phoneHistoryContent, 'phone_system_history');
                                    injectIntoMessages('{{PHONE_APP_HISTORY}}', phoneAppHistoryContent, 'phone_app_system_history');
                                    injectIntoMessages('{{HONEY_HISTORY}}', honeyHistoryContent, 'honey_system_history');
                                    if (weiboInjectEnabled) {
                                        injectIntoMessages('{{WEIBO_HISTORY}}', weiboHistoryContent, 'weibo_system_history');
                                    }
                                    injectIntoMessages('{{MOFO_PROMPT}}', mofoPromptContent, 'mofo_system_prompt');
                                    injectIntoMessages('{{DIARY_HISTORY}}', diaryHistoryContent, 'diary_system_history');
                                    injectIntoMessages('{{CALENDAR_REMINDER}}', calendarReminderContent, 'calendar_system_reminder');
                                    injectIntoMessages('{{WANGXIANG_TASKS}}', wangxiangTaskContent, 'wangxiang_active_tasks', false);
                                    injectIntoMessages('{{WANGXIANG_ORDERS}}', wangxiangOrderContent, 'wangxiang_shipping_orders', false);

                                    // ============================
                                    // 🎵 {{MUSIC_PROMPT}} 独立注入
                                    // ============================
                                    let musicContent = '';
                                    // 🔥 新增判断：读取当前是否开启了悬浮窗
                                    let isMusicFloatingEnabled = false;
                                    if (storage) {
                                        const val = storage.get('music_show_floating');
                                        isMusicFloatingEnabled = (val === true || val === 'true' || val === 1);
                                    }

                                    // 🔥 修改判断：必须同时满足“提示词开关打开” AND “悬浮窗已开启”
                                    if (isMusicFloatingEnabled && promptManager?.isEnabled('music', 'recommend')) {
                                        const musicPrompt = promptManager.getPromptForFeature('music', 'recommend');
                                        if (musicPrompt) {
                                            musicContent = `【🎵 音乐状态栏】\n${musicPrompt}\n`;
                                        }
                                    }

                                    if (musicContent) {
                                        const isGemini = messages.length > 0 && messages[0].parts !== undefined;
                                        const musicMessage = {
                                            role: isGemini ? 'user' : 'system',
                                            content: musicContent,
                                            parts: isGemini ? [{ text: musicContent }] : undefined,
                                            isMusicMessage: true,
                                            identifier: 'music_system',
                                            name: 'SYSTEM (音乐)'
                                        };

                                        let musicReplaced = false;
                                        const MUSIC_VAR = '{{MUSIC_PROMPT}}';
                                        const MUSIC_VAR_SPACED_REGEX = /\{\{\s*MUSIC_PROMPT\s*\}\}/i;

                                        // 1️⃣ 扫描上下文，寻找 {{MUSIC_PROMPT}} 变量，执行"原地拆分注入"
                                        for (let i = 0; i < messages.length; i++) {
                                                let msgContent = messages[i].content || messages[i].mes || messages[i].text || (messages[i].parts && messages[i].parts[0] ? messages[i].parts[0].text : '') || '';

                                            if (typeof msgContent === 'string') {
                                                let varIndex = msgContent.indexOf(MUSIC_VAR);
                                                let varLen = MUSIC_VAR.length;
                                                if (varIndex < 0) {
                                                    const match = msgContent.match(MUSIC_VAR_SPACED_REGEX);
                                                    if (match && typeof match.index === 'number') {
                                                        varIndex = match.index;
                                                        varLen = match[0].length;
                                                    }
                                                }
                                                if (varIndex < 0) continue;

                                                const preText = msgContent.substring(0, varIndex).trim();
                                                const postText = msgContent.substring(varIndex + varLen).trim();

                                                const newMessages = [];
                                                const originalMsg = messages[i];

                                                if (preText) {
                                                    newMessages.push({
                                                        role: originalMsg.role,
                                                        content: preText,
                                                        parts: isGemini ? [{ text: preText }] : undefined,
                                                        name: originalMsg.name
                                                    });
                                                }

                                                newMessages.push(musicMessage);

                                                if (postText) {
                                                    newMessages.push({
                                                        role: originalMsg.role,
                                                        content: postText,
                                                        parts: isGemini ? [{ text: postText }] : undefined,
                                                        name: originalMsg.name
                                                    });
                                                }

                                                messages.splice(i, 1, ...newMessages);
                                                musicReplaced = true;
                                                break;
                                            }
                                        }

                                        // 2️⃣ 兼容旧行为：允许缺失变量兜底时，插入到最后一条 user 消息之前
                                        if (!musicReplaced && allowVariablelessFallback) {
                                            let insertPos = messages.length;
                                            for (let i = messages.length - 1; i >= 0; i--) {
                                                if (messages[i].role === 'user') {
                                                    insertPos = i;
                                                    break;
                                                }
                                            }
                                            messages.splice(insertPos, 0, musicMessage);
                                        }
                                    }

                                    const appendPhoneTimeAnchorToLastUserMessage = () => {
                                        try {
                                            const tm = window.VirtualPhone?.timeManager;
                                            if (!tm || typeof tm.getPhoneLastMessageTime !== 'function' || typeof tm.extractTimeFromChat !== 'function') return;

                                            const storyTime = tm.extractTimeFromChat(context);
                                            const parseDateTimeToTs = (dateText, timeText) => {
                                                const dateRaw = String(dateText || '').trim();
                                                const timeRaw = String(timeText || '').trim().replace('：', ':');
                                                if (!dateRaw || !timeRaw) return NaN;
                                                const dateMatch = dateRaw.match(/(\d{1,6})[-\/年]\s*(\d{1,2})[-\/月]\s*(\d{1,2})\s*日?/);
                                                const timeMatch = timeRaw.match(/(\d{1,2})[:：](\d{2})/);
                                                if (!dateMatch || !timeMatch) return NaN;
                                                return new Date(
                                                    Number(dateMatch[1]),
                                                    Number(dateMatch[2]) - 1,
                                                    Number(dateMatch[3]),
                                                    Number(timeMatch[1]),
                                                    Number(timeMatch[2])
                                                ).getTime();
                                            };
                                            const getPhoneTimeFromOfflineChats = () => {
                                                let latest = null;
                                                (Array.isArray(wechatOfflineChats) ? wechatOfflineChats : []).forEach(chat => {
                                                    (Array.isArray(chat?.messages) ? chat.messages : []).forEach(msg => {
                                                        const ts = parseDateTimeToTs(msg?.date, msg?.time);
                                                        if (!Number.isFinite(ts)) return;
                                                        if (!latest || ts > latest.timestamp) {
                                                            latest = {
                                                                date: String(msg.date || '').trim(),
                                                                time: String(msg.time || '').trim().replace('：', ':'),
                                                                timestamp: ts
                                                            };
                                                        }
                                                    });
                                                });
                                                return latest;
                                            };
                                            const phoneTime = tm.getPhoneLastMessageTime() || getPhoneTimeFromOfflineChats();
                                            if (!storyTime?.date || !storyTime?.time || !phoneTime?.date || !phoneTime?.time) return;

                                            const storyTs = Number(storyTime.timestamp || tm.parseTimeToTimestamp?.(storyTime));
                                            const phoneTs = Number(phoneTime.timestamp || tm.parseTimeToTimestamp?.(phoneTime));
                                            if (!Number.isFinite(storyTs) || !Number.isFinite(phoneTs) || phoneTs <= storyTs) return;

                                            const formatTimeAnchor = (value) => {
                                                const date = String(value?.date || '').trim();
                                                const weekday = String(value?.weekday || '').trim();
                                                const time = String(value?.time || '').trim();
                                                return [date, weekday, time].filter(Boolean).join(' ');
                                            };
                                            const anchorBlock = [
                                                '<时间提示>',
                                                '【手机时间锚点】',
                                                `手机最晚时间：${formatTimeAnchor(phoneTime)}`,
                                                `正文剧情最晚时间：${formatTimeAnchor(storyTime)}`,
                                                '【时间处理规则】',
                                                '1. 基准锚点：当前主时间线与剧情应该衔接【手机最晚时间】为最新起点，严禁倒退回旧正文时间及剧情。',
                                                '2. 剧情推进（按以下优先级判定）：',
                                                '   - 显式指定：如用户本轮给出了明确日期/时刻，直接采用该时间。',
                                                '   - 相对推进：如用户包含“稍后/次日/几天后”等时移词，以手机时间为起点向后顺延。',
                                                '   - 默认接续：用户无时移描述，必须紧接手机时间发生之后继续剧情。',
                                                '</时间提示>'
                                            ].join('\n');
                                            const anchorRegex = /\n*\s*(?:<时间提示>[\s\S]*?<\/时间提示>|【手机时间锚点】[\s\S]*?(?=\n{2,}|$))/g;

                                            const targetIndex = findLastNormalUserMessageIndex();
                                            if (targetIndex < 0) return;

                                            {
                                                const msg = messages[targetIndex];
                                                const isUserMessage = msg?.role === 'user'
                                                    || msg?.is_user === true
                                                    || msg?.is_user === 'true';
                                                if (!isUserMessage && (msg?.isPhoneMessage || msg?.isMusicMessage)) return;

                                                let content = msg.content ?? msg.mes ?? msg.text ?? (Array.isArray(msg.parts) && msg.parts[0] ? msg.parts[0].text : '');
                                                if (typeof content !== 'string') content = String(content ?? '');
                                                const cleaned = content.replace(anchorRegex, '').trimEnd();
                                                const nextContent = `${cleaned}\n\n${anchorBlock}`.trim();
                                                messages[targetIndex] = cloneSplitMessage(msg, nextContent);
                                            }
                                        } catch (e) {
                                            console.warn('⚠️ [手机] 追加手机时间锚点失败:', e);
                                        }
                                    };
                                    if (requestHasPhoneMacro || allowVariablelessFallback) {
                                        appendPhoneTimeAnchorToLastUserMessage();
                                    }

                                    const appendWechatOnlineToOfflineHintAsTailUserMessage = () => {
                                        try {
                                            const pending = getWechatOnlineToOfflineTransferPending();
                                            if (!pending?.active) return;

                                            const createdAt = Number(pending.createdAt || 0);
                                            if (createdAt && Date.now() - createdAt > 2 * 60 * 1000) {
                                                clearWechatOnlineToOfflineTransferPending();
                                                return;
                                            }

                                            const hintBlock = '<线上转下线>注意：这是微信线上剧情触发的线下剧情。请把微信最后几条消息视为刚刚发生的前置事实，必须衔接线上微信后的剧情、角色位置和角色线下见面状态；如果微信中已经出现“我进来了”“到了”“开门了”“见到你了”等内容，线下剧情必须承认角色已经抵达/进入/见面。严禁将角色重新写成仍在别处、尚未到达、未见面，或跳过微信里已经发生的动作。</线上转下线>';
                                            const hintRegex = /\n*\s*<线上转下线>[\s\S]*?<\/线上转下线>/g;
                                            for (let i = messages.length - 1; i >= 0; i--) {
                                                const msg = messages[i];
                                                let content = msg.content ?? msg.mes ?? msg.text ?? (Array.isArray(msg.parts) && msg.parts[0] ? msg.parts[0].text : '');
                                                if (typeof content !== 'string') content = String(content ?? '');
                                                hintRegex.lastIndex = 0;
                                                if (!hintRegex.test(content)) continue;
                                                hintRegex.lastIndex = 0;
                                                const cleaned = content.replace(hintRegex, '').trim();
                                                if (!cleaned && msg?.identifier === 'wechat_online_to_offline_hint') {
                                                    messages.splice(i, 1);
                                                    continue;
                                                }
                                                if (msg.content !== undefined) msg.content = cleaned;
                                                if (msg.mes !== undefined) msg.mes = cleaned;
                                                if (msg.text !== undefined) msg.text = cleaned;
                                                if (Array.isArray(msg.parts) && msg.parts[0]?.text !== undefined) msg.parts[0].text = cleaned;
                                            }

                                            const isGemini = messages.length > 0 && messages[0]?.parts !== undefined;
                                            messages.push({
                                                role: 'user',
                                                content: hintBlock,
                                                parts: isGemini ? [{ text: hintBlock }] : undefined,
                                                name: 'SYSTEM (微信线上转线下)',
                                                isPhoneMessage: true,
                                                identifier: 'wechat_online_to_offline_hint'
                                            });
                                        } catch (e) {
                                            console.warn('⚠️ [手机] 追加线上转下线提示失败:', e);
                                        }
                                    };
                                    appendWechatOnlineToOfflineHintAsTailUserMessage();

                                    // ========================================
                                    // 🔥 终极防线：无条件清洗发送给大模型的数据上下文
                                    // ========================================
                                    messages.forEach(msg => {
                                        let c = msg.content || msg.mes || msg.text || (msg.parts && msg.parts[0] ? msg.parts[0].text : '') || '';
                                        if (typeof c === 'string') {
                                            let modified = false;

                                            // 1. 清洗占位符变量残骸
                                            const TARGET_VAR = '{{PHONE_PROMPT}}';
                                            const HISTORY_VAR = '{{PHONE_HISTORY}}';
                                            const PHONE_APP_HISTORY_VAR = '{{PHONE_APP_HISTORY}}';
                                            const HONEY_VAR = '{{HONEY_HISTORY}}';
                                            const WEIBO_VAR = '{{WEIBO_HISTORY}}';
                                            const MUSIC_VAR = '{{MUSIC_PROMPT}}';
                                            const MOFO_VAR = '{{MOFO_PROMPT}}';
                                            const DIARY_VAR = '{{DIARY_HISTORY}}';
                                            const CALENDAR_VAR = '{{CALENDAR_REMINDER}}';
                                            const WANGXIANG_VAR = '{{WANGXIANG_TASKS}}';
                                            const WANGXIANG_ORDERS_VAR = '{{WANGXIANG_ORDERS}}';
                                            const PHONE_PROMPT_SPACED_REGEX = /\{\{\s*PHONE_PROMPT\s*\}\}/gi;
                                            const PHONE_HISTORY_SPACED_REGEX = /\{\{\s*PHONE_HISTORY\s*\}\}/gi;
                                            const PHONE_APP_HISTORY_SPACED_REGEX = /\{\{\s*PHONE_APP_HISTORY\s*\}\}/gi;
                                            const HONEY_HISTORY_SPACED_REGEX = /\{\{\s*HONEY_HISTORY\s*\}\}/gi;
                                            const WEIBO_HISTORY_SPACED_REGEX = /\{\{\s*WEIBO_HISTORY\s*\}\}/gi;
                                            const MUSIC_PROMPT_SPACED_REGEX = /\{\{\s*MUSIC_PROMPT\s*\}\}/gi;
                                            const MOFO_PROMPT_SPACED_REGEX = /\{\{\s*MOFO_PROMPT\s*\}\}/gi;
                                            const DIARY_HISTORY_SPACED_REGEX = /\{\{\s*DIARY_HISTORY\s*\}\}/gi;
                                            const CALENDAR_REMINDER_SPACED_REGEX = /\{\{\s*CALENDAR_REMINDER\s*\}\}/gi;
                                            const WANGXIANG_TASKS_SPACED_REGEX = /\{\{\s*WANGXIANG_TASKS\s*\}\}/gi;
                                            const WANGXIANG_ORDERS_SPACED_REGEX = /\{\{\s*WANGXIANG_ORDERS\s*\}\}/gi;
                                            if (c.includes(TARGET_VAR)) {
                                                c = c.split(TARGET_VAR).join('');
                                                modified = true;
                                            }
                                            if (PHONE_PROMPT_SPACED_REGEX.test(c)) {
                                                c = c.replace(PHONE_PROMPT_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(HISTORY_VAR)) {
                                                c = c.split(HISTORY_VAR).join('');
                                                modified = true;
                                            }
                                            if (PHONE_HISTORY_SPACED_REGEX.test(c)) {
                                                c = c.replace(PHONE_HISTORY_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(PHONE_APP_HISTORY_VAR)) {
                                                c = c.split(PHONE_APP_HISTORY_VAR).join('');
                                                modified = true;
                                            }
                                            if (PHONE_APP_HISTORY_SPACED_REGEX.test(c)) {
                                                c = c.replace(PHONE_APP_HISTORY_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(HONEY_VAR)) {
                                                c = c.split(HONEY_VAR).join('');
                                                modified = true;
                                            }
                                            if (HONEY_HISTORY_SPACED_REGEX.test(c)) {
                                                c = c.replace(HONEY_HISTORY_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(WEIBO_VAR)) {
                                                c = c.split(WEIBO_VAR).join('');
                                                modified = true;
                                            }
                                            if (WEIBO_HISTORY_SPACED_REGEX.test(c)) {
                                                c = c.replace(WEIBO_HISTORY_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(MUSIC_VAR)) {
                                                c = c.split(MUSIC_VAR).join('');
                                                modified = true;
                                            }
                                            if (MUSIC_PROMPT_SPACED_REGEX.test(c)) {
                                                c = c.replace(MUSIC_PROMPT_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(MOFO_VAR)) {
                                                c = c.split(MOFO_VAR).join('');
                                                modified = true;
                                            }
                                            if (MOFO_PROMPT_SPACED_REGEX.test(c)) {
                                                c = c.replace(MOFO_PROMPT_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(DIARY_VAR)) {
                                                c = c.split(DIARY_VAR).join('');
                                                modified = true;
                                            }
                                            if (DIARY_HISTORY_SPACED_REGEX.test(c)) {
                                                c = c.replace(DIARY_HISTORY_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(CALENDAR_VAR)) {
                                                c = c.split(CALENDAR_VAR).join('');
                                                modified = true;
                                            }
                                            if (CALENDAR_REMINDER_SPACED_REGEX.test(c)) {
                                                c = c.replace(CALENDAR_REMINDER_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(WANGXIANG_VAR)) {
                                                c = c.split(WANGXIANG_VAR).join('');
                                                modified = true;
                                            }
                                            if (WANGXIANG_TASKS_SPACED_REGEX.test(c)) {
                                                c = c.replace(WANGXIANG_TASKS_SPACED_REGEX, '');
                                                modified = true;
                                            }
                                            if (c.includes(WANGXIANG_ORDERS_VAR)) {
                                                c = c.split(WANGXIANG_ORDERS_VAR).join('');
                                                modified = true;
                                            }
                                            if (WANGXIANG_ORDERS_SPACED_REGEX.test(c)) {
                                                c = c.replace(WANGXIANG_ORDERS_SPACED_REGEX, '');
                                                modified = true;
                                            }

                                            // TT 2.3 注册宏后会把原始变量转换成稳定标记，这里一并清理未消费残骸。
                                            const placeholderCleanup = stripPhonePromptPlaceholders(c);
                                            if (placeholderCleanup.changed) {
                                                c = placeholderCleanup.text;
                                                modified = true;
                                            }

                                            // 2. 抹除隐秘标签 (仅限 assistant 角色)
                                            if (msg.role === 'assistant') {
                                                // 统一清洗 Phone, Music 标签。
                                                // Wechat 标签不再由插件清洗，交给酒馆正则控制。
                                                const tagsToClean = ['phone', 'music'];
                                                tagsToClean.forEach(tag => {
                                                    const rx = new RegExp(`(?:\\\`\\\`\\\`[\\w]*\\n)?<${tag}>[\\s\\S]*?<\\/${tag}>(?:\\n\\\`\\\`\\\`)?`, 'gi');
                                                    const cleaned = c.replace(rx, '').trim();
                                                    if (cleaned !== c) {
                                                        c = cleaned;
                                                        modified = true;
                                                    }
                                                });

                                                // 清洗电话来电标记
                                                const phoneCallRx = /\[手机来电通话\][^\n]*/gi;
                                                if (phoneCallRx.test(c)) {
                                                    c = c.replace(phoneCallRx, '').trim();
                                                    modified = true;
                                                }
                                            }

                                            if (modified) {
                                                if (msg.content !== undefined) msg.content = c;
                                                if (msg.mes !== undefined) msg.mes = c;
                                                if (msg.text !== undefined) msg.text = c;
                                                if (msg.parts && msg.parts[0] !== undefined) msg.parts[0].text = c;
                                            }
                                        }
                                    });

                                }  // 结束 if (messages && Array.isArray(messages))
                            }      // 结束 if (wechatOfflineChats.length > 0 || settings.enabled)

                        } catch (e) {
                            // 🔥 第三层防线：错误处理 - 只打印日志，不中断酒馆进程
                            console.error('❌ [手机插件] 注入逻辑异常 (已拦截):', e.message);
                            console.error('📍 [手机插件] 错误堆栈:', e.stack);
                            forceFallbackCleanup(eventData.chat); // 哪怕代码崩溃了，也必须把占位符擦掉！
                            // 不抛出异常，避免影响酒馆主流程
                        }
                }; // 结束 phonePromptHandler 定义

                // 官方事件是主注入链；旧 filter 只作为兼容入口。小手机必须先于会克隆 chat
                // 的扩展执行，否则后续注入会落在非酒馆最终发送的数组上。
                const eventTypes = context.eventTypes || context.event_types || window.eventTypes || window.event_types || {};
                let phonePromptBridgeRegistered = false;

                if (eventTypes.CHAT_COMPLETION_PROMPT_READY && context.eventSource) {
                    const phonePromptReadyListener = (eventData) => runPhonePromptHandler(eventData, 'prompt_ready_event');
                    if (typeof context.eventSource.makeFirst === 'function') {
                        context.eventSource.makeFirst(eventTypes.CHAT_COMPLETION_PROMPT_READY, phonePromptReadyListener);
                        phonePromptBridgeRegistered = true;
                    } else if (typeof context.eventSource.on === 'function') {
                        context.eventSource.on(eventTypes.CHAT_COMPLETION_PROMPT_READY, phonePromptReadyListener);
                        phonePromptBridgeRegistered = true;
                    }
                }

                if (window.hooks && typeof window.hooks.addFilter === 'function') {
                    window.hooks.addFilter('chat_completion_prompt_ready', async (chat) => {
                        const eventData = { chat, prompt: [] };
                        await runPhonePromptHandler(eventData, 'prompt_ready_filter');
                        return eventData.chat;
                    });
                    phonePromptBridgeRegistered = true;
                }

                if (!phonePromptBridgeRegistered) {
                    console.warn('⚠️ [手机插件] 未找到可用的 prompt-ready 注入入口');
                }

            } else {
                console.warn('⚠️ 无法访问 context 或 eventSource');
            }

            // ========================================================================
            // 🚀 终极杀手锏：全局 Fetch 拦截器 (完美解决点“发送”过快导致漏变量的 Bug)
            // ========================================================================
            if (!window._stPhoneFetchPatched) {
                window._stPhoneFetchPatched = true;
                const ogFetch = window.fetch;
                window.fetch = async function (url, options) {
                    const isPhoneInternalApiRequest = (() => {
                        if (options?.stPhoneInternalApi === true) return true;
                        const headers = options?.headers;
                        if (!headers) return false;
                        if (typeof Headers !== 'undefined' && headers instanceof Headers) {
                            return headers.get('X-ST-Phone-Internal-API') === '1';
                        }
                        if (Array.isArray(headers)) {
                            return headers.some(([key, value]) => String(key || '').toLowerCase() === 'x-st-phone-internal-api' && String(value) === '1');
                        }
                        if (typeof headers === 'object') {
                            return Object.entries(headers).some(([key, value]) => String(key || '').toLowerCase() === 'x-st-phone-internal-api' && String(value) === '1');
                        }
                        return false;
                    })();
                    const isTextGeneration = (
                        !isPhoneInternalApiRequest &&
                        typeof url === 'string' &&
                        (url.includes('/api/backends/chat-completions/generate') ||
                         url.includes('/v1/chat/completions') ||
                         (url.includes('/generate') && !url.includes('/api/sd/') && !url.includes('/api/tts/') && !url.includes('/api/images/')))
                    );

                    // 拦截正文生成请求
                    if (isTextGeneration && options && options.body && typeof options.body === 'string') {
                        try {
                            let bodyObj = JSON.parse(options.body);
                            let targetArray = null;

                            // 兼容各大模型的数据结构
                            if (Array.isArray(bodyObj.messages)) targetArray = bodyObj.messages;
                            else if (Array.isArray(bodyObj.prompt)) targetArray = bodyObj.prompt;
                            else if (Array.isArray(bodyObj.contents)) targetArray = bodyObj.contents;

                            if (targetArray) {
                                // 🌟 1. 核心防御：连同外层 bodyObj 一起检查，防止变量被移动端或 Claude 抽离到 system 字段
                                const hasMacros = JSON.stringify(bodyObj).match(PHONE_REQUEST_MACRO_PATTERN);
                                const hasWechatOnlineToOfflinePending = !!getWechatOnlineToOfflineTransferPending();

                                if (hasMacros || hasWechatOnlineToOfflinePending) {
                                    if (hasMacros) {
                                        console.info('📱 [手机插件] prompt_ready 后仍有手机变量，正在执行发送前最终注入。');
                                    }
                                    
                                    let safeEvent = { chat: targetArray, prompt: [] };
                                    
                                    // 🔥 移动端/Claude 绝杀：如果变量被抽到了 system 字段，强行把它塞回头部当做临时消息
                                    let hasSystemField = typeof bodyObj.system === 'string';
                                    if (hasSystemField) {
                                        safeEvent.chat.unshift({ role: 'system', content: bodyObj.system, isTempSystem: true });
                                    }

                                    // 强行在发包前，调用注入函数再跑一遍！
                                    await runPhonePromptHandler(safeEvent, 'fetch_final');
                                    
                                    // 🔥 处理完毕后，完美缝合：把刚刚塞进去的、以及插件新注入的系统块，全部抽出来重新拼接回 system 字段
                                    if (hasSystemField) {
                                        let newSysParts = [];
                                        while (safeEvent.chat.length > 0 && (safeEvent.chat[0].isTempSystem || safeEvent.chat[0].isPhoneMessage || safeEvent.chat[0].isMusicMessage || safeEvent.chat[0].role === 'system')) {
                                            let popped = safeEvent.chat.shift();
                                            if (popped.content) newSysParts.push(popped.content);
                                        }
                                        bodyObj.system = newSysParts.join('\n\n');
                                    }
                                    
                                    if (hasWechatOnlineToOfflinePending) {
                                        clearWechatOnlineToOfflineTransferPending();
                                    }
                                    console.info('✅ [手机插件] 发送前最终注入完成。');
                                }

                                // 🌟 2. 处理图片占位符 (保留原有的发图功能)
                                let modifiedImage = false;
                                targetArray.forEach(msg => {
                                    if (msg.role === 'user' && typeof msg.content === 'string' && msg.content.includes('__ST_PHONE_IMAGE_')) {
                                        const parts = msg.content.split(/(__ST_PHONE_IMAGE_\d+_[a-z0-9]+__)/g);
                                        const newContent = [];
                                        parts.forEach(part => {
                                            if (part.startsWith('__ST_PHONE_IMAGE_') && window.VirtualPhone?._pendingImages?.[part]) {
                                                newContent.push({ type: 'image_url', image_url: { url: window.VirtualPhone._pendingImages[part] } });
                                                delete window.VirtualPhone._pendingImages[part];
                                            } else if (part && part.trim() !== '') {
                                                newContent.push({ type: 'text', text: part });
                                            }
                                        });
                                        msg.content = newContent;
                                        modifiedImage = true;
                                    }
                                });
                                if (modifiedImage) console.log('🔥 [手机插件] 图片代币已成功调包为原生多模态数组');

                                // 🌟 3. 将修复好的完美数据重新打包
                                options.body = JSON.stringify(bodyObj);
                                try {
                                    Object.defineProperty(options, 'stPhonePromptFinalized', { value: true, configurable: true });
                                } catch (_error) {
                                    options.stPhonePromptFinalized = true;
                                }
                                window.dispatchEvent(new CustomEvent('st-phone-request-finalized', {
                                    detail: {
                                        url: String(url || ''),
                                        hadMacros: Boolean(hasMacros),
                                        messageCount: targetArray.length,
                                        timestamp: Date.now()
                                    }
                                }));
                            }
                        } catch (e) {
                            console.error('🔥 手机底层拦截器异常:', e);
                        }
                    }
                    // 放行，发送修改后的数据包给大模型
                    return ogFetch.apply(this, arguments);
                };
            }
            // ========================================================================

        } catch (e) {
            console.error('❌ 虚拟手机初始化失败:', e);
        }
    }  // 结束 init() 函数

    // 🔥 终极修复：绝对禁止人为延迟！必须立刻执行，否则会错过酒馆的第一次发送事件！
    init().then(() => {
        if (window.VirtualPhone && modulesLoaded) {
            window.VirtualPhone.version = ST_PHONE_VERSION;
        }
    });

}
