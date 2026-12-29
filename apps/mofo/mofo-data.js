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
// 魔坊APP数据层
// ========================================

import { parseForumPayload, parseStructuredPayload, renderMofoTemplate } from './mofo-renderer.js';
import { findMofoTagBlocks } from './mofo-tag-parser.js';

export class MofoData {
    constructor(storage) {
        this.storage = storage;
        this._cache = null;
        this._sessionStateCache = null;
        this._sessionCacheToken = '';
        this.STORAGE_KEY = 'mofo_generators';
        this.SESSION_STATE_KEY = 'chat_mofo_runtime_states';
        this.DELETED_IDS_KEY = 'mofo_deleted_item_ids';
        this.MAX_DELETED_IDS = 2000;
    }

    getBootstrapState() {
        return {
            initializedAt: Date.now(),
            items: this.getItems()
        };
    }

    _clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    _escapeRegex(value) {
        return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    _normalizeTagName(value, fallbackName = 'mofo') {
        const raw = String(value || '').trim();
        const fromName = String(fallbackName || '').trim();
        const cleaned = (raw || fromName)
            .replace(/[<>]/g, '')
            .replace(/[\r\n\t]/g, '')
            .replace(/\s+/g, '');
        return cleaned || 'mofo';
    }

    _decodeText(raw) {
        return String(raw || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .trim();
    }

    _normalizePayloadText(raw) {
        const normalized = this._decodeText(raw);
        const fenceMatch = normalized.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
        return fenceMatch ? String(fenceMatch[1] || '').trim() : normalized;
    }

    _extractBalancedJsonBlock(text, openChar = '{', closeChar = '}') {
        const source = String(text || '');
        const start = source.indexOf(openChar);
        if (start < 0) return '';
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = start; i < source.length; i += 1) {
            const ch = source[i];
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (ch === '\\') {
                    escaped = true;
                } else if (ch === '"') {
                    inString = false;
                }
                continue;
            }
            if (ch === '"') {
                inString = true;
                continue;
            }
            if (ch === openChar) depth += 1;
            if (ch === closeChar) {
                depth -= 1;
                if (depth === 0) {
                    return source.slice(start, i + 1).trim();
                }
            }
        }
        return '';
    }

    _parseJsonFromLooseText(raw) {
        const text = String(raw || '').trim();
        if (!text) return null;

        const tryParse = (candidate) => {
            const c = String(candidate || '').trim();
            if (!c) return null;
            try {
                return JSON.parse(c);
            } catch (e) {
                return null;
            }
        };

        // 1) 整段就是 JSON
        let parsed = tryParse(text);
        if (parsed !== null) return parsed;

        // 2) 文本中包含 ```json ... ```
        const fence = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        if (fence) {
            parsed = tryParse(fence[1]);
            if (parsed !== null) return parsed;
        }

        // 3) 文本中包含 JSON 对象或数组片段
        const objBlock = this._extractBalancedJsonBlock(text, '{', '}');
        if (objBlock) {
            parsed = tryParse(objBlock);
            if (parsed !== null) return parsed;
        }
        const arrBlock = this._extractBalancedJsonBlock(text, '[', ']');
        if (arrBlock) {
            parsed = tryParse(arrBlock);
            if (parsed !== null) return parsed;
        }

        return null;
    }

    _convertPrimitive(value) {
        const text = String(value || '').trim();
        if (!text) return '';
        if (/^-?\d+(?:\.\d+)?$/.test(text)) return Number(text);
        if (/^(true|false)$/i.test(text)) return /^true$/i.test(text);
        if (/^null$/i.test(text)) return null;
        return text;
    }

