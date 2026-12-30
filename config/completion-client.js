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

export function completionBody({ model, messages, temperature, maxTokens, stream, stop }) {
    return { model, messages, temperature, max_tokens: maxTokens, stream, stop };
}

export function postCompletion(url, headers, body, signal, redirect) {
    return fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal, redirect });
}

export class CompletionReader {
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

    async _readUniversalStream(body, logPrefix = '', onResponseChunk = null, onStreamEnd = null, source = '') {
        let readChunk = await this._getTavernStreamReader?.(source);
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
            if (source === 'offline' && isSseResponse && !reachedProtocolEnd && !parsed.sawTerminalEvent && !parsed.finishReason) {
                throw new Error('流式传输中断');
            }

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
