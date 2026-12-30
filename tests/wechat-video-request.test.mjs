import assert from 'node:assert/strict';
import test from 'node:test';
import { ChatView } from '../apps/wechat/chat-view.js';
import { buildSnapshot, sessionKey, createHosting, deliver } from '../config/offline-wechat.js';

test('offline snapshots use the selected chat, approved memory and ordered prompt slots', async t => {
    const { view, context } = fixture(t, 'rules');
    view._getOnlineOverridePrompt = () => 'first';
    view.app.wechatData.getMessages = () => [{from: 'me', type:'text', content: 'hello'}];
    window.VirtualPhone.apiManager = { _createPhoneRequestSignal: appName => ({ appName }) };
    window.VirtualPhone.worldbookManager = { appendWorldbookMessages: list => list.push({role:'system', content:'book'}) };
    const memory = { Storage: { getCurrentSessionId: () => 'a' }, getPhoneContext: ({permissions}) => {
        assert.equal(permissions.appName, 'wechat');
        return { summary: ['summary'], tables: [], prompts: [] };
    }};
    const [target] = await buildSnapshot({...view.app, chatView:view}, context, ['chat'], window.VirtualPhone, memory, () => {});
    assert.equal(target.slots[0][0], 'first');
    assert.equal(target.slots[4][0], 'summary');
    assert.equal(target.slots[5][0], 'book');
    assert.match(target.slots[7].join(''), /hello/);
    assert.deepEqual(target.slots.slice(8,10), [['rules'], []]);
});

test('empty saved chats keep the same hosting identity before and after the first story message',()=>{
    const empty={chatId:'story',characterId:0,chatMetadata:{},chat:[]};
    assert.ok(sessionKey(empty));
    assert.equal(sessionKey({...empty,chatId:null,getCurrentChatId:()=> 'story'}),sessionKey(empty));
    assert.equal(sessionKey(empty),sessionKey({...empty,chat:[{mes:'first'}]}));
    assert.equal(sessionKey(empty),sessionKey({...empty,chatId:null,chatMetadata:{file_name:'story'}}));
    assert.ok(sessionKey({...empty,characterId:null,groupId:'group'}));
    for(const change of [{chatId:''},{chatId:'default'},{characterId:null},{characterId:-1},{name2:'SillyTavern System'}]){
        assert.equal(sessionKey({...empty,...change}),'');
    }
});

test('lobby never contacts cloud and switching away during enter prevents delivery', async t => {
    const ctx = {chatId:'a',characterId:0,chatMetadata:{},chat:[{}],name2:'Alice'};
    let current = {...ctx,name2:'SillyTavern System'};
    assert.equal(sessionKey(current), '');
    assert.notEqual(sessionKey(ctx), sessionKey({...ctx,chatId:'b'}));
    let calls = 0;
    const prevWindow = globalThis.window;
    globalThis.window = {};
    t.after(() => { globalThis.window = prevWindow; });
    const old = globalThis.localStorage;
    t.after(() => { if (old) globalThis.localStorage = old; else delete globalThis.localStorage; });
    Object.defineProperty(globalThis,'localStorage',{configurable:true,writable:true,value:{getItem:()=>JSON.stringify({channel:'a'})}});
    t.mock.method(globalThis,'fetch',async () => {
        calls++; current = {};
        return {ok:true,json:async()=>({items:[{}]})};
    });
    const host = createHosting({context:()=>current,active:()=>true,storage:{get:()=> 'a'},prepare:()=>assert.fail()});
    await host.sync();
    assert.equal(calls,0);
    current = ctx;
    await host.sync();
    assert.equal(calls,1);
});

test('delivery is idempotent and rejects stale floors, unauthorized senders and financial tags', () => {
    const chat = {id:'a',name:'Alice'}, list = [];
    const app = {wechatData:{getChat:()=>chat,getMessages:()=>list,getContactByName:()=>null,addMessage:(_,m)=>list.push(m)},
        chatView:{_isBlockedSingleChat:()=>false,_shouldUseRealTimeForOnlineChat:()=>false,_wechatStoryClock:()=>({time:'09:00',timestamp:500})}};
    const item = {chat:'a',anchor:'x',sender:'Alice',text:'hello',at:1000,id:crypto.randomUUID()};
    const items = [{...item,sender:'other'},{...item,anchor:'y'},{...item,text:'[转账]'},item,item];
    assert.equal(deliver(app,{chat:[{},{}]},[{...chat,senders:['Alice']}],items,'x'),1);
    assert.equal(list[0].timestamp,500);
    assert.equal(list[0].realTimestamp,1000);
    assert.equal(list[0].tavernMessageIndex,1);
    assert.equal(chat.unread,1);
});

function fixture(t, defaultPrompt = '视频默认规则 {{user}} {{char}}') {
    const context = { name1: 'yuzuki', name2: 'Orion', chat: [] };
    const chat = { id: 'chat', name: 'Orion' };
    const storage = { get: () => undefined };
    const view = Object.create(ChatView.prototype);
    view.app = {
        storage, currentChat: chat,
        wechatData: {
            getUserInfo: () => ({ name: 'yuzuki' }), getChatList: () => [chat],
            getContactByName: () => null, getContacts: () => [],
            getCustomEmojis: () => [], getMessages: () => []
        }
    };
    view._getGroupChatParticipants = () => [];
    for (const method of [
        '_buildSingleChatContactProfileHeader', '_buildWechatPersonalImageTagInfo',
        '_getOnlineOverridePrompt', '_buildPhoneCallHistoryContextForSingleChat',
        '_buildPhoneSmsHistoryContextForSingleChat', '_buildSingleChatMomentsContext'
    ]) view[method] = () => '';
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    t.after(() => {
        globalThis.window = previousWindow;
        globalThis.document = previousDocument;
    });
    globalThis.window = {
        SillyTavern: { getContext: () => context },
        VirtualPhone: { storage, promptManager: { getPromptForFeature: () => defaultPrompt } }
    };
    globalThis.document = { getElementById: () => null };
    return { view, context };
}

