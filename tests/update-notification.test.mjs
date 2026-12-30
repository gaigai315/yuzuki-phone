import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const updateLog = JSON.parse(fs.readFileSync(new URL('../update-log.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
const indexSource = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8');

test('version 1.7.4 includes offline hosting and lobby removal', () => {
    assert.equal(manifest.version, '1.7.4');
    assert.ok(indexSource.includes("const ST_PHONE_VERSION = '1.7.4';"));
    assert.deepEqual(Object.keys(updateLog.versions), ['1.7.4']);
    const current = updateLog.versions['1.7.4'];
    assert.equal(current.date, '2026-12-30');
    assert.equal(current.items.length, 2);
    assert.match(current.items[0], /现实模式.*原线上模式.*离线托管.*关闭酒馆.*微信.*对应会话/);
    assert.match(current.items[1], /移除.*旧版大厅/);
    assert.match(indexSource, /if \(!notes\?\.items\?\.length\) return false;/);
});

test('local update announcements are acknowledged by version and date', () => {
    assert.match(indexSource, /function normalizeUpdateLogEntry\(version, entry\)/);
    assert.match(indexSource, /phone-update-announcement-seen-release/);
    assert.match(indexSource, /const announcementId = `\$\{ST_PHONE_VERSION\}@\$\{String\(notes\?\.date/);
    assert.match(indexSource, /rememberValue: announcementId/);
    assert.match(indexSource, /options\.rememberValue \|\| version/);
});

test('fallback announcement matches the current update log', () => {
    const block = indexSource.match(/const ST_PHONE_CURRENT_UPDATE = \{\s*version: ST_PHONE_VERSION,\s*date: '([^']*)',\s*items: (\[[\s\S]*?\])\s*\};/);
    assert.ok(block);
    assert.deepEqual({ date: block[1], items: JSON.parse(block[2]) }, updateLog.versions[manifest.version]);
});