    _parseBoolean(value, fallback = true) {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'number') return value !== 0;
        const text = String(value ?? '').trim().toLowerCase();
        if (!text) return !!fallback;
        if (['true', '1', 'yes', 'on', 'checked', 'enable', 'enabled'].includes(text)) return true;
        if (['false', '0', 'no', 'off', 'unchecked', 'disable', 'disabled'].includes(text)) return false;
        return !!fallback;
    }

    _templateValueToString(value) {
        if (value === null || value === undefined) return '';
        if (typeof value === 'object') {
            try {
                return JSON.stringify(value);
            } catch (e) {
                return '';
            }
        }
        return String(value);
    }

    _compactShortLetterStateForRender(template, state = {}) {
        const source = String(template || '');
        const safeState = (state && typeof state === 'object') ? state : {};
        if (!source.includes('letter-mofo')) return safeState;

        const hasLetterFields = ['p1', 'p2', 'p3', 'p4', 'p5'].some(key =>
            Object.prototype.hasOwnProperty.call(safeState, key)
        );
        if (!hasLetterFields) return safeState;

        // The ten-column template owns pagination; p1-p5 are input fragments only.
        if (source.includes('data-letter-layout="ten-columns"')) {
            const characters = Array.from(['p1', 'p2', 'p3', 'p4', 'p5']
                .map(key => this._templateValueToString(safeState[key]).trim()).join(''));
            const rows = 26;
            const needsSecondPage = characters.length > rows * 9;
            const firstPageSize = needsSecondPage ? rows * 10 : characters.length;
            const makeColumns = (text, count) => Array.from({ length: count }, (_, index) => ({
                text: text.slice(index * rows, index === count - 1 ? undefined : (index + 1) * rows).join('')
            }));
            return {
                ...safeState,
                letterHasSecondPage: needsSecondPage,
                letterFirstColumns: makeColumns(characters.slice(0, firstPageSize), needsSecondPage ? 10 : 9),
                letterSecondColumns: makeColumns(characters.slice(firstPageSize), 9)
            };
        }

        const parts = ['p1', 'p2', 'p3', 'p4', 'p5']
            .map(key => this._templateValueToString(safeState[key]).trim());
        const overflowParts = parts.slice(3).filter(Boolean);
        if (overflowParts.length === 0) return safeState;

        const visibleLength = parts.join('').replace(/\s+/g, '').length;
        const singlePageLimit = Number(safeState.singlePageLimit || safeState.单页字数上限 || 150);
        if (visibleLength > singlePageLimit) return safeState;

        const nextState = { ...safeState };
        nextState.p1 = parts[0];
        nextState.p2 = parts[1];
        nextState.p3 = parts.slice(2).filter(Boolean).join('');
        nextState.p4 = '';
        nextState.p5 = '';
        return nextState;
    }

    renderTemplate(template, state = {}) {
        const source = String(template || '');
        if (!source) return '';
        const safeState = this._compactShortLetterStateForRender(
            source,
            (state && typeof state === 'object') ? state : {}
        );
        return renderMofoTemplate(source, safeState);
    }

    _normalizeParserMode(value, fallback = 'auto') {
        const text = String(value ?? '').trim().toLowerCase();
        if (['forum', '论坛'].includes(text)) return 'forum';
        if (['structured', 'sections', 'section', '分区', '结构文本'].includes(text)) return 'structured';
        if (['raw', 'text', 'plain', '纯文本', '原文'].includes(text)) return 'raw';
        if (['auto', 'json', 'keyvalue', 'key-value', '自动'].includes(text)) return 'auto';
        return fallback;
    }

    _normalizeProcessorMode(value, fallback = '') {
        const text = String(value ?? '').trim().toLowerCase();
        if (['funds', 'fund', 'finance', 'ledger', '资金', '资金管理', '资金管理系统'].includes(text)) {
            return 'funds';
        }
        return fallback === 'funds' ? 'funds' : '';
    }

    _parsePayloadForItem(item = {}, rawPayload = '', baseState = {}) {
        const mode = this._normalizeParserMode(item?.parserMode, 'auto');
        const safeBase = (baseState && typeof baseState === 'object' && !Array.isArray(baseState))
            ? this._clone(baseState)
            : {};
        const normalizedPayload = this._normalizePayloadText(rawPayload);

        if (mode === 'raw') {
            return {
                ...safeBase,
                content: normalizedPayload
            };
        }
        const looksLikeForum = /<\s*主题\s*>[\s\S]*?<\s*\/\s*主题\s*>/i.test(normalizedPayload)
            && /<\s*评论区\s*>[\s\S]*?<\s*\/\s*评论区\s*>/i.test(normalizedPayload);
        if (mode === 'forum' || (mode === 'auto' && looksLikeForum)) {
            const parsed = parseForumPayload(normalizedPayload);
            return {
                ...safeBase,
                ...parsed,
                topic: {
                    ...(safeBase.topic && typeof safeBase.topic === 'object' ? safeBase.topic : {}),
                    ...(parsed.topic || {})
                }
            };
        }
        const looksLikeStructured = /<\s*([^\s<>/]+)\s*>[\s\S]*?<\s*\/\s*\1\s*>/i.test(normalizedPayload);
        if (mode === 'structured' || (mode === 'auto' && looksLikeStructured)) {
            return {
                ...safeBase,
                ...parseStructuredPayload(normalizedPayload)
            };
        }
        const parsed = this._parseStatePayload(normalizedPayload, {});
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            return {
                ...safeBase,
                ...parsed
            };
        }
        return {
            ...safeBase,
            content: normalizedPayload
        };
    }

    parsePayloadForItem(itemOrId, rawPayload = '', baseState = null) {
        const item = typeof itemOrId === 'string'
            ? this.getItemById(itemOrId)
            : itemOrId;
        if (!item || typeof item !== 'object') return {};
        const fallbackState = baseState === null ? (item.initialState || {}) : baseState;
        return this._parsePayloadForItem(item, rawPayload, fallbackState);
    }

    _applyParsedPatchToState(item = {}, currentState = {}, parsedPatchInput = {}, meta = {}) {
        const parsedPatch = (parsedPatchInput && typeof parsedPatchInput === 'object' && !Array.isArray(parsedPatchInput))
            ? this._clone(parsedPatchInput)
            : {};
        if (this._normalizeProcessorMode(item.processorMode, '') === 'funds') {
            return this._applyFundPatch(currentState, parsedPatch, meta);
        }
        const removeIdsRaw = parsedPatch.__removeIds || parsedPatch.removeIds || parsedPatch.deletedIds || [];
        const removeIds = Array.isArray(removeIdsRaw)
            ? removeIdsRaw.map(v => String(v ?? '').trim()).filter(Boolean)
            : [];
        const replaceAll = this._parseBoolean(
            parsedPatch.__replace ?? parsedPatch.__replaceAll ?? parsedPatch.replaceAll,
            false
        );
        const mode = this._normalizeUpdateMode(item.updateMode, 'append');

        delete parsedPatch.__replace;
        delete parsedPatch.__replaceAll;
        delete parsedPatch.replaceAll;
        delete parsedPatch.__removeIds;
        delete parsedPatch.removeIds;
        delete parsedPatch.deletedIds;

        if (replaceAll || mode === 'replace') {
            return this._clone(parsedPatch);
        }

        const safeCurrentState = (currentState && typeof currentState === 'object' && !Array.isArray(currentState))
            ? this._clone(currentState)
            : {};
        const appendKey = this._guessAppendArrayKey(parsedPatch, safeCurrentState, item);
        if (appendKey && Array.isArray(parsedPatch[appendKey])) {
            const incomingList = this._isMailListKey(appendKey)
                ? this._normalizeIncomingMailList(parsedPatch[appendKey])
                : this._clone(parsedPatch[appendKey]);
            let mergedList = this._appendUniqueObjects(safeCurrentState[appendKey], incomingList);
            if (removeIds.length > 0) {
                mergedList = mergedList.filter(entry => {
                    const pid = String(this._pickPrimaryId(entry) || '').trim();
                    return !pid || !removeIds.includes(pid);
                });
            }
            return {
                ...safeCurrentState,
                ...this._clone(parsedPatch),
                [appendKey]: mergedList
            };
        }

        return {
            ...safeCurrentState,
            ...this._clone(parsedPatch)
        };
    }

    _normalizeUpdateMode(value, fallback = 'append') {
        const text = String(value ?? '').trim().toLowerCase();
        if (['append', 'accumulate', 'list', 'persist', 'persistent', '累计', '累积', '追加'].includes(text)) {
            return 'append';
        }
        if (['replace', 'overwrite', 'single', 'instant', '替换', '覆盖'].includes(text)) {
            return 'replace';
        }
        return fallback === 'replace' ? 'replace' : 'append';
    }

    _pickPrimaryId(value) {
        if (!value || typeof value !== 'object') return '';
        const candidates = [value.id, value.mailId, value.msgId, value.uid, value.key, value.ID, value.编号];
        for (const c of candidates) {
            const text = String(c ?? '').trim();
            if (text) return text;
        }
        return '';
    }

    _stableStringify(value) {
        const seen = new WeakSet();
        const walk = (input) => {
            if (input === null || typeof input !== 'object') return input;
            if (seen.has(input)) return '[Circular]';
            seen.add(input);
            if (Array.isArray(input)) {
                return input.map(item => walk(item));
            }
            const sorted = {};
            Object.keys(input).sort().forEach((key) => {
                sorted[key] = walk(input[key]);
            });
            return sorted;
        };
        try {
            return JSON.stringify(walk(value));
        } catch (e) {
            return '';
        }
    }

    _hashText(raw) {
        const text = String(raw || '');
        let hash = 2166136261;
        for (let i = 0; i < text.length; i += 1) {
            hash ^= text.charCodeAt(i);
            hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        }
        const unsigned = hash >>> 0;
        return unsigned.toString(36);
    }

    _pickMailField(entry, fieldNames = []) {
        if (!entry || typeof entry !== 'object') return '';
        for (const name of fieldNames) {
            const value = entry[name];
            const text = String(value ?? '').trim();
            if (text) return text;
        }
        return '';
    }

    _generateStableMailId(entry, index = 0) {
        const explicitId = this._pickMailField(entry, [
            'id', 'mailId', 'msgId', 'uid', 'key', 'ID', '编号'
        ]);
        if (explicitId) return explicitId;

        const title = this._pickMailField(entry, ['subject', 'title', 'theme', 'topic', '标题', '主题']);
        const from = this._pickMailField(entry, ['from', 'sender', 'author', 'src', '发件人']);
        const to = this._pickMailField(entry, ['to', 'receiver', 'recipient', 'dst', '收件人']);
        const date = this._pickMailField(entry, ['date', 'time', 'datetime', 'sentAt', '日期', '时间']);
        const preview = this._pickMailField(entry, ['preview', 'snippet', 'summary', '摘要', '预览']);
        const body = this._pickMailField(entry, ['body', 'content', 'text', '正文', '内容']);

        let seed = [title, from, to, date].filter(Boolean).join('|');
        if (!seed) seed = [title, from, preview, body].filter(Boolean).join('|');
        if (!seed) seed = this._stableStringify(entry);
        if (!seed) seed = `fallback_${index}`;

        return `mail_${this._hashText(seed)}`;
    }

    _appendUniqueObjects(baseList = [], incomingList = []) {
        const result = Array.isArray(baseList) ? this._clone(baseList) : [];
        const seenIds = new Set(
            result
                .map(item => this._pickPrimaryId(item))
                .filter(Boolean)
                .map(v => String(v))
        );

        (Array.isArray(incomingList) ? incomingList : []).forEach(item => {
            const normalized = (item && typeof item === 'object') ? this._clone(item) : item;
            const pid = this._pickPrimaryId(normalized);
            if (pid && seenIds.has(String(pid))) {
                return;
            }
            if (pid) seenIds.add(String(pid));
            result.push(normalized);
        });
        return result;
    }

    _guessAppendArrayKey(patch = {}, currentState = {}, item = {}) {
        const preferredFromItem = String(item.appendListField || '').trim();
        if (preferredFromItem && Array.isArray(patch[preferredFromItem])) return preferredFromItem;

        const preferred = ['mails', 'emails', 'inbox', 'messages', 'mailList', 'items'];
        for (const key of preferred) {
            if (Array.isArray(patch[key])) return key;
        }
        for (const [key, value] of Object.entries(patch || {})) {
            if (Array.isArray(value) && Array.isArray(currentState?.[key])) {
                return key;
            }
        }
        return '';
    }

    _isMailListKey(key = '') {
        const text = String(key || '').trim().toLowerCase();
        return ['mails', 'emails', 'inbox', 'mailbox', 'mail_list', 'maillist'].includes(text);
    }

    _resolvePhoneDateTimeText() {
        try {
            const storyTime = window?.VirtualPhone?.timeManager?.getCurrentStoryTime?.();
            if (storyTime?.date && storyTime?.time) {
                return `${String(storyTime.date).trim()} ${String(storyTime.time).trim()}`.trim();
            }
        } catch (e) {}

        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    }

    _pickFundField(source = {}, fieldNames = []) {
        const safeSource = (source && typeof source === 'object' && !Array.isArray(source)) ? source : {};
        for (const name of fieldNames) {
            if (!Object.prototype.hasOwnProperty.call(safeSource, name)) continue;
            return { exists: true, value: safeSource[name] };
        }
        return { exists: false, value: '' };
    }

    _parseFundMinor(value) {
        if (typeof value === 'number') {
            return Number.isFinite(value) ? Math.round(value * 100) : null;
        }
        const text = String(value ?? '')
            .trim()
            .replace(/[，,]/g, '')
            .replace(/[＋﹢]/g, '+')
            .replace(/[－−﹣]/g, '-');
        if (!text) return null;
        if (/^[±]\s*0(?:\.0+)?$/.test(text)) return 0;
        const match = text.match(/[+-]?\d+(?:\.\d+)?/);
        if (!match) return null;
        const number = Number(match[0]);
        return Number.isFinite(number) ? Math.round(number * 100) : null;
    }

    _fundMinorToNumber(minor) {
        const safeMinor = Number.isFinite(Number(minor)) ? Math.round(Number(minor)) : 0;
        return safeMinor / 100;
    }

    _formatFundMinor(minor) {
        const value = this._fundMinorToNumber(minor);
        try {
            return new Intl.NumberFormat('zh-CN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(value);
        } catch (e) {
            return value.toFixed(2);
        }
    }

    _formatSignedFundMinor(minor) {
        const safeMinor = Number.isFinite(Number(minor)) ? Math.round(Number(minor)) : 0;
        if (safeMinor > 0) return `+${this._formatFundMinor(safeMinor)}`;
        if (safeMinor < 0) return `-${this._formatFundMinor(Math.abs(safeMinor))}`;
        return '±0.00';
    }

    _splitFundDateTime(value) {
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
            const pad = (n) => String(n).padStart(2, '0');
            return {
                date: `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
                time: `${pad(value.getHours())}:${pad(value.getMinutes())}`
            };
        }
        if (typeof value === 'number' && Number.isFinite(value)) {
            return this._splitFundDateTime(new Date(value));
        }

        const text = String(value ?? '').trim();
        if (!text) return { date: '', time: '' };
        const normalized = text.replace('T', ' ');
        const dateMatch = normalized.match(/^(\d{4}(?:[-/.]\d{1,2}(?:[-/.]\d{1,2})?|年\d{1,2}月\d{1,2}日?))/);
        const timeMatch = normalized.match(/(?:^|\s)(\d{1,2}:\d{2}(?::\d{2})?)/);
        return {
            date: String(dateMatch?.[1] || '').trim(),
            time: String(timeMatch?.[1] || '').trim()
        };
    }

    _resolveFundDateTime(parsedPatch = {}, meta = {}) {
        const combinedField = this._pickFundField(parsedPatch, [
            '日期时间', '收支日期时间', '交易日期时间', 'datetime', 'dateTime'
        ]);
        const dateField = this._pickFundField(parsedPatch, [
            '日期', '收支日期', '交易日期', '剧情日期', 'date'
        ]);
        const timeField = this._pickFundField(parsedPatch, [
            '时间', '收支时间', '交易时间', '剧情时间', 'time'
        ]);

        const combined = combinedField.exists ? this._splitFundDateTime(combinedField.value) : { date: '', time: '' };
        let date = dateField.exists ? String(dateField.value ?? '').trim() : combined.date;
        let time = timeField.exists ? String(timeField.value ?? '').trim() : combined.time;

        if (!date || !time) {
            const fallback = this._splitFundDateTime(
                meta.messageDateTime
                ?? meta.dateTime
                ?? meta.timestamp
                ?? this._resolvePhoneDateTimeText()
            );
            if (!date) date = fallback.date;
            if (!time) time = fallback.time;
        }

        return {
            date: date || '未标注日期',
            time: time || '--:--'
        };
    }

    _getFundAmountType(minor) {
        const safeMinor = Number.isFinite(Number(minor)) ? Number(minor) : 0;
        if (safeMinor > 0) return { label: '收入', className: 'income' };
        if (safeMinor < 0) return { label: '支出', className: 'expense' };
        return { label: '无变动', className: 'neutral' };
    }

    _rebuildFundState(rawState = {}) {
        const state = (rawState && typeof rawState === 'object' && !Array.isArray(rawState))
            ? this._clone(rawState)
            : {};
        const initialMinor = this._parseFundMinor(state.初始资金) ?? 0;
        const sourceRecords = Array.isArray(state.收支记录) ? state.收支记录 : [];
        const records = sourceRecords
            .map((entry, index) => ({
                ...(entry && typeof entry === 'object' && !Array.isArray(entry) ? this._clone(entry) : {}),
                __sourceOrder: index
            }))
            .sort((a, b) => {
                const aFloor = Number.isInteger(a.来源楼层) ? a.来源楼层 : Number.MAX_SAFE_INTEGER;
                const bFloor = Number.isInteger(b.来源楼层) ? b.来源楼层 : Number.MAX_SAFE_INTEGER;
                if (aFloor !== bFloor) return aFloor - bFloor;
                const aIndex = Number.isInteger(a.楼内序号) ? a.楼内序号 : a.__sourceOrder;
                const bIndex = Number.isInteger(b.楼内序号) ? b.楼内序号 : b.__sourceOrder;
                return aIndex - bIndex;
            });

        let balanceMinor = initialMinor;
        let incomeMinor = 0;
        let expenseMinor = 0;
        records.forEach((record) => {
            const amountMinor = this._parseFundMinor(record.金额) ?? 0;
            balanceMinor += amountMinor;
            if (amountMinor > 0) incomeMinor += amountMinor;
            if (amountMinor < 0) expenseMinor += Math.abs(amountMinor);
            const amountType = this._getFundAmountType(amountMinor);
            record.金额 = this._fundMinorToNumber(amountMinor);
            record.类型 = amountType.label;
            record.金额类 = amountType.className;
            record.金额显示 = this._formatSignedFundMinor(amountMinor);
            record.收入显示 = amountMinor > 0 ? this._formatSignedFundMinor(amountMinor) : '--';
            record.支出显示 = amountMinor < 0 ? this._formatSignedFundMinor(amountMinor) : '--';
            record.结余 = this._fundMinorToNumber(balanceMinor);
            record.结余显示 = this._formatFundMinor(balanceMinor);
            delete record.__sourceOrder;
        });

        const dateGroups = [];
        const groupMap = new Map();
        records.slice().reverse().forEach((record) => {
            const date = String(record.日期 || '未标注日期').trim() || '未标注日期';
            if (!groupMap.has(date)) {
                const group = { 日期: date, 记录: [] };
                groupMap.set(date, group);
                dateGroups.push(group);
            }
            groupMap.get(date).记录.push(this._clone(record));
        });

        const latest = records[records.length - 1] || null;
        const latestMinor = latest ? (this._parseFundMinor(latest.金额) ?? 0) : 0;
        const latestType = this._getFundAmountType(latestMinor);
        state.系统类型 = '资金管理系统';
        state.货币名称 = String(state.货币名称 || '通用货币').trim() || '通用货币';
        state.初始资金 = this._fundMinorToNumber(initialMinor);
        state.初始资金显示 = this._formatFundMinor(initialMinor);
        state.当前资金 = this._fundMinorToNumber(balanceMinor);
        state.当前资金显示 = this._formatFundMinor(balanceMinor);
        state.累计收入 = this._fundMinorToNumber(incomeMinor);
        state.累计收入显示 = this._formatFundMinor(incomeMinor);
        state.累计支出 = this._fundMinorToNumber(expenseMinor);
        state.累计支出显示 = this._formatFundMinor(expenseMinor);
        state.流水数量 = records.length;
        state.有收支记录 = records.length > 0;
        state.收支记录 = records;
        state.日期分组 = dateGroups;
        state.本次收支 = this._fundMinorToNumber(latestMinor);
        state.本次收支显示 = latest ? this._formatSignedFundMinor(latestMinor) : '±0.00';
        state.本次类型 = latest ? latestType.label : '无变动';
        state.本次金额类 = latest ? latestType.className : 'neutral';
        state.收支事由 = String(latest?.事由 || state.收支事由 || '暂无收支').trim() || '暂无收支';
        state.本次日期 = String(latest?.日期 || '').trim();
        state.本次时间 = String(latest?.时间 || '').trim();
        state.最新流水ID = String(latest?.id || '').trim();
        return state;
    }

    _applyFundPatch(currentState = {}, parsedPatchInput = {}, meta = {}) {
        const parsedPatch = (parsedPatchInput && typeof parsedPatchInput === 'object' && !Array.isArray(parsedPatchInput))
            ? this._clone(parsedPatchInput)
            : {};
        const nextState = (currentState && typeof currentState === 'object' && !Array.isArray(currentState))
            ? this._clone(currentState)
            : {};
        const messageIndex = Number.isInteger(meta.messageIndex) ? meta.messageIndex : null;
        const transactionIndex = Number.isInteger(meta.transactionIndex) ? meta.transactionIndex : 0;
        const profileFields = [
            ['角色姓名', ['角色姓名', '姓名', 'name']],
            ['年龄', ['年龄', 'age']],
            ['身份', ['身份', '职业', 'identity', 'role']],
            ['备注', ['备注', 'note']],
            ['货币名称', ['货币名称', '货币', 'currency']]
        ];
        profileFields.forEach(([targetKey, candidates]) => {
            const picked = this._pickFundField(parsedPatch, candidates);
            if (picked.exists) nextState[targetKey] = String(picked.value ?? '').trim();
        });

        const initialField = this._pickFundField(parsedPatch, ['初始资金', '初始余额', 'openingBalance']);
        // Profile updates can repeat the original opening balance after a carry-forward.
        if (initialField.exists && !meta.carryForward) {
            const initialMinor = this._parseFundMinor(initialField.value);
            if (initialMinor !== null) nextState.初始资金 = this._fundMinorToNumber(initialMinor);
        }

        const removeIdsRaw = parsedPatch.__removeIds || parsedPatch.removeIds || parsedPatch.deletedIds || [];
        const removeIds = new Set(
            (Array.isArray(removeIdsRaw) ? removeIdsRaw : [removeIdsRaw])
                .map(value => String(value ?? '').trim())
                .filter(Boolean)
        );
        let records = Array.isArray(nextState.收支记录) ? this._clone(nextState.收支记录) : [];
        if (messageIndex !== null && transactionIndex === 0) {
            records = records.filter(record => record?.来源楼层 !== messageIndex);
        }
        if (removeIds.size > 0) {
            records = records.filter(record => !removeIds.has(String(record?.id || '').trim()));
        }

        const amountField = this._pickFundField(parsedPatch, [
            '本次收支', '收支金额', '交易金额', '金额', 'amount'
        ]);
        if (amountField.exists) {
            const amountMinor = this._parseFundMinor(amountField.value);
            if (amountMinor !== null) {
                const reasonField = this._pickFundField(parsedPatch, [
                    '收支事由', '交易事由', '事由', '说明', 'reason', 'description'
                ]);
                const idField = this._pickFundField(parsedPatch, [
                    '流水ID', '记录ID', '交易ID', 'transactionId', 'id'
                ]);
                const dateTime = this._resolveFundDateTime(parsedPatch, meta);
                const fallbackIdSeed = [
                    dateTime.date,
                    dateTime.time,
                    amountMinor,
                    String(reasonField.value ?? '').trim(),
                    transactionIndex
                ].join('|');
                const transactionId = String(idField.value ?? '').trim()
                    || (messageIndex !== null
                        ? `fund_${messageIndex}_${transactionIndex}`
                        : `fund_${this._hashText(fallbackIdSeed)}`);
                const amountType = this._getFundAmountType(amountMinor);
                const transaction = {
                    id: transactionId,
                    日期: dateTime.date,
                    时间: dateTime.time,
                    事由: String(reasonField.value ?? '').trim() || '未填写事由',
                    金额: this._fundMinorToNumber(amountMinor),
                    类型: amountType.label,
                    金额类: amountType.className,
                    金额显示: this._formatSignedFundMinor(amountMinor),
                    来源楼层: messageIndex,
                    楼内序号: transactionIndex
                };
                const existingIndex = records.findIndex(record => String(record?.id || '') === transactionId);
                if (existingIndex >= 0) {
                    records[existingIndex] = transaction;
                } else {
                    records.push(transaction);
                }
            }
        }

        nextState.收支记录 = records;
        return this._rebuildFundState(nextState);
    }

    _normalizeIncomingMailList(rawList = []) {
        const list = Array.isArray(rawList) ? rawList : [];
        const fallbackDate = this._resolvePhoneDateTimeText();
        return list.map((entry, index) => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
            const next = this._clone(entry);
            next.id = this._generateStableMailId(next, index);

            const dateText = this._pickMailField(next, [
                'date', 'time', 'datetime', 'sentAt', '日期', '时间'
            ]);
            if (!dateText) {
                next.date = fallbackDate;
            }
            if (!String(next.preview ?? '').trim()) {
                const summaryText = this._pickMailField(next, ['摘要', '预览', 'summary', 'snippet']);
                if (summaryText) {
                    next.preview = summaryText;
                }
            }
            if (!String(next.preview ?? '').trim()) {
                const bodyText = this._pickMailField(next, ['body', 'content', 'text', '正文', '内容'])
                    .replace(/\s+/g, ' ')
                    .trim();
                if (bodyText) next.preview = bodyText.slice(0, 48);
            }
            return next;
        });
    }

    _parseStatePayload(raw, baseState = {}) {
        const nextBase = (baseState && typeof baseState === 'object' && !Array.isArray(baseState))
            ? this._clone(baseState)
            : {};

        // 直接支持对象输入，避免被 String(obj) 变成 "[object Object]"
        if (raw && typeof raw === 'object') {
            if (Array.isArray(raw)) {
                return { ...nextBase, items: this._clone(raw) };
            }
            return { ...nextBase, ...this._clone(raw) };
        }

        const text = this._normalizePayloadText(raw);
        if (!text) return nextBase;
        if (text === '[object Object]') return nextBase;

        const looseParsed = this._parseJsonFromLooseText(text);
        if (looseParsed !== null) {
            if (looseParsed && typeof looseParsed === 'object' && !Array.isArray(looseParsed)) {
                return { ...nextBase, ...this._clone(looseParsed) };
            }
            if (Array.isArray(looseParsed)) {
                return { ...nextBase, items: this._clone(looseParsed) };
            }
        } else {
            // 如果文本明显是 JSON 但格式损坏，直接忽略，避免污染为 "\"id\"" 这类脏键
            const looksLikeJson = /^[\[{]/.test(text) || /"[^"]+"\s*:\s*/.test(text) || /```(?:json)?/i.test(text);
            if (looksLikeJson) {
                return nextBase;
            }
            // 非 JSON 场景再走 key:value 行解析
        }

        const lineMap = {};
        const lines = text.split(/\r?\n|[；;]+/g).map(line => line.trim()).filter(Boolean);
        let activeBlockKey = '';
        const blockKeys = /(?:评论区|评论|回复区|回复列表|楼中楼|内容列表|comments?|replies?)/i;
        lines.forEach(line => {
            const match = line.match(/^([^:：=]+)\s*[:：=]\s*(.*)$/);
            if (!match) {
                if (activeBlockKey) {
                    const prev = String(lineMap[activeBlockKey] ?? '').trim();
                    lineMap[activeBlockKey] = prev ? `${prev}\n${line}` : line;
                }
                return;
            }
            const key = String(match[1] || '').trim();
            const rawVal = String(match[2] ?? '').trim();
            if (!key) return;
            if (activeBlockKey && !Object.prototype.hasOwnProperty.call(nextBase, key)) {
                const prev = String(lineMap[activeBlockKey] ?? '').trim();
                lineMap[activeBlockKey] = prev ? `${prev}\n${line}` : line;
                return;
            }
            lineMap[key] = this._convertPrimitive(rawVal);
            activeBlockKey = (!rawVal && blockKeys.test(key)) ? key : '';
        });

        if (Object.keys(lineMap).length > 0) {
            return { ...nextBase, ...lineMap };
        }

        // 不强行注入固定键（如 content），仅保留可解析的结构化数据，
        // 这样状态字段完全由用户自定义。
        return nextBase;
    }

    _normalizeItem(rawItem = {}) {
        const id = String(rawItem.id || `mofo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
        const name = String(rawItem.name || rawItem.title || '未命名魔坊').trim() || '未命名魔坊';
        const tagName = this._normalizeTagName(rawItem.tagName || rawItem.tag || name, name);
        const cssText = String(rawItem.cssText || rawItem.css || '').trim();
        const htmlTemplate = String(rawItem.htmlTemplate ?? rawItem.templateHtml ?? rawItem['html模板'] ?? '').trim();
        const bubbleHtmlTemplate = String(
            rawItem.bubbleHtmlTemplate
            ?? rawItem.ledgerHtmlTemplate
            ?? rawItem.popupHtmlTemplate
            ?? ''
        ).trim();
        const promptTemplate = String(rawItem.promptTemplate || rawItem.prompt || '').trim();
        const parserMode = this._normalizeParserMode(
            rawItem.parserMode ?? rawItem.payloadParser ?? rawItem.parser,
            'auto'
        );
        const processorMode = this._normalizeProcessorMode(
            rawItem.processorMode ?? rawItem.stateProcessor ?? rawItem.processor,
            ''
        );
        const inlineRenderEnabled = this._parseBoolean(
            rawItem.inlineRenderEnabled ?? rawItem.inlineRender ?? rawItem.renderInMessage,
            false
        );
        const bubbleRenderEnabled = !inlineRenderEnabled;
        const bubbleHistoryEnabled = this._parseBoolean(
            rawItem.bubbleHistoryEnabled ?? rawItem.historyPagingEnabled ?? rawItem.bubbleHistory,
            true
        );
        const offlinePromptEnabled = this._parseBoolean(
            rawItem.offlinePromptEnabled ?? rawItem.enableOfflinePrompt ?? rawItem.promptEnabled,
            true
        );
        const updateMode = this._normalizeUpdateMode(
            rawItem.updateMode ?? rawItem.updateStrategy ?? rawItem.persistMode,
            'append'
        );
        const hasInitialStateRaw = Object.prototype.hasOwnProperty.call(rawItem, 'initialStateRaw');
        const initialStateSource = hasInitialStateRaw
            ? rawItem.initialStateRaw
            : (rawItem.initialState ?? rawItem.initial ?? rawItem.initialStateRaw ?? '');
        let initialState = this._parseStatePayload(initialStateSource, {});
        if (initialState && typeof initialState === 'object' && initialState.content === '[object Object]') {
            delete initialState.content;
        }
        if (processorMode === 'funds') {
            initialState = this._rebuildFundState(initialState);
        }
        const createdAt = Number(rawItem.createdAt || Date.now());
        const updatedAt = Number(rawItem.updatedAt || createdAt);

        return {
            id,
            name,
            tagName,
            cssText,
            htmlTemplate,
            'html模板': htmlTemplate,
            bubbleHtmlTemplate,
            promptTemplate,
            parserMode,
            processorMode,
            inlineRenderEnabled,
            bubbleRenderEnabled,
            bubbleHistoryEnabled,
            offlinePromptEnabled,
            updateMode,
            initialState,
            createdAt,
            updatedAt
        };
    }

    _normalizeRuntimeRecord(rawRuntime = {}, initialState = {}, fallbackUpdatedAt = null) {
        const source = (rawRuntime && typeof rawRuntime === 'object' && !Array.isArray(rawRuntime))
            ? rawRuntime
            : {};
        const hasState = Object.prototype.hasOwnProperty.call(source, 'state');
        const stateSource = hasState ? source.state : '';
        const state = this._parseStatePayload(stateSource, initialState);
        if (state && typeof state === 'object' && state.content === '[object Object]') {
            delete state.content;
        }

        const updatedRaw = Number(source.updatedAt || 0);
        const fallbackRaw = Number(fallbackUpdatedAt || 0);
        const updatedAt = (Number.isFinite(updatedRaw) && updatedRaw > 0)
            ? updatedRaw
            : ((Number.isFinite(fallbackRaw) && fallbackRaw > 0) ? fallbackRaw : null);

        return {
            state,
            ...(source.checkpoint ? { checkpoint: this._clone(source.checkpoint) } : {}),
            lastPayload: String(source.lastPayload || '').trim(),
            lastUpdatedBy: String(source.lastUpdatedBy || '').trim(),
            lastMessageIndex: Number.isInteger(source.lastMessageIndex) ? source.lastMessageIndex : null,
            updatedAt
        };
    }

    _getSessionCacheToken() {
        try {
            if (this.storage && typeof this.storage.getStorageKey === 'function') {
                return String(this.storage.getStorageKey('mofo_runtime_token') || '');
            }
        } catch (e) {}
        return '__default__';
    }

    _ensureSessionStateCache() {
        const token = this._getSessionCacheToken();
        if (this._sessionStateCache && this._sessionCacheToken === token) {
            return this._sessionStateCache;
        }

        let raw = this.storage.get(this.SESSION_STATE_KEY, {});
        if (typeof raw === 'string') {
            try {
                raw = JSON.parse(raw);
            } catch (e) {
                raw = {};
            }
        }

        const map = {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            Object.entries(raw).forEach(([key, value]) => {
                const id = String(key || '').trim();
                if (!id) return;
                if (value && typeof value === 'object' && !Array.isArray(value)) {
                    map[id] = this._clone(value);
                }
            });
        }

        // 全局删除条目后，所有会话在下次加载时都要清掉对应 runtime
        const deletedIdSet = new Set(this._getDeletedItemIds());
        let shouldPersistPrune = false;
        if (deletedIdSet.size > 0) {
            Object.keys(map).forEach((id) => {
                if (!deletedIdSet.has(id)) return;
                delete map[id];
                shouldPersistPrune = true;
            });
        }

        this._sessionStateCache = map;
        this._sessionCacheToken = token;

        if (shouldPersistPrune) {
            this.storage.set(this.SESSION_STATE_KEY, this._clone(map));
        }

        return this._sessionStateCache;
    }

    _commitSessionState() {
        const payload = this._clone(this._ensureSessionStateCache());
        this.storage.set(this.SESSION_STATE_KEY, payload);
    }

    _getDeletedItemIds() {
        let raw = this.storage.get(this.DELETED_IDS_KEY, []);
        if (typeof raw === 'string') {
            try {
                raw = JSON.parse(raw);
            } catch (e) {
                raw = [];
            }
        }
        if (!Array.isArray(raw)) return [];

        const seen = new Set();
        const normalized = [];
        raw.forEach((entry) => {
            const id = String(entry || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            normalized.push(id);
        });
        return normalized.slice(-this.MAX_DELETED_IDS);
    }

    _setDeletedItemIds(ids = []) {
        const list = Array.isArray(ids) ? ids : [];
        const seen = new Set();
        const normalized = [];
        list.forEach((entry) => {
            const id = String(entry || '').trim();
            if (!id || seen.has(id)) return;
            seen.add(id);
            normalized.push(id);
        });
        this.storage.set(this.DELETED_IDS_KEY, normalized.slice(-this.MAX_DELETED_IDS));
    }

    _markDeletedItemId(itemId) {
        const id = String(itemId || '').trim();
        if (!id) return false;
        const list = this._getDeletedItemIds();
        if (list.includes(id)) return false;
        list.push(id);
        this._setDeletedItemIds(list);
        return true;
    }

    _unmarkDeletedItemId(itemId) {
        const id = String(itemId || '').trim();
        if (!id) return false;
        const list = this._getDeletedItemIds();
        if (!list.includes(id)) return false;
        this._setDeletedItemIds(list.filter(v => v !== id));
        return true;
    }

    _buildMergedItem(definition, runtimeSource = null) {
        const base = this._clone(definition || {});
        const runtime = this._normalizeRuntimeRecord(
            runtimeSource || {},
            base.initialState || {},
            base.updatedAt || base.createdAt || null
        );
        const fallbackUpdatedAt = Number(base.updatedAt || base.createdAt || Date.now());
        const mergedUpdatedAt = Number(runtime.updatedAt || 0) > 0 ? Number(runtime.updatedAt) : fallbackUpdatedAt;

        base.definitionUpdatedAt = fallbackUpdatedAt;
        base.state = this._clone(runtime.state || {});
        base.lastPayload = runtime.lastPayload;
        base.lastUpdatedBy = runtime.lastUpdatedBy;
        base.lastMessageIndex = runtime.lastMessageIndex;
        base.updatedAt = mergedUpdatedAt;
        return base;
    }

    _upsertSessionRuntime(itemId, patch = {}, initialState = {}, options = {}) {
        const id = String(itemId || '').trim();
        if (!id) return this._normalizeRuntimeRecord({}, initialState, null);

        const map = this._ensureSessionStateCache();
        const currentRaw = (map[id] && typeof map[id] === 'object' && !Array.isArray(map[id]))
            ? map[id]
            : {};
        const nextRaw = options.replace === true
            ? { ...patch }
            : { ...currentRaw, ...patch };

        if (!Object.prototype.hasOwnProperty.call(nextRaw, 'updatedAt') && options.touchUpdatedAt !== false) {
            nextRaw.updatedAt = Date.now();
        }

        const normalized = this._normalizeRuntimeRecord(nextRaw, initialState, null);
        map[id] = this._clone(normalized);

        if (options.commit !== false) {
            this._commitSessionState();
        }
        return normalized;
    }

    _removeSessionRuntime(itemId, options = {}) {
        const id = String(itemId || '').trim();
        if (!id) return false;
        const map = this._ensureSessionStateCache();
        if (!Object.prototype.hasOwnProperty.call(map, id)) return false;
        delete map[id];
        if (options.commit !== false) {
            this._commitSessionState();
        }
        return true;
    }

    _ensureCache() {
        if (Array.isArray(this._cache)) return this._cache;

        let raw = this.storage.get(this.STORAGE_KEY, []);
        if (typeof raw === 'string') {
            try {
                raw = JSON.parse(raw);
            } catch (e) {
                raw = [];
            }
        }
        const sourceList = Array.isArray(raw) ? raw : [];
        const list = sourceList.map(item => this._normalizeItem(item));

        // 旧版把 runtime 状态直接放在全局条目里，这里迁移到当前会话存储。
        const legacyRuntimePatch = {};
        sourceList.forEach((sourceItem, index) => {
            const isObj = sourceItem && typeof sourceItem === 'object' && !Array.isArray(sourceItem);
            if (!isObj) return;

            const hasLegacyRuntime =
                Object.prototype.hasOwnProperty.call(sourceItem, 'state') ||
                Object.prototype.hasOwnProperty.call(sourceItem, 'lastPayload') ||
                Object.prototype.hasOwnProperty.call(sourceItem, 'lastUpdatedBy') ||
                Object.prototype.hasOwnProperty.call(sourceItem, 'lastMessageIndex');
            if (!hasLegacyRuntime) return;

            const def = list[index];
            if (!def?.id) return;
            legacyRuntimePatch[def.id] = this._normalizeRuntimeRecord(
                sourceItem,
                def.initialState || {},
                sourceItem.updatedAt ?? def.updatedAt
            );
        });

        this._cache = list;

        const legacyIds = Object.keys(legacyRuntimePatch);
        if (legacyIds.length > 0) {
            const sessionMap = this._ensureSessionStateCache();
            let sessionChanged = false;

            legacyIds.forEach((id) => {
                if (Object.prototype.hasOwnProperty.call(sessionMap, id)) return;
                sessionMap[id] = this._clone(legacyRuntimePatch[id]);
                sessionChanged = true;
            });

            if (sessionChanged) {
                this._commitSessionState();
            }
            // 写回全局定义，去掉 runtime 字段，避免再次跨会话串数据
            this._commit();
        }

        return this._cache;
    }

    _commit() {
        const payload = this._clone(this._ensureCache());
        this.storage.set(this.STORAGE_KEY, payload);
    }

    _getEffectiveDefinitions() {
        const winners = new Map();
        this._ensureCache().forEach((item, index) => {
            const tagName = this._normalizeTagName(item?.tagName || item?.name, item?.name);
            if (!tagName) return;
            const current = winners.get(tagName);
            const updatedAt = Number(item?.updatedAt || item?.createdAt || 0);
            if (!current || updatedAt > current.updatedAt || (updatedAt === current.updatedAt && index > current.index)) {
                winners.set(tagName, { item, index, updatedAt });
            }
        });
        return Array.from(winners.values())
            .sort((a, b) => a.index - b.index)
            .map(entry => entry.item);
    }

    getItems() {
        const definitions = this._ensureCache();
        const sessionMap = this._ensureSessionStateCache();
        const merged = definitions.map(def => this._buildMergedItem(def, sessionMap[def.id]));
        return this._clone(merged);
    }

    getOfflinePromptItems() {
        const effectiveIds = new Set(this._getEffectiveDefinitions().map(item => String(item?.id || '')));
        return this.getItems().filter(item =>
            item &&
            effectiveIds.has(String(item.id || '')) &&
            item.offlinePromptEnabled !== false &&
            String(item.promptTemplate || '').trim()
        );
    }

    getItemById(id) {
        const target = this._ensureCache().find(item => String(item.id) === String(id));
        if (!target) return null;
        const sessionMap = this._ensureSessionStateCache();
        return this._clone(this._buildMergedItem(target, sessionMap[target.id]));
    }

    _toExportDefinition(item = {}) {
        const normalized = this._normalizeItem(item);
        return {
            id: normalized.id,
            name: normalized.name,
            tagName: normalized.tagName,
            cssText: normalized.cssText,
            htmlTemplate: normalized.htmlTemplate,
            'html模板': normalized.htmlTemplate,
            bubbleHtmlTemplate: normalized.bubbleHtmlTemplate,
            promptTemplate: normalized.promptTemplate,
            parserMode: normalized.parserMode,
            processorMode: normalized.processorMode,
            inlineRenderEnabled: normalized.inlineRenderEnabled,
            bubbleRenderEnabled: normalized.bubbleRenderEnabled,
            bubbleHistoryEnabled: normalized.bubbleHistoryEnabled,
            offlinePromptEnabled: normalized.offlinePromptEnabled,
            updateMode: normalized.updateMode,
            initialState: this._clone(normalized.initialState || {}),
            createdAt: Number(normalized.createdAt || Date.now()),
            updatedAt: Number(normalized.updatedAt || normalized.createdAt || Date.now())
        };
    }

    buildExportPayload(itemIds = []) {
        const list = this._ensureCache();
        const selectedIds = new Set(
            (Array.isArray(itemIds) ? itemIds : [])
                .map(id => String(id || '').trim())
                .filter(Boolean)
        );
        const selected = selectedIds.size > 0
            ? list.filter(item => selectedIds.has(String(item?.id || '').trim()))
            : list.slice();
        const items = selected.map(item => this._toExportDefinition(item));
        return {
            type: 'virtual_phone_mofo_templates',
            version: 2,
            exportedAt: new Date().toISOString(),
            count: items.length,
            items: this._clone(items)
        };
    }

    parseImportPayloadText(rawText = '') {
        const text = String(rawText || '').trim();
        if (!text) {
            throw new Error('导入文件为空');
        }
        const parsed = this._parseJsonFromLooseText(text);
        if (parsed === null) {
            throw new Error('导入文件不是有效的 JSON');
        }
        return parsed;
    }

    _extractImportItems(payload = null) {
        if (Array.isArray(payload)) return payload;
        if (!payload || typeof payload !== 'object') return [];

        if (Array.isArray(payload.items)) {
            return payload.items;
        }

        const likelySingleTemplate =
            Object.prototype.hasOwnProperty.call(payload, 'name')
            || Object.prototype.hasOwnProperty.call(payload, 'title')
            || Object.prototype.hasOwnProperty.call(payload, 'tagName')
            || Object.prototype.hasOwnProperty.call(payload, 'tag')
            || Object.prototype.hasOwnProperty.call(payload, 'htmlTemplate')
            || Object.prototype.hasOwnProperty.call(payload, 'html模板')
            || Object.prototype.hasOwnProperty.call(payload, 'promptTemplate')
            || Object.prototype.hasOwnProperty.call(payload, 'prompt');

        return likelySingleTemplate ? [payload] : [];
    }

    _buildItemFingerprint(item = {}) {
        return this._stableStringify({
            name: String(item.name || '').trim(),
            tagName: String(item.tagName || '').trim(),
            cssText: String(item.cssText || '').trim(),
            htmlTemplate: String(item.htmlTemplate || item['html模板'] || '').trim(),
            bubbleHtmlTemplate: String(item.bubbleHtmlTemplate || '').trim(),
            promptTemplate: String(item.promptTemplate || '').trim(),
            parserMode: this._normalizeParserMode(item.parserMode, 'auto'),
            processorMode: this._normalizeProcessorMode(item.processorMode, ''),
            inlineRenderEnabled: this._parseBoolean(item.inlineRenderEnabled, false),
            bubbleRenderEnabled: !this._parseBoolean(item.inlineRenderEnabled, false),
            bubbleHistoryEnabled: this._parseBoolean(item.bubbleHistoryEnabled, true),
            offlinePromptEnabled: this._parseBoolean(item.offlinePromptEnabled, true),
            updateMode: this._normalizeUpdateMode(item.updateMode, 'append'),
            initialState: this._clone(item.initialState || {})
        });
    }

    _buildUniqueImportedId(existingIds = new Set(), preferredId = '', fallbackName = 'mofo') {
        const preferred = String(preferredId || '').trim();
        if (preferred && !existingIds.has(preferred)) return preferred;

        const safeName = String(fallbackName || '')
            .trim()
            .replace(/\s+/g, '_')
            .replace(/[^\w-]/g, '')
            .slice(0, 28);
        const base = safeName ? `mofo_${safeName}` : 'mofo_template';
        if (!existingIds.has(base)) return base;

        for (let i = 1; i <= 9999; i += 1) {
            const candidate = `${base}_${i}`;
            if (!existingIds.has(candidate)) return candidate;
        }

        let randomId = '';
        do {
            randomId = `mofo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        } while (existingIds.has(randomId));
        return randomId;
    }

    importItemsFromPayload(payload = null, options = {}) {
        const skipDuplicates = options.skipDuplicates !== false;
        const sourceItems = this._extractImportItems(payload);
        const summary = {
            totalCount: sourceItems.length,
            importedCount: 0,
            skippedCount: 0,
            renamedCount: 0,
            replacedCount: 0
        };
        if (sourceItems.length === 0) return summary;

        const list = this._ensureCache();
        const existingIdSet = new Set(
            list
                .map(item => String(item?.id || '').trim())
                .filter(Boolean)
        );
        const existingFingerprintSet = new Set();
        if (skipDuplicates) {
            list.forEach(item => {
                existingFingerprintSet.add(this._buildItemFingerprint(item));
            });
        }

        sourceItems.forEach((rawItem) => {
            if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
                summary.skippedCount += 1;
                return;
            }

            const normalized = this._normalizeItem(rawItem);
            const fingerprint = this._buildItemFingerprint(normalized);
            if (skipDuplicates && existingFingerprintSet.has(fingerprint)) {
                summary.skippedCount += 1;
                return;
            }

            const normalizedTag = this._normalizeTagName(normalized.tagName || normalized.name, normalized.name);
            const replacedIndex = list.findIndex(existing =>
                this._normalizeTagName(existing?.tagName || existing?.name, existing?.name) === normalizedTag
            );
            if (replacedIndex >= 0) {
                const [replacedItem] = list.splice(replacedIndex, 1);
                const replacedId = String(replacedItem?.id || '').trim();
                if (replacedId) {
                    existingIdSet.delete(replacedId);
                    existingFingerprintSet.delete(this._buildItemFingerprint(replacedItem));
                    this._removeSessionRuntime(replacedId);
                    this._markDeletedItemId(replacedId);
                }
                summary.replacedCount += 1;
            }

            const preferredId = String(rawItem?.id || '').trim();
            const nextId = this._buildUniqueImportedId(existingIdSet, preferredId, normalized.name);
            if (preferredId && nextId !== preferredId) {
                summary.renamedCount += 1;
            }

            const nextItem = this._normalizeItem({
                ...normalized,
                id: nextId,
                createdAt: Number(normalized.createdAt || Date.now()),
                updatedAt: Number(normalized.updatedAt || normalized.createdAt || Date.now())
            });

            if (replacedIndex >= 0) {
                list.splice(replacedIndex, 0, nextItem);
            } else {
                list.push(nextItem);
            }
            existingIdSet.add(nextItem.id);
            if (skipDuplicates) {
                existingFingerprintSet.add(this._buildItemFingerprint(nextItem));
            }
            this._unmarkDeletedItemId(nextItem.id);
            summary.importedCount += 1;
        });

        if (summary.importedCount > 0) {
            this._commit();
        }
        return summary;
    }

    createItem(input = {}) {
        const now = Date.now();
        const name = String(input.name || '').trim();
        if (!name) {
            throw new Error('魔坊名称不能为空');
        }
        const item = this._normalizeItem({
            ...input,
            id: input.id || `mofo_${now}_${Math.random().toString(36).slice(2, 8)}`,
            createdAt: now,
            updatedAt: now
        });
        this._ensureCache().push(item);
        this._commit();

        const runtimePatch = {
            state: Object.prototype.hasOwnProperty.call(input, 'state') ? input.state : item.initialState,
            lastPayload: Object.prototype.hasOwnProperty.call(input, 'lastPayload') ? input.lastPayload : '',
            lastUpdatedBy: Object.prototype.hasOwnProperty.call(input, 'lastUpdatedBy') ? input.lastUpdatedBy : '',
            lastMessageIndex: Object.prototype.hasOwnProperty.call(input, 'lastMessageIndex') ? input.lastMessageIndex : null,
            updatedAt: now
        };
        this._upsertSessionRuntime(item.id, runtimePatch, item.initialState || {}, {
            replace: true,
            touchUpdatedAt: false
        });
        this._unmarkDeletedItemId(item.id);
        return this.getItemById(item.id);
    }

    updateItem(id, patch = {}) {
        const list = this._ensureCache();
        const idx = list.findIndex(item => String(item.id) === String(id));
        if (idx < 0) return null;

        const current = list[idx];
        const hasInitialStateRawPatch =
            Object.prototype.hasOwnProperty.call(patch, 'initialStateRaw')
            || Object.prototype.hasOwnProperty.call(patch, 'initialState')
            || Object.prototype.hasOwnProperty.call(patch, 'initial');
        const hasStatePatch = Object.prototype.hasOwnProperty.call(patch, 'state');
        const hasRuntimePatch =
            hasStatePatch
            || Object.prototype.hasOwnProperty.call(patch, 'lastPayload')
            || Object.prototype.hasOwnProperty.call(patch, 'lastUpdatedBy')
            || Object.prototype.hasOwnProperty.call(patch, 'lastMessageIndex')
            || Object.prototype.hasOwnProperty.call(patch, 'updatedAt');
        const hasDefinitionPatch =
            Object.prototype.hasOwnProperty.call(patch, 'name')
            || Object.prototype.hasOwnProperty.call(patch, 'title')
            || Object.prototype.hasOwnProperty.call(patch, 'tagName')
            || Object.prototype.hasOwnProperty.call(patch, 'tag')
            || Object.prototype.hasOwnProperty.call(patch, 'cssText')
            || Object.prototype.hasOwnProperty.call(patch, 'css')
            || Object.prototype.hasOwnProperty.call(patch, 'htmlTemplate')
            || Object.prototype.hasOwnProperty.call(patch, 'templateHtml')
            || Object.prototype.hasOwnProperty.call(patch, 'html模板')
            || Object.prototype.hasOwnProperty.call(patch, 'bubbleHtmlTemplate')
            || Object.prototype.hasOwnProperty.call(patch, 'ledgerHtmlTemplate')
            || Object.prototype.hasOwnProperty.call(patch, 'popupHtmlTemplate')
            || Object.prototype.hasOwnProperty.call(patch, 'promptTemplate')
            || Object.prototype.hasOwnProperty.call(patch, 'prompt')
            || Object.prototype.hasOwnProperty.call(patch, 'parserMode')
            || Object.prototype.hasOwnProperty.call(patch, 'payloadParser')
            || Object.prototype.hasOwnProperty.call(patch, 'parser')
            || Object.prototype.hasOwnProperty.call(patch, 'processorMode')
            || Object.prototype.hasOwnProperty.call(patch, 'stateProcessor')
            || Object.prototype.hasOwnProperty.call(patch, 'processor')
            || Object.prototype.hasOwnProperty.call(patch, 'inlineRenderEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'inlineRender')
            || Object.prototype.hasOwnProperty.call(patch, 'renderInMessage')
            || Object.prototype.hasOwnProperty.call(patch, 'bubbleRenderEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'bubbleRender')
            || Object.prototype.hasOwnProperty.call(patch, 'showBubble')
            || Object.prototype.hasOwnProperty.call(patch, 'bubbleHistoryEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'historyPagingEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'bubbleHistory')
            || Object.prototype.hasOwnProperty.call(patch, 'offlinePromptEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'enableOfflinePrompt')
            || Object.prototype.hasOwnProperty.call(patch, 'promptEnabled')
            || Object.prototype.hasOwnProperty.call(patch, 'updateMode')
            || Object.prototype.hasOwnProperty.call(patch, 'updateStrategy')
            || Object.prototype.hasOwnProperty.call(patch, 'persistMode')
            || hasInitialStateRawPatch;

        let nextDefinition = current;
        if (hasDefinitionPatch) {
            nextDefinition = this._normalizeItem({
                ...current,
                ...patch,
                id: current.id,
                createdAt: current.createdAt,
                updatedAt: Date.now()
            });
            list[idx] = nextDefinition;
            this._commit();
        }

        if (hasRuntimePatch || (hasInitialStateRawPatch && !hasStatePatch)) {
            const runtimePatch = {};

            if (hasStatePatch) runtimePatch.state = patch.state;
            if (Object.prototype.hasOwnProperty.call(patch, 'lastPayload')) runtimePatch.lastPayload = patch.lastPayload;
            if (Object.prototype.hasOwnProperty.call(patch, 'lastUpdatedBy')) runtimePatch.lastUpdatedBy = patch.lastUpdatedBy;
            if (Object.prototype.hasOwnProperty.call(patch, 'lastMessageIndex')) runtimePatch.lastMessageIndex = patch.lastMessageIndex;

            runtimePatch.updatedAt = Object.prototype.hasOwnProperty.call(patch, 'updatedAt')
                ? patch.updatedAt
                : Date.now();

            // 当用户在编辑器里改了“初始值”但没有显式传 state 时，
            // 默认把当前会话状态重置为最新初始值，避免仍显示旧状态。
            if (hasInitialStateRawPatch && !hasStatePatch) {
                runtimePatch.state = '';
                runtimePatch.lastPayload = '';
                runtimePatch.lastUpdatedBy = '';
                runtimePatch.lastMessageIndex = null;
            }

            this._upsertSessionRuntime(
                current.id,
                runtimePatch,
                nextDefinition.initialState || {},
                { touchUpdatedAt: false }
            );
        }

        return this.getItemById(current.id);
    }

    removeItem(id) {
        const list = this._ensureCache();
        const idx = list.findIndex(item => String(item.id) === String(id));
        if (idx < 0) return false;
        list.splice(idx, 1);
        this._commit();
        this._removeSessionRuntime(id);
        this._markDeletedItemId(id);
        return true;
    }

    clearItemHistory(id, field, throughIndex) {
        const item = this.getItemById(id);
        if (!item || !Number.isInteger(throughIndex) || throughIndex < -1) return false;
        if (!Array.isArray(item.state[field]) || !item.state[field].length) return false;
        let state = { ...item.state, [field]: [] };
        if (item.processorMode === 'funds') {
            if (field !== '收支记录') return false;
            const balance = this._rebuildFundState(item.state).当前资金;
            state = this._rebuildFundState({ ...state, 初始资金: balance, 收支事由: '' });
        }
        const checkpoint = { throughIndex, state };
        this._upsertSessionRuntime(id, this._checkpointRuntime(checkpoint), item.initialState, { replace: true });
        return true;
    }

    _checkpointRuntime(checkpoint) {
        return { checkpoint, state: this._clone(checkpoint.state), lastUpdatedBy: 'clear_history', updatedAt: Date.now() };
    }

    clearItemSessionData(id) {
        const list = this._ensureCache();
        const exists = list.some(item => String(item.id) === String(id));
        if (!exists) return false;

        // 仅清理当前会话 runtime，保留全局条目定义。
        this._removeSessionRuntime(id);
        return true;
    }

    moveItem(id, direction = 'up') {
        const list = this._ensureCache();
        const idx = list.findIndex(item => String(item.id) === String(id));
        if (idx < 0) return false;

        const step = String(direction || '').toLowerCase() === 'down' ? 1 : -1;
        const targetIdx = idx + step;
        if (targetIdx < 0 || targetIdx >= list.length) return false;

        const [moved] = list.splice(idx, 1);
        list.splice(targetIdx, 0, moved);
        this._commit();
        return true;
    }

    findTagBlocksFromText(rawText, options = {}) {
        const sourceText = String(rawText || '');
        if (!sourceText) return [];
        const inlineOnly = options.inlineOnly === true;
        const blocks = [];

        this._getEffectiveDefinitions().forEach(item => {
            if (inlineOnly && item.inlineRenderEnabled === false) return;
            const safeTag = this._normalizeTagName(item.tagName || item.name, item.name);
            if (!safeTag) return;

            for (const block of findMofoTagBlocks(sourceText, safeTag)) {
                blocks.push({
                    ...block,
                    item: this._clone(item)
                });
            }
        });

        return blocks.sort((a, b) => a.index - b.index);
    }

    findTagMatchesFromText(rawText, options = {}) {
        const seen = new Set();
        const bubbleOnly = options.bubbleOnly === true;
        return this.findTagBlocksFromText(rawText).flatMap((block) => {
            const item = block.item;
            if (!item?.id || seen.has(item.id)) return [];
            if (bubbleOnly && item.bubbleRenderEnabled !== true) return [];
            seen.add(item.id);
            return [{
                id: item.id,
                name: item.name,
                tagName: item.tagName,
                changed: false
            }];
        });
    }

    buildItemHistoryFromTextBlocks(itemOrId, textBlocks = []) {
        const sourceItem = typeof itemOrId === 'string'
            ? this._getEffectiveDefinitions().find(item => String(item?.id || '') === String(itemOrId))
            : itemOrId;
        if (!sourceItem || typeof sourceItem !== 'object') return [];

        const item = this._normalizeItem(sourceItem);
        const safeTag = this._normalizeTagName(item.tagName || item.name, item.name);
        if (!safeTag) return [];

        const entries = Array.isArray(textBlocks) ? textBlocks : [];
        const history = [];
        const checkpoint = this._ensureSessionStateCache()[item.id]?.checkpoint;
        let nextState = this._clone(checkpoint?.state || item.initialState || {});

        entries.forEach((entry, fallbackIndex) => {
            const isObjectEntry = entry && typeof entry === 'object' && !Array.isArray(entry);
            const text = String(isObjectEntry ? (entry.text ?? entry.content ?? '') : (entry ?? ''));
            if (!text) return;

            const messageIndex = isObjectEntry && Number.isInteger(entry.messageIndex)
                ? entry.messageIndex
                : fallbackIndex;
            if (checkpoint && messageIndex <= checkpoint.throughIndex) return;
            let matched = false;
            let latestPayload = '';
            let transactionIndex = 0;
            for (const block of findMofoTagBlocks(text, safeTag)) {
                matched = true;
                latestPayload = block.payload;
                const parsedPatch = this._parsePayloadForItem(item, latestPayload, {});
                nextState = this._applyParsedPatchToState(item, nextState, parsedPatch, {
                    messageIndex,
                    transactionIndex,
                    carryForward: Boolean(checkpoint),
                    messageDateTime: isObjectEntry
                        ? (entry.messageDateTime ?? entry.dateTime ?? entry.timestamp ?? null)
                        : null,
                    source: 'history_rebuild'
                });
                transactionIndex += 1;
            }
            if (!matched) return;

            history.push({
                messageIndex,
                payload: this._normalizePayloadText(latestPayload),
                state: this._clone(nextState)
            });
        });

        return history;
    }

    renderTagBlock(block = {}, options = {}) {
        const item = block?.item;
        if (!item || item.inlineRenderEnabled === false) return null;
        const htmlTemplate = String(item.htmlTemplate || '').trim();
        if (!htmlTemplate) return null;
        const stateOverride = options?.state;
        const hasStateOverride = stateOverride && typeof stateOverride === 'object' && !Array.isArray(stateOverride);
        const state = hasStateOverride
            ? this._clone(stateOverride)
            : this._applyParsedPatchToState(
                item,
                item.initialState || {},
                this._parsePayloadForItem(item, block.payload, {}),
                options?.meta || {}
            );
        return {
            item: this._clone(item),
            state: this._clone(state),
            html: this.renderTemplate(htmlTemplate, state),
            cssText: String(item.cssText || '')
        };
    }

    applyTagUpdatesFromText(rawText, meta = {}) {
        const sourceText = String(rawText || '');
        if (!sourceText) return [];

        const list = this._getEffectiveDefinitions();
        if (list.length === 0) return [];
        const sessionMap = this._ensureSessionStateCache();

        const updates = [];
        let changed = false;

        list.forEach(item => {
            const safeTag = this._normalizeTagName(item.tagName || item.name, item.name);
            if (!safeTag) return;

            let matched = false;
            let latestPayload = '';
            let transactionIndex = 0;
            const currentRuntime = this._normalizeRuntimeRecord(
                sessionMap[item.id] || {},
                item.initialState || {},
                item.updatedAt || item.createdAt || null
            );
            const checkpoint = currentRuntime.checkpoint;
            if (checkpoint && Number.isInteger(meta.messageIndex) && meta.messageIndex <= checkpoint.throughIndex) return;
            let nextState = this._clone(currentRuntime.state || {});

            for (const block of findMofoTagBlocks(sourceText, safeTag)) {
                matched = true;
                latestPayload = block.payload;
                const parsedPatch = this._parsePayloadForItem(item, latestPayload, {});
                nextState = this._applyParsedPatchToState(item, nextState, parsedPatch, {
                    ...meta,
                    carryForward: Boolean(checkpoint),
                    transactionIndex
                });
                transactionIndex += 1;
            }

            if (!matched) return;

            const currentStateText = JSON.stringify(currentRuntime.state || {});
            const nextStateText = JSON.stringify(nextState || {});
            const nextRuntime = this._normalizeRuntimeRecord({
                checkpoint,
                state: nextState,
                lastPayload: this._normalizePayloadText(latestPayload),
                lastUpdatedBy: String(meta.source || 'assistant'),
                lastMessageIndex: Number.isInteger(meta.messageIndex) ? meta.messageIndex : null,
                updatedAt: Date.now()
            }, item.initialState || {}, Date.now());
            sessionMap[item.id] = this._clone(nextRuntime);

            changed = true;
            updates.push({
                id: item.id,
                name: item.name,
                tagName: safeTag,
                changed: currentStateText !== nextStateText,
                state: this._clone(nextRuntime.state)
            });
        });

        if (changed) {
            this._commitSessionState();
        }

        return updates;
    }

    rebuildSessionStateFromTextBlocks(textBlocks = [], meta = {}) {
        const list = this._ensureCache();
        const blocks = (Array.isArray(textBlocks) ? textBlocks : [])
            .map((entry, index) => {
                const isObjectEntry = entry && typeof entry === 'object' && !Array.isArray(entry);
                return {
                    text: String(isObjectEntry ? (entry.text ?? entry.content ?? '') : (entry ?? '')),
                    messageIndex: isObjectEntry && Number.isInteger(entry.messageIndex)
                        ? entry.messageIndex
                        : (Number.isInteger(meta.messageIndexOffset) ? meta.messageIndexOffset + index : index),
                    messageDateTime: isObjectEntry
                        ? (entry.messageDateTime ?? entry.dateTime ?? entry.timestamp ?? null)
                        : null
                };
            })
            .filter(entry => entry.text);
        if (list.length === 0) return [];

        const sessionMap = this._ensureSessionStateCache();
        let changed = false;
        list.forEach(item => {
            if (!item?.id) return;
            if (Object.prototype.hasOwnProperty.call(sessionMap, item.id)) {
                const checkpoint = sessionMap[item.id]?.checkpoint;
                if (checkpoint) {
                    // Deleted floors can be reused by new messages.
                    if (Number.isInteger(meta.chatLength)) {
                        checkpoint.throughIndex = Math.min(checkpoint.throughIndex, meta.chatLength - 1);
                    }
                    sessionMap[item.id] = this._checkpointRuntime(checkpoint);
                } else delete sessionMap[item.id];
                changed = true;
            }
        });
        if (changed) {
            this._commitSessionState();
        }

        const updates = [];
        blocks.forEach((entry) => {
            const nextUpdates = this.applyTagUpdatesFromText(entry.text, {
                source: String(meta.source || 'current_chat_rebuild'),
                messageIndex: entry.messageIndex,
                messageDateTime: entry.messageDateTime
            });
            if (Array.isArray(nextUpdates) && nextUpdates.length > 0) {
                updates.push(...nextUpdates);
            }
        });
        return updates;
    }

    rebuildProcessorSessionStateFromTextBlocks(processorMode, textBlocks = [], meta = {}) {
        const normalizedMode = this._normalizeProcessorMode(processorMode, '');
        if (!normalizedMode) return [];
        const processorItems = this._getEffectiveDefinitions().filter(item =>
            this._normalizeProcessorMode(item?.processorMode, '') === normalizedMode
        );
        if (processorItems.length === 0) return [];

        const sessionMap = this._ensureSessionStateCache();
        const updates = [];
        let changed = false;
        processorItems.forEach((item) => {
            const history = this.buildItemHistoryFromTextBlocks(item, textBlocks);
            const latest = history[history.length - 1] || null;
            const hadRuntime = Object.prototype.hasOwnProperty.call(sessionMap, item.id);
            const currentRuntime = this._normalizeRuntimeRecord(
                sessionMap[item.id] || {},
                item.initialState || {},
                item.updatedAt || item.createdAt || null
            );
            const checkpoint = currentRuntime.checkpoint;
            const nextState = latest?.state || this._clone(checkpoint?.state || item.initialState || {});
            const currentStateText = JSON.stringify(currentRuntime.state || {});
            const nextStateText = JSON.stringify(nextState || {});
            const runtimeChanged = currentStateText !== nextStateText
                || String(currentRuntime.lastPayload || '') !== String(latest?.payload || '')
                || currentRuntime.lastMessageIndex !== (Number.isInteger(latest?.messageIndex) ? latest.messageIndex : null)
                || (!latest && hadRuntime && !checkpoint);

            if (latest) {
                sessionMap[item.id] = this._normalizeRuntimeRecord({
                    checkpoint,
                    state: nextState,
                    lastPayload: latest.payload || '',
                    lastUpdatedBy: String(meta.source || 'processor_rebuild'),
                    lastMessageIndex: Number.isInteger(latest.messageIndex) ? latest.messageIndex : null,
                    updatedAt: Date.now()
                }, item.initialState || {}, Date.now());
            } else if (checkpoint) {
                if (runtimeChanged) sessionMap[item.id] = this._checkpointRuntime(checkpoint);
            } else if (Object.prototype.hasOwnProperty.call(sessionMap, item.id)) {
                delete sessionMap[item.id];
            }

            if (runtimeChanged) changed = true;
            updates.push({
                id: item.id,
                name: item.name,
                tagName: item.tagName,
                changed: runtimeChanged,
                state: this._clone(nextState)
            });
        });

        if (changed) this._commitSessionState();
        return updates;
    }

    clearCache() {
        this._cache = null;
        this._sessionStateCache = null;
        this._sessionCacheToken = '';
    }
}
