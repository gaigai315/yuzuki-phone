import test from 'node:test';
import assert from 'node:assert/strict';
import { TtsManager } from '../config/tts-manager.js';
import { ChatView } from '../apps/wechat/chat-view.js';
import { hideElevenLabsTags } from '../config/elevenlabs-tags.js';

test('ElevenLabs catalog filters speech models and follows account voice pagination', async () => {
    const manager = new TtsManager();
    manager._getRawFetch = () => async (url, options) => {
        assert.equal(options.headers['xi-api-key'], 'test');
        const { pathname, searchParams } = new URL(url);
        if (pathname === '/v1/models') return Response.json([
            { model_id: 'speech', can_do_text_to_speech: true }, { model_id: 'other' }
        ]);
        assert.equal(pathname, '/v2/voices');
        const second = searchParams.has('next_page_token');
        return Response.json({
            voices: [{ name: second ? 'Two' : 'One', voice_id: second ? '2' : '1' }],
            has_more: !second, next_page_token: second ? null : 'next'
        });
    };
    const { models, voices } = await manager.fetchElevenLabsCatalog('test');
    assert.deepEqual(models.map(m => m.value), ['speech']);
    assert.deepEqual(voices.map(v => v.label), ['One', 'Two']);
});

test('a leading audio cue survives call parsing and reaches the official speech request', async () => {
    const view = Object.create(ChatView.prototype);
    const source = '[whispers] 我在这里。[laughs]';
    const [entry] = view._parseCallReplyEntries(source, { contactName: '小夏' });
    assert.equal(entry.text, source);
    assert.equal(hideElevenLabsTags(entry.text), '我在这里。');
    assert.equal(hideElevenLabsTags('[图片] [API] [laughs](url)'), '[图片] [API] [laughs](url)');
    const manager = new TtsManager({ get: key => key === 'phone-tts-elevenlabs-key' ? 'test' : '' });
    manager._getRawFetch = () => async (url, options) => {
        assert.equal(url, 'https://api.elevenlabs.io/v1/text-to-speech/test-voice');
        assert.equal(options.headers['xi-api-key'], 'test');
        assert.deepEqual(JSON.parse(options.body), { text: source, model_id: 'eleven_v4' });
        return new Response(new Uint8Array([255, 251, 0, 0]), { headers: { 'Content-Type': 'audio/mpeg' } });
    };
    URL.revokeObjectURL(await manager.requestTTS(entry.text, { provider: 'elevenlabs', voice: 'test-voice' }));
});