test('video request keeps multiline current input outside assistant history and uses only selected rules', async t => {
    const { view, context } = fixture(t);
    let sent;
    view.sendToAIHidden = async (prompt, ctx, mode, signal, target, options) => {
        sent = await view.buildMessagesArray(prompt, ctx, mode, target, options);
        return '<wechat>收到</wechat>';
    };
    const history = [
        { from: 'Orion', text: '[soft chuckle] 开始测试。' },
        { from: 'me', text: '上一轮用户说的话' },
        { from: 'Orion', text: '好的' },
        { from: 'me', text: '现在测一下请求结构咯' },
        { from: 'me', text: '看看请求顺序是否合理' }
    ];
    await view.sendCallMessageToAI('现在测一下请求结构咯\n看看请求顺序是否合理', 'Orion', history, 'video');
    const assistant = sent.at(-2);
    assert.equal(assistant.role, 'assistant');
    assert.equal(assistant.content, '【本次微信视频通话记录】\n通话记录：\nyuzuki：主动拨打微信视频通话\nOrion: [soft chuckle] 开始测试。\nyuzuki: 上一轮用户说的话\nOrion: 好的');
    assert.deepEqual(sent.at(-1), {
        role: 'user', name: 'USER (系统指令)', isPhoneMessage: true,
        content: '【本次微信视频通话记录-最后发送消息】\nyuzuki：现在测一下请求结构咯\nyuzuki：看看请求顺序是否合理\n=====\n视频默认规则 yuzuki Orion'
    });
    assert.equal(sent.filter(item => item.role === 'user').length, 1);
    assert.equal(history.length, 5);
    assert.equal(context.name1, 'yuzuki');
});

test('video prompt uses the contact real name when the chat uses another name', async t => {
    const { view, context } = fixture(t);
    view.app.wechatData.getContactByName = () => ({ name: 'Orion', realName: '沈止戈' });
    const sent = await view.buildMessagesArray('你好', context, 'video', view.app.currentChat.id);
    assert.ok(sent.at(-1).content.endsWith('视频默认规则 yuzuki 沈止戈'));
});

test('video request keeps every bubble and multiline input in the final user message', async t => {
    const { view, context } = fixture(t);
    let sent;
    view.sendToAIHidden = async (prompt, ctx, mode, signal, target, options) => {
        sent = await view.buildMessagesArray(prompt, ctx, mode, target, options);
        return '<wechat>收到</wechat>';
    };
    const history = [
        { from: 'me', text: '再试一下' },
        { from: 'Orion', text: '好，你继续。' },
        { from: 'me', text: '再试一下' },
        { from: 'me', text: '已删除内容', isDeleted: true },
        { from: 'me', text: '第一行\n\n第二行' },
        { from: 'me', text: '最后一句' }
    ];
    await view.sendCallMessageToAI('再试一下\n第一行\n\n第二行\n最后一句', 'Orion', history, 'video');
    assert.equal(sent.at(-2).content,
        '【本次微信视频通话记录】\n通话记录：\nyuzuki：主动拨打微信视频通话\nyuzuki: 再试一下\nOrion: 好，你继续。');
    assert.equal(sent.at(-1).content,
        '【本次微信视频通话记录-最后发送消息】\nyuzuki：再试一下\nyuzuki：第一行\nyuzuki：第二行\nyuzuki：最后一句\n=====\n视频默认规则 yuzuki Orion');
    assert.equal(history.length, 6);
    assert.equal(context.name1, 'yuzuki');
});

test('outgoing video decision reaches message assembly without undefined variables or extra rules', async t => {
    const { view } = fixture(t);
    let sent;
    view.sendToAIHidden = async (prompt, context, mode, signal, target, options) => {
        sent = await view.buildMessagesArray(prompt, context, mode, target, options);
        return '<wechat>接听\n你好</wechat>';
    };
    assert.equal((await view.askAIForCallDecision('video', 'Orion')).action, 'answer');
    assert.equal(sent.at(-1).content, '【本次微信视频通话记录-最后发送消息】\nyuzuki：主动拨打微信视频通话\n=====\n视频默认规则 yuzuki Orion');
    assert.equal(sent.filter(item => item.role === 'user').length, 1);
    assert.equal(sent.some(item => item.role === 'assistant'), false);
});

test('incoming video history names the character as initiator', async t => {
    const { view } = fixture(t);
    let options;
    view.sendToAIHidden = async (_prompt, _context, _mode, _signal, _target, value) => {
        options = value;
        return '<wechat>你好</wechat>';
    };
    await view.sendCallMessageToAI('你好', 'Orion', [{ from: 'me', text: '你好' }], 'video', { initiator: 'Orion' });
    assert.equal(options.videoCallHistory, 'Orion：主动拨打微信视频通话');
});
