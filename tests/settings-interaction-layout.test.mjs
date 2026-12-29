import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const settingsSource = fs.readFileSync(new URL('../apps/settings/settings-app.js', import.meta.url), 'utf8');

test('interaction help is always visible above the interaction fold', () => {
    const helpIndex = settingsSource.indexOf('<div data-settings-interaction-help class="yzp-settings-interaction-help">');
    const interactionFoldIndex = settingsSource.indexOf('<details data-settings-section="interaction"');
    assert.ok(helpIndex >= 0, 'standalone interaction help should exist');
    assert.ok(interactionFoldIndex > helpIndex, 'standalone help should render before the interaction fold');
    assert.match(
        settingsSource,
        /#tab-general > \.yzp-settings-interaction-help\s*\{/
    );
    assert.match(
        settingsSource,
        /data-settings-interaction-help[\s\S]*?<strong>使用说明：<\/strong>[\s\S]*?1\. 开启“剧情模式”或“现实模式”，二选一[\s\S]*?2\. 剧情模式下，酒馆正文与小手机微信内容互通[\s\S]*?3\. 现实模式下，小手机内容不与正文互通，默认同步现实时间，也可切换为剧情时间。[\s\S]*?4\. 线上注入设置不分“剧情模式”或“现实模式”模式，仅为使用小手机上聊天时设置。/
    );
    assert.doesNotMatch(settingsSource, /📡 互动方式/);
    assert.match(
        settingsSource,
        /data-settings-interaction-mode-controls[\s\S]*?id="setting-wechat-interop-mode"/
    );
    assert.match(
        settingsSource,
        /interactionContent\.prepend\(interactionModeControls\)/
    );
    assert.doesNotMatch(settingsSource, /operationSection\?\.querySelector\('\[data-settings-interaction-help\]'\)/);
});

test('online mode and its dependent controls live in an independent fold', () => {
    assert.match(
        settingsSource,
        /data-settings-online-mode-controls[\s\S]*?<div class="setting-label">启用现实模式<\/div>[\s\S]*?id="setting-wechat-online-only-mode"[\s\S]*?\$\{wechatOnlineControlsHtml\}/
    );
    assert.match(
        settingsSource,
        /data-settings-section="online-mode"[\s\S]*?<span>📱 现实模式设置<\/span>[\s\S]*?data-settings-online-mode-content/
    );
    assert.match(
        settingsSource,
        /onlineModeContent\.prepend\(onlineModeControls\)/
    );
});

test('operation settings occupy the former offline section position', () => {
    assert.match(
        settingsSource,
        /data-settings-section="operation"[\s\S]*?<span>⚙️ 操作设置<\/span>/
    );
    assert.match(
        settingsSource,
        /generalTab\.insertBefore\(interactionSection, operationSection\);[\s\S]*generalTab\.insertBefore\(onlineModeSection, onlineInjectionSection\);[\s\S]*generalTab\.insertBefore\(operationSection, onlineInjectionSection\.nextSibling\);/
    );
});

test('interop defaults offline injections on without overwriting later user choices', () => {
    assert.match(settingsSource, /const WECHAT_INITIAL_ENABLED_OFFLINE_KEYS = WECHAT_OFFLINE_INJECTION_TOGGLE_KEYS\.slice\(0, 3\)/);
    assert.match(settingsSource, /WECHAT_OFFLINE_INJECTION_USER_SET_SUFFIX = '-user-set'/);
    assert.match(
        settingsSource,
        /await this\._ensureInitialWechatOfflineInjectionToggles\(\);[\s\S]*?resetWechatOnlineProactiveSessionTimer/
    );
    assert.match(
        settingsSource,
        /_saveWechatOfflineInjectionToggle\(key, enabled\)[\s\S]*?WECHAT_OFFLINE_INJECTION_USER_SET_SUFFIX[\s\S]*?this\.storage\.set\(key, !!enabled\)/
    );
    assert.doesNotMatch(settingsSource, /_disableWechatOfflineInjectionToggles/);
    assert.doesNotMatch(
        settingsSource,
        /现实模式切换[\s\S]*?this\.storage\.set\('offline-wechat-prompt-enabled', false\)/
    );
});
