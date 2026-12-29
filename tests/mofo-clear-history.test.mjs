import test from 'node:test';
import assert from 'node:assert/strict';
import { MofoData } from '../apps/mofo/mofo-data.js';

function setup(processorMode = '') {
    const values = new Map([['mofo_generators', [{
        id: 'a', name: '账本', tagName: '账本', processorMode, initialState: {}
    }]]]);
    return new MofoData({
        get: (key, fallback) => structuredClone(values.get(key) ?? fallback),
        set: (key, value) => values.set(key, structuredClone(value)),
        getStorageKey: () => 'chat'
    });
}

test('funds carry forward once across reload, replay and rollback', () => {
    const data = setup('funds');
    const state = () => data.getItemById('a').state;
    const blocks = [
        '<账本>{"姓名":"林","初始资金":100,"金额":-12.34,"事由":"旧账"}</账本>',
        '<账本>初始资金：100\n本次收支：+5.00</账本>'
    ];
    data.rebuildSessionStateFromTextBlocks(blocks.slice(0, 1));
    assert.equal(data.clearItemHistory('a', '收支记录', 0), true);
    data.clearCache();
    data.rebuildProcessorSessionStateFromTextBlocks('funds', blocks.slice(0, 1));
    assert.equal(state().初始资金, 87.66);
    assert.equal(state().角色姓名, '林');
    assert.equal(state().累计支出, 0);
    assert.deepEqual(state().日期分组, []);
    assert.ok(!JSON.stringify(state()).includes('旧账'));
    data.rebuildProcessorSessionStateFromTextBlocks('funds', blocks);
    assert.equal(state().当前资金, 92.66);
    data.rebuildSessionStateFromTextBlocks(blocks);
    assert.equal(state().流水数量, 1);
    assert.equal(state().当前资金, 92.66);
    data.rebuildSessionStateFromTextBlocks(blocks.slice(0, 1));
    assert.equal(state().当前资金, 87.66);
});

test('other templates retain unrelated fields and lists', () => {
    const data = setup();
    const text = '<账本>{"积分":9,"记录":[1],"物品":[2]}</账本>';
    data.applyTagUpdatesFromText(text, { messageIndex: 0 });
    assert.equal(data.clearItemHistory('a', '积分', 0), false);
    assert.equal(data.clearItemHistory('a', '记录', 0), true);
    data.rebuildSessionStateFromTextBlocks([text]);
    assert.deepEqual(data.getItemById('a').state, { 积分: 9, 记录: [], 物品: [2] });
});
