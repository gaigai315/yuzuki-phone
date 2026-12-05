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
// 手机外壳
import { PHONE_CONFIG } from '../config/apps.js';
import { prepareWechatBackground } from './background-ready.js?v=20261110-wechat-background';
import { patchWechatMainShell } from './wechat-main-shell.js?v=20261114';

export class PhoneShell {
    constructor() {
        this.container = null;
        this.screen = null;
        this.isVisible = false;
        this.currentApp = null;
        // 🎨 左滑关闭手势相关
        this.touchStartX = 0;
        this.touchStartY = 0;
        this.touchCurrentX = 0;
        this.isSwiping = false;
        this.swipeThreshold = 80; // 滑动触发阈值
        // 🔋 电池状态
        this.batteryLevel = 85;
        this.isCharging = false;
        // 🔥 视觉历史栈（滑动返回用）
        this.viewHistory = [];
        // 🔔 通知队列管理
        this.notificationQueue = [];
        this.isShowingNotification = false;
        this.currentNotificationData = null;
        this._lastStatusBarStoryTime = null;
    }

    createInPanel(panelContainer) {
        if (!panelContainer) {
            console.error('❌ 面板容器不存在');
            return;
        }

        this.container = document.createElement('div');
        this.container.className = 'phone-in-panel';

        this.container.innerHTML = `
    <div class="phone-body-panel">
        <!-- 🔥 华为风格：左上角药丸摄像头 -->
        <div class="phone-punch-hole"></div>

        <!-- 🔥 新状态栏：时间在左，信号电量在右 -->
        <div class="phone-statusbar">
            <div class="statusbar-left">
                <span class="time">${this.getCurrentTime()}</span>
            </div>
            <div class="statusbar-right">
                <!-- Wi-Fi 信号 -->
                <div class="phone-wifi-signal" role="img" aria-label="Wi-Fi 已连接">
                    <i class="fa-solid fa-wifi" aria-hidden="true"></i>
                </div>
                <!-- 🔋 横向电池：百分比显示在电池槽内 -->
                <div class="battery-icon" id="battery-icon" aria-label="电量 ${this.batteryLevel}%">
                    <div class="battery-body">
                        <div class="battery-level" id="battery-level" style="width: ${this.batteryLevel}%"></div>
                        <span class="battery-text" id="battery-text">${this.batteryLevel}</span>
                    </div>
                    <div class="battery-head"></div>
                </div>
            </div>
        </div>

        <div class="phone-screen" id="phone-screen"></div>
    </div>
`;

        panelContainer.appendChild(this.container);
        this.screen = this.container.querySelector('.phone-screen');
        this.syncHomeLayoutChromeClass();

        this.bindPanelEvents();
        this.bindSwipeGesture();
        this.bindTimeUpdateEvent();
        this.startClock();
        this.initBattery();  // 🔋 初始化电池

        return this.container;
    }

    bindTimeUpdateEvent() {
        if (this._timeUpdateEventBound) return;
        this._timeUpdateEventBound = true;
        window.addEventListener('phone:timeUpdated', () => {
            this.updateStatusBarTime();
        });
    }

    // 🔋 初始化电池API
    async initBattery() {
        try {
            // 尝试使用真实电池API
            if ('getBattery' in navigator) {
                const battery = await navigator.getBattery();
                console.log('🔋 电池API已连接:', battery.level * 100 + '%', battery.charging ? '充电中' : '未充电');
                this.updateBatteryDisplay(battery.level * 100, battery.charging);

                // 监听电池变化
                battery.addEventListener('levelchange', () => {
                    this.updateBatteryDisplay(battery.level * 100, battery.charging);
                });
                battery.addEventListener('chargingchange', () => {
                    this.updateBatteryDisplay(battery.level * 100, battery.charging);
                });
            } else {
                // 不支持Battery API，显示模拟电量
                console.log('🔋 浏览器不支持Battery API，使用模拟值');
                this.updateBatteryDisplay(78, false);  // 显示78%
            }
        } catch (e) {
            // 出错时显示模拟电量
            console.warn('🔋 电池API错误:', e);
            this.updateBatteryDisplay(78, false);  // 显示78%
        }
    }

    // 🔋 更新电池显示
    updateBatteryDisplay(level, charging) {
        const parsedLevel = Number(level);
        const nextLevel = Number.isFinite(parsedLevel) ? Math.round(parsedLevel) : this.batteryLevel;
        this.batteryLevel = Math.min(100, Math.max(0, nextLevel));
        this.isCharging = Boolean(charging);

        const levelEl = this.container?.querySelector('.battery-level');
        const textEl = this.container?.querySelector('.battery-text');
        const iconEl = this.container?.querySelector('.battery-icon');

        if (levelEl) {
            levelEl.style.width = `${this.batteryLevel}%`;
        }
        if (textEl) {
            textEl.textContent = String(this.batteryLevel);
        }
        if (iconEl) {
            iconEl.classList.toggle('charging', this.isCharging);
            iconEl.classList.toggle('battery-low', this.batteryLevel <= 20);
            iconEl.classList.toggle('battery-medium', this.batteryLevel > 20 && this.batteryLevel <= 50);
            iconEl.setAttribute(
                'aria-label',
                `电量 ${this.batteryLevel}%${this.isCharging ? '，充电中' : ''}`
            );
        }
    }

    // 🎨 绑定左滑关闭手势
    bindSwipeGesture() {
        const phoneBody = this.container.querySelector('.phone-body-panel');
        if (!phoneBody) return;

        // 🔥 滑动目标变量（根据场景动态切换）
        let slideTarget = null;
        const resolveEditableHost = (node) => {
            if (!node || typeof node.closest !== 'function') return null;
            return node.closest('textarea, input, [contenteditable], [contenteditable="plaintext-only"]');
        };
        const isTextEditableElement = (el) => {
            if (!el) return false;
            const tag = String(el.tagName || '').toUpperCase();
            if (tag === 'TEXTAREA') {
                return !el.disabled && !el.readOnly;
            }
            if (tag === 'INPUT') {
                const type = String(el.type || '').toLowerCase() || 'text';
                const textInputTypes = new Set(['text', 'search', 'password', 'email', 'number', 'url', 'tel']);
                return textInputTypes.has(type) && !el.disabled && !el.readOnly;
            }
            return !!el.isContentEditable;
        };
        const resolveGestureControlHost = (node) => {
            if (!node || typeof node.closest !== 'function') return null;
            return node.closest('input[type="range"], [role="slider"], .phone-gesture-control, .games-2048-board, .honey-live-visibility-modal, #wechat-werewolf-preview-modal');
        };
        const resolveInteractiveHost = (node) => {
            if (!node || typeof node.closest !== 'function') return null;
            return node.closest('button, a, select, option, label, [role="button"], [role="tab"], [data-no-swipe-back]');
        };
        const allowsSwipeBackThroughControls = (node) => {
            return !!node?.closest?.('[data-swipe-back-through-controls="true"]');
        };
        const shouldBlockSwipeBackStart = (node) => {
            const interactiveHost = resolveInteractiveHost(node);
            if (!interactiveHost) return false;
            if (node.closest?.('[data-no-swipe-back]')) return true;
            return !allowsSwipeBackThroughControls(node);
        };
        const armSwipeClickGuard = () => {
            this._swipeClickGuardUntil = Date.now() + 1000;
        };
        const hasActiveSelection = () => {
            const selection = window.getSelection?.();
            return !!selection && !selection.isCollapsed && String(selection).length > 0;
        };

        phoneBody.addEventListener('click', (event) => {
            // Back handlers reuse native button logic through element.click().
            // Suppress only trusted trailing clicks from the completed swipe.
            if (!event.isTrusted) return;
            if (Date.now() >= Number(this._swipeClickGuardUntil || 0)) return;
            if (!event.target?.closest?.('.phone-screen')) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation?.();
        }, true);

        // 🔥 核心修复 1：移除屏幕宽度限制，全面接管虚拟手机的触摸滑动！
        phoneBody.addEventListener('touchmove', (e) => {
            const target = e.target;
            const touchEditableHost = resolveEditableHost(target);
            const activeEditableHost = resolveEditableHost(document.activeElement);
            const hasFocusedTextInput = !!(activeEditableHost
                && isTextEditableElement(activeEditableHost)
                && phoneBody.contains(activeEditableHost)
                && !allowsSwipeBackThroughControls(target));
            if (isTextEditableElement(touchEditableHost) || hasFocusedTextInput) return;
            if (resolveGestureControlHost(target) || shouldBlockSwipeBackStart(target)) return;

            // 动态判断当前手势是否是明显的水平滑动
            let isHorizontalSwipe = false;
            if (e.touches && e.touches.length > 0 && this.touchStartX !== undefined) {
                const deltaX = Math.abs(e.touches[0].clientX - this.touchStartX);
                const deltaY = Math.abs(e.touches[0].clientY - this.touchStartY);
                if (deltaX > deltaY && deltaX > 5) {
                    isHorizontalSwipe = true;
                }
            }

            // 🔥 绝杀：如果是水平右滑，立刻阻止浏览器原生行为，彻底修复平板端返回崩溃问题！
            if (isHorizontalSwipe) {
                if (e.cancelable) e.preventDefault();
                return;
            }

            // 垂直滑动时的可滚动区域白名单
            const scrollableAreas =[
                '#edit-contact-nai-uc-tags', '#user-nai-uc-tags-input',
                '.wechat-forward-list', '.wechat-forward-preview', '.wechat-forward-record-body', '.wechat-file-text-input',
                '.phone-story-image-preset',
                '.home-dashboard', '.home-app-cluster-scroll', '.yzp-home-app-grid',
                '.chat-messages', '#chat-input', '#voice-chat-messages', '#voice-chat-input', '#video-chat-messages', '#video-chat-input',
                '.quick-reply-panel', '.quick-time-column', '.emoji-panel', '.emoji-scroll',
                '.wechat-content', '.wechat-profile-edit-content', '.wechat-wallet-ledger-scroll', '.wechat-wallet-transfer-scroll', '.app-body', '.settings-app', '.app-name-custom-list', '.moments-list',
                '.yzp-frame-color-picker-overlay', '.yzp-frame-color-picker-dialog', '.yzp-frame-color-picker-body',
                '.wechat-moment-visibility-list', '.wechat-offline-friends-list',
                '#tab-memory', '.settings-app #tab-memory',
                '#tab-worldbook', '.phone-worldbook-settings',
                '#tab-lobby', '.settings-app #tab-lobby', '.phone-lobby-groups-list', '.phone-lobby-characters-list',
                '.contact-list', '.chat-list', '.diary-toc-list', '.diary-page-body', '.diary-photo-back',
                '.wangxiang-progress-popup', '.wangxiang-info-dialog-body', '.wangxiang-form-dialog-body',
                '.diary-settings-body', '.diary-edit-body', '.diary-import-body', '.diary-edit-textarea',
                '.music-settings-body',
                '.honey-gift-picker','.honey-live-gifts-list',
                '.honey-scene-desc', '#honey-ui-scene',
                '.honey-recommend-wrap', '.honey-content', '#honey-custom-video-list',
                '.honey-follow-video-modal-panel', '.honey-follow-video-modal-list',
                '.honey-recharge-modal', '.honey-recharge-panel','#honey-ui-scene-modal','.honey-scene-modal-card',
                '.honey-live-visibility-modal', '.honey-live-visibility-panel',
                '.honey-settings-content', '.honey-prompt-editor', '#honey-prompt-editor',
                '.honey-ai-error-body', '.honey-ai-error-response',
                '#wallet-eval-modal', '.wallet-eval-modal-panel', '.wallet-eval-modal-body', '.wallet-eval-reasoning',
                '.wechat-wallet-parse-error-overlay', '.wechat-wallet-parse-error-dialog', '.wechat-wallet-parse-error-body', '.wechat-wallet-parse-error-response',
                '.wechat-wallet-repayment-overlay', '.wechat-wallet-repayment-dialog', '.wechat-wallet-repayment-body', '.wechat-wallet-repayment-sources',
                '.weibo-app', '.weibo-tab-content', '.weibo-detail-posts', '.weibo-settings-content', '.weibo-detail-page-body',
                '.weibo-profile-wrapper', '.weibo-recommend-container', '.weibo-pull-refresh-indicator',
                '.weibo-forward-overlay', '.weibo-forward-dialog', '.weibo-forward-dialog-compose', '.weibo-forward-list',
                '.weibo-ai-parse-error-overlay', '.weibo-ai-parse-error-dialog', '.weibo-ai-parse-error-body', '.weibo-ai-parse-error-response',
                '.xapp-root', '.xapp-feed-scroll', '.xapp-chat-page', '.xapp-chat-list', '.xapp-dm-messages', '.xapp-detail-scroll', '.xapp-comments', '.xapp-profile-scroll', '.xapp-profile-posts', '.xapp-profile-edit-dialog', '.xapp-settings-scroll', '.xapp-settings-prompt', '.xapp-compose-scroll', '.xapp-compose-text',
                '.xapp-post-menu-overlay', '.xapp-post-menu-sheet',
                '.xapp-forward-overlay', '.xapp-forward-dialog', '.xapp-forward-list',
                '.xapp-ai-parse-error-overlay', '.xapp-ai-parse-error-dialog', '.xapp-ai-parse-error-body', '.xapp-ai-parse-error-response',
                '#wechat-weibo-preview-modal', '#wechat-weibo-preview-modal > div',
                '#wechat-x-preview-modal', '#wechat-x-preview-modal > div', '.wechat-x-preview-body',
                '#wechat-poker-preview-modal', '#wechat-poker-preview-modal > div', '.wechat-poker-preview-body',
                '#wechat-wangxiang-task-modal', '#wechat-wangxiang-task-modal > div', '.wechat-wangxiang-task-modal-body',
                '#wechat-werewolf-preview-modal', '#wechat-werewolf-preview-modal > div', '.wechat-werewolf-preview-body',
                '#wechat-undercover-preview-modal', '#wechat-undercover-preview-modal > div', '.wechat-undercover-preview-body',
                '.wechat-call-transcript-overlay', '.wechat-call-transcript-panel', '.wechat-call-transcript-body',
                '.phone-call-editor-overlay', '.phone-call-editor-dialog', '.phone-call-editor-text',
                '.wechat-image-prompt-editor-overlay', '.wechat-image-prompt-editor-dialog', '.wechat-image-prompt-editor-body', '.wechat-image-prompt-editor-textarea',
                '.wechat-contact-generation-error-overlay', '.wechat-contact-generation-error-dialog', '.wechat-contact-generation-error-body',
                '.phone-image-viewer-overlay', '.phone-image-viewer-stage',
                '.phone-image-viewer-workflow-picker', '.phone-image-viewer-workflow-dialog', '.phone-image-viewer-workflow-list',
                '#st-phone-update-modal', '.st-phone-update-dialog', '.st-phone-update-content', '.st-phone-update-list',
                '#st-phone-wechat-friend-request-modal', '#st-phone-wechat-friend-request-modal .st-phone-wechat-friend-request-panel',
                '#phone-time-format-info-modal', '.phone-time-format-info-dialog', '.phone-time-format-info-body',
                '#phone-image-preset-share-modal', '#phone-image-preset-share-modal > div', '#phone-image-preset-share-text',
                '#phone-image-preset-export-chooser', '.phone-image-preset-export-dialog', '.phone-image-preset-export-list',
                '#phone-image-comfyui-lora-modal', '.phone-image-comfyui-lora-dialog', '.phone-image-comfyui-lora-picker-list',
                '.phone-call-history-list', '.phone-call-main', '.phone-call-contacts', '.phone-call-contact-list',
                '.phone-sms-main', '.phone-sms-conversation-list', '.phone-sms-thread', '.phone-sms-thread-messages',
                '.phone-sms-new-overlay', '.phone-sms-new-sheet', '.phone-sms-new-message', '.phone-sms-new-recipient-options',
                '#phone-sms-popup-root', '.phone-sms-popup-dialog', '.phone-sms-popup-body',
                '.phone-call-transcript', '#phone-call-transcript-messages',
                '.phone-call-settings', '.phone-call-settings-body', '.phone-call-settings-section',
                '.phone-call-prompt-textarea', '#phone-call-call-prompt', '#phone-call-sms-prompt',
                '.phone-worldbook-entry-modal', '.phone-worldbook-entry-dialog', '.phone-worldbook-entry-list',
                '.weibo-clear-data-overlay', '.weibo-clear-data-dialog',
                '.phone-call-active', '.phone-call-messages', '#phone-call-messages', '.phone-call-bottom', '#phone-call-input',
                '.honey-live-gifts', '.honey-live-gifts-list', '.honey-live-bottom',
                '.mofo-app', '.mofo-list-col', '.mofo-detail-col',
                '.mofo-editor-overlay', '.mofo-editor-panel', '.mofo-editor-body',
                '.games-app', '.games-lobby-content', '.games-log', '.games-contact-list', '.games-settings-panel', '.games-ai-error-message',
                '.games-werewolf-chat', '.games-werewolf-chat-scroll', '.games-werewolf-contact-list', '.games-werewolf-invite-panel',
                '.games-werewolf-settings-panel', '.games-werewolf-settings-textarea',
                '.games-werewolf-user-speech', '.games-werewolf-night-targets', '.games-werewolf-wolf-chat', '.games-werewolf-record-panel',
                '.games-werewolf-record-overlay', '.games-werewolf-record-list', '.games-werewolf-record-item',
                '.games-undercover-home', '.games-undercover-settings-overlay', '.games-undercover-settings-panel', '.games-undercover-settings-textarea',
                '.games-undercover-start-choice-overlay', '.games-undercover-start-choice-panel',
                '.games-undercover-error-overlay', '.games-undercover-error-dialog', '.games-undercover-error-message',
                '.games-undercover-game-stage', '.games-undercover-chat-panel', '.games-undercover-chat-scroll',
                '.games-undercover-invite-overlay', '.games-undercover-invite-panel', '.games-undercover-contact-list',
                '.games-undercover-share-overlay', '.games-undercover-share-dialog', '.games-undercover-share-list',
                '.games-catbox-inventory-overlay', '.games-catbox-inventory-panel', '.games-catbox-inventory-list',
                '.games-catbox-coadopt-overlay', '.games-catbox-coadopt-panel', '.games-catbox-coadopt-list',
                '.games-catbox-letters-overlay', '.games-catbox-letter-paper', '.games-catbox-letter-list',
                '.album-body', '.album-grid', '.album-source-menu', '.album-preview-panel', '.album-story-settings-body',
                '.album-story-prompt-editor',
                '.album-story-browser-body', '.album-story-tags-input',
                '.album-image-picker-content', '.album-image-picker-grid', '.album-image-picker-menu',
                '.wangxiang-content-scroll',
                '.yzp-calendar-main', '.yzp-calendar-settings-body', '.yzp-calendar-prompt-editor',
                '.yzp-calendar-memo-list', '.yzp-calendar-add-sheet', '.yzp-calendar-month-sheet', '.yzp-calendar-detail-sheet', '.yzp-calendar-detail-body', '.yzp-calendar-memo-input', '.yzp-calendar-type-menu',
                '#phone-inline-reply-menu-pop', '.inline-reply-tabbar', '.inline-reply-page', '.mofo-page-scroll-body',
                '#mofo-list-wrap', '#mofo-preview-wrap', '.letter-mofo-column', '.letter-mofo-final'
            ];

            const isInScrollableArea = scrollableAreas.some(selector => target.closest(selector));

            // 如果垂直滑动且不在滚动区内，阻止整个网页被拉扯
            if (!isInScrollableArea && e.cancelable) {
                e.preventDefault();
            }
        }, { passive: false });

        // 触摸开始
        phoneBody.addEventListener('touchstart', (e) => {
            if (!e.target?.closest?.('.phone-screen')) {
                this.touchStartX = undefined;
                this.touchStartY = undefined;
                this.touchCurrentX = undefined;
                this.isSwiping = false;
                slideTarget = null;
                return;
            }

            // 🔥 核心修复：输入中（含光标拖拽手柄）时放弃全局滑动判断，避免抢占文本光标拖动
            const touchEditableHost = resolveEditableHost(e.target);
            const activeEditableHost = resolveEditableHost(document.activeElement);
            const hasFocusedTextInput = !!(activeEditableHost
                && isTextEditableElement(activeEditableHost)
                && phoneBody.contains(activeEditableHost)
                && !allowsSwipeBackThroughControls(e.target));
            if (isTextEditableElement(touchEditableHost) || hasFocusedTextInput || resolveGestureControlHost(e.target) || shouldBlockSwipeBackStart(e.target)) {
                this.touchStartX = undefined;
                return;
            }

            const touch = e.touches[0];
            this.touchStartX = touch.clientX;
            this.touchStartY = touch.clientY;
            this.touchCurrentX = touch.clientX;
            this.isSwiping = false;
            slideTarget = null;
        }, { passive: false });

        // 触摸移动
        phoneBody.addEventListener('touchmove', (e) => {
            if (!Number.isFinite(this.touchStartX) || !e.target?.closest?.('.phone-screen')) return;
            const touch = e.touches[0];
            this.touchCurrentX = touch.clientX;
            const deltaX = this.touchCurrentX - this.touchStartX;
            const deltaY = Math.abs(touch.clientY - this.touchStartY);

            // 🔥 计算相对于手机的位置
            const phoneRect = phoneBody.getBoundingClientRect();
            const relativeStartX = this.touchStartX - phoneRect.left;
            const relativeStartY = this.touchStartY - phoneRect.top;
            const phoneWidth = phoneRect.width;
            const phoneHeight = phoneRect.height;

            // 🔥 确保触摸起始点在手机屏幕内
            const isInsidePhone = relativeStartX >= 0 && relativeStartX <= phoneWidth &&
                                  relativeStartY >= 0 && relativeStartY <= phoneHeight;

            if (!isInsidePhone) return;

            // 🔥 修复卡死Bug：通过历史栈精准判断，防止底层垫片干扰
            const isHome = this.isAtHomeScreen();

            // 🔥 滑动条件：
            // - 主屏幕：从左边缘1/3区域开始右滑 → 关闭手机
            // - APP内：从左边缘1/2区域开始右滑 → 返回上一级
            const triggerZone = isHome ? phoneWidth / 3 : phoneWidth / 2;

            if (relativeStartX < triggerZone && deltaX > 20 && deltaX > deltaY) {
                // 标记滑动类型：主屏幕关闭手机，APP内返回
                this.isSwiping = true;
                this.swipeAction = isHome ? 'close' : 'back';
                e.stopPropagation();

                // 🔥 动态获取滑动目标：back时只滑动屏幕内容，close时滑动整个手机
                slideTarget = this.swipeAction === 'back'
                    ? (this.container.querySelector('.phone-view-current') || this.container.querySelector('.phone-screen > div'))
                    : phoneBody;

                // 🔥 阻止原生手势冲突
                if (e.cancelable) e.preventDefault();

                // 🔥 添加滑动视觉反馈
                if (slideTarget) {
                    if (this.swipeAction === 'back') this._showSwipePreviousLayer(slideTarget);
                    const progress = Math.min(deltaX / this.swipeThreshold, 1);
                    slideTarget.style.transform = `translate3d(${deltaX * 0.85}px, 0, 0)`;
                    // 只有关闭手机时才改变透明度
                    if (this.swipeAction === 'close') {
                        slideTarget.style.opacity = 1 - (progress * 0.5);
                    }
                }
            }
        }, { passive: false });

        // 触摸结束
        phoneBody.addEventListener('touchend', (e) => {
            if (!Number.isFinite(this.touchStartX)) return;
            const deltaX = this.touchCurrentX - this.touchStartX;

            // 🔥 保存引用，防止 setTimeout 回调时变量已被重置
            const target = slideTarget;
            const action = this.swipeAction;

            if (this.isSwiping && target && deltaX > this.swipeThreshold) {
                if (action === 'close') {
                    // 🔥 主屏幕：滑动关闭手机
                    target.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
                    target.style.transform = 'translate3d(100px, 0, 0)';
                    target.style.opacity = '0';

                    setTimeout(() => {
                        // 关闭抽屉
                        const drawerIcon = document.getElementById('phoneDrawerIcon');
                        const drawerPanel = document.getElementById('phone-panel');
                        if (drawerIcon && drawerPanel) {
                            drawerPanel.classList.remove('openDrawer', 'phone-panel-open', 'drawer-content', 'fillRight');
                            drawerPanel.classList.add('phone-panel-hidden');
                            drawerPanel.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important; position:absolute !important; width:0 !important; height:0 !important; overflow:hidden !important;';
                            window.dispatchEvent(new CustomEvent('phone:panelVisibility', { detail: { open: false } }));
                        }
                        // 重置样式
                        if (target) {
                            target.style.transition = '';
                            target.style.transform = '';
                            target.style.opacity = '';
                        }
                    }, 300);
                } else if (action === 'back') {
                    // 🔥 APP内：页面滑出屏幕右侧，像真实手机一样
                    armSwipeClickGuard();
                    target.style.transition = 'transform 0.25s ease-out';
                    target.style.transform = 'translate3d(100%, 0, 0)';

                    this._dispatchSwipeBackWithFallback(target);
                }
            } else if (this.isSwiping && target) {
                // 滑动距离不够，回弹恢复原位
                this._resetSwipeLayer(target, { animate: true, resetOpacity: action === 'close' });
            }

            this.isSwiping = false;
            this.swipeAction = null;
            slideTarget = null;
        }, { passive: true });

        phoneBody.addEventListener('touchcancel', () => {
            if (slideTarget) {
                this._resetSwipeLayer(slideTarget, { animate: true, resetOpacity: this.swipeAction === 'close' });
            }
            this.isSwiping = false;
            this.swipeAction = null;
            slideTarget = null;
        }, { passive: true });

        // Pointer 支持（PC端模拟）
        let pointerStartX = 0;
        let pointerStartY = 0;
        let pointerCurrentX = 0;
        let activeSwipePointerId = null;
        let isPointerDown = false;
        let pointerSlideTarget = null;

        const clearPointerSwipeState = () => {
            isPointerDown = false;
            this.isSwiping = false;
            this.swipeAction = null;
            pointerSlideTarget = null;
            activeSwipePointerId = null;
        };
        const cancelPointerSwipe = ({ animate = true } = {}) => {
            if (pointerSlideTarget) {
                this._resetSwipeLayer(pointerSlideTarget, {
                    animate,
                    resetOpacity: this.swipeAction === 'close'
                });
            }
            clearPointerSwipeState();
        };

        phoneBody.addEventListener('pointerdown', (e) => {
            if (e.pointerType && e.pointerType !== 'mouse') return;
            if (e.button !== undefined && e.button !== 0) return;
            if (isPointerDown || pointerSlideTarget) {
                cancelPointerSwipe({ animate: false });
            }
            if (!e.target?.closest?.('.phone-screen')) {
                return;
            }

            const pointerEditableHost = resolveEditableHost(e.target);
            if (isTextEditableElement(pointerEditableHost) || resolveGestureControlHost(e.target) || shouldBlockSwipeBackStart(e.target)) {
                return;
            }

            activeSwipePointerId = e.pointerId;
            pointerStartX = e.clientX;
            pointerStartY = e.clientY;
            pointerCurrentX = e.clientX;
            isPointerDown = true;
            pointerSlideTarget = null;
            this.isSwiping = false;
            this.swipeAction = null;
        });

        document.addEventListener('pointermove', (e) => {
            if (!isPointerDown || activeSwipePointerId !== e.pointerId) return;
            if (e.pointerType === 'mouse' && e.buttons === 0) {
                cancelPointerSwipe();
                return;
            }
            if (document.getElementById('phone-panel')?.classList?.contains('phone-panel-desktop-dragging')) {
                cancelPointerSwipe();
                return;
            }
            const deltaX = e.clientX - pointerStartX;
            const deltaY = Math.abs(e.clientY - pointerStartY);
            pointerCurrentX = e.clientX;

            const phoneRect = phoneBody.getBoundingClientRect();
            const relativeStartX = pointerStartX - phoneRect.left;
            const relativeStartY = pointerStartY - phoneRect.top;
            const phoneWidth = phoneRect.width;
            const phoneHeight = phoneRect.height;
            const isInsidePhone = relativeStartX >= 0 && relativeStartX <= phoneWidth &&
                                  relativeStartY >= 0 && relativeStartY <= phoneHeight;

            if (!isInsidePhone) return;

            const isHome = this.isAtHomeScreen();
            if (e.pointerType === 'mouse' && isHome) return;

            const triggerZone = e.pointerType === 'mouse'
                ? (isHome ? phoneWidth / 3 : phoneWidth / 2)
                : (isHome ? phoneWidth / 3 : phoneWidth / 2);

            if (hasActiveSelection()) {
                cancelPointerSwipe();
                return;
            }

            if (relativeStartX < triggerZone && deltaX > 18 && deltaX > deltaY) {
                this.isSwiping = true;
                this.swipeAction = isHome ? 'close' : 'back';
                e.preventDefault();
                e.stopPropagation();

                pointerSlideTarget = this.swipeAction === 'back'
                    ? (this.container.querySelector('.phone-view-current') || this.container.querySelector('.phone-screen > div'))
                    : phoneBody;

                if (pointerSlideTarget) {
                    if (this.swipeAction === 'back') this._showSwipePreviousLayer(pointerSlideTarget);
                    const progress = Math.min(deltaX / this.swipeThreshold, 1);
                    pointerSlideTarget.style.transform = `translate3d(${deltaX * 0.85}px, 0, 0)`;
                    if (this.swipeAction === 'close') {
                        pointerSlideTarget.style.opacity = 1 - (progress * 0.5);
                    }
                }
            }
        }, true);

        document.addEventListener('pointerup', (e) => {
            if (!isPointerDown || activeSwipePointerId !== e.pointerId) return;
            isPointerDown = false;
            const deltaX = pointerCurrentX - pointerStartX;

            const target = pointerSlideTarget;
            const action = this.swipeAction;

            if (this.isSwiping && target && deltaX > this.swipeThreshold) {
                e.preventDefault();
                e.stopPropagation();
                if (action === 'close') {
                    // 🔥 主屏幕：滑动关闭手机
                    target.style.transition = 'transform 0.3s ease-out, opacity 0.3s ease-out';
                    target.style.transform = 'translate3d(100px, 0, 0)';
                    target.style.opacity = '0';

                    setTimeout(() => {
                        const drawerIcon = document.getElementById('phoneDrawerIcon');
                        const drawerPanel = document.getElementById('phone-panel');
                        if (drawerIcon && drawerPanel) {
                            drawerPanel.classList.remove('openDrawer', 'phone-panel-open', 'drawer-content', 'fillRight');
                            drawerPanel.classList.add('phone-panel-hidden');
                            drawerPanel.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important; position:absolute !important; width:0 !important; height:0 !important; overflow:hidden !important;';
                            window.dispatchEvent(new CustomEvent('phone:panelVisibility', { detail: { open: false } }));
                        }
                        if (target) {
                            target.style.transition = '';
                            target.style.transform = '';
                            target.style.opacity = '';
                        }
                    }, 300);
                } else if (action === 'back') {
                    // 🔥 APP内：页面滑出屏幕右侧
                    armSwipeClickGuard();
                    target.style.transition = 'transform 0.25s ease-out';
                    target.style.transform = 'translate3d(100%, 0, 0)';

                    this._dispatchSwipeBackWithFallback(target);
                }
            } else if (this.isSwiping && target) {
                // 滑动距离不够，回弹恢复原位
                this._resetSwipeLayer(target, { animate: true, resetOpacity: action === 'close' });
            }

            clearPointerSwipeState();
        }, true);

        document.addEventListener('pointercancel', (e) => {
            if (!isPointerDown || activeSwipePointerId !== e.pointerId) return;
            cancelPointerSwipe();
        }, true);

        window.addEventListener('blur', () => cancelPointerSwipe());
    }

    _showSwipePreviousLayer(target) {
        const previous = this.screen?.querySelector('.phone-view-prev');
        if (!previous) return;
        previous.style.visibility = 'visible';
        target._phoneSwipePreviousLayer = previous;
    }

    _resetSwipeLayer(target, { animate = false, resetOpacity = true } = {}) {
        if (!target || !target.isConnected) return;
        const previous = target._phoneSwipePreviousLayer;
        target._phoneSwipePreviousLayer = null;
        const hidePrevious = () => {
            if (previous?.classList.contains('phone-view-prev') && previous !== this._backgroundPendingPreviousView) {
                previous.style.visibility = 'hidden';
            }
        };
        if (animate) {
            target.style.transition = 'transform 0.2s ease-out';
            target.style.transform = 'translate3d(0, 0, 0)';
            if (resetOpacity) target.style.opacity = '1';
            setTimeout(() => {
                if (!target.isConnected) return;
                target.style.transition = '';
                target.style.transform = '';
                if (resetOpacity) target.style.opacity = '';
                hidePrevious();
            }, 220);
            return;
        }
        target.style.transition = '';
        target.style.transform = '';
        if (resetOpacity) target.style.opacity = '';
        hidePrevious();
    }

    _dispatchSwipeBackWithFallback(target) {
        const startViewId = target?.getAttribute?.('data-view-id') || '';
        let poppedView = null;
        setTimeout(() => {
            const previousView = this.viewHistory.length > 1
                ? this.viewHistory[this.viewHistory.length - 2]
                : null;
            if (this.viewHistory.length > 1) {
                poppedView = this.viewHistory.pop();
            }

            // APP 根页面的上一层就是手机桌面。此时由手机壳直接完成返回，
            // 不再依赖各 APP 的监听器，避免兜底逻辑把已滑走的 APP 图层重新拉回。
            if (previousView?.id === 'home') {
                this.goHome();
                return;
            }

            const swipeDetail = { handled: false };
            window.dispatchEvent(new CustomEvent('phone:swipeBack', { detail: swipeDetail }));

            setTimeout(() => {
                if (!target || !target.isConnected) return;
                const currentView = this.container?.querySelector('.phone-view-current');
                const currentViewId = currentView?.getAttribute?.('data-view-id') || '';
                const transform = String(target.style.transform || '').trim();
                const isStillShifted = !!transform && !/^translate3d\(\s*0(?:px)?\s*,\s*0(?:px)?\s*,\s*0(?:px)?\s*\)$/i.test(transform);
                if (currentView === target && currentViewId === startViewId && isStillShifted) {
                    this._resetSwipeLayer(target, { animate: true, resetOpacity: false });
                    if (poppedView?.id && !this.viewHistory.some(item => item.id === poppedView.id)) {
                        this.viewHistory.push(poppedView);
                    }
                }
            }, 550);
        }, 250);
    }

     bindPanelEvents() {
        // 🔥 初始绑定 Home 指示器
        this.bindHomeIndicator();
        this.bindPhoneInputIsolation();
    }

    bindPhoneInputIsolation() {
        if (!this.container || this.container._phoneInputIsolationBound) return;
        this.container._phoneInputIsolationBound = true;

        const isPhoneEditableTarget = (target) => {
            if (!target || typeof target.closest !== 'function') return false;
            const editable = target.closest('input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"], [contenteditable]');
            return !!editable && !!editable.closest('.phone-screen');
        };
        const isolate = (event) => {
            if (!isPhoneEditableTarget(event.target)) return;
            event.stopPropagation();
        };
        const updateInputState = (event, active) => {
            if (!isPhoneEditableTarget(event.target)) return;
            // 蜜语使用该 body 状态调整直播输入栏；面板尺寸由 index.js 统一管理。
            document.body?.classList?.toggle?.('phone-input-active', !!active);
        };
        [
            'beforeinput',
            'input',
            'change',
            'keydown',
            'keyup',
            'keypress',
            'compositionstart',
            'compositionupdate',
            'compositionend',
            'paste',
            'cut',
            'copy'
        ].forEach((eventName) => {
            this.container.addEventListener(eventName, isolate);
        });
        this.container.addEventListener('focusin', (event) => updateInputState(event, true));
        this.container.addEventListener('focusout', (event) => {
            setTimeout(() => {
                const active = document.activeElement;
                if (active && isPhoneEditableTarget(active)) return;
                updateInputState(event, false);
            }, 80);
        });
    }
    
    _isLobbyMode(context = null) {
        const ctx = context || window.VirtualPhone?.storage?.getContext?.() || window.SillyTavern?.getContext?.() || {};
        const charName = String(ctx?.name2 || '').trim();
        if (/^SillyTavern System$/i.test(charName)) return true;
        const chatId = String(ctx?.chatMetadata?.file_name || ctx?.chatId || '').trim();
        if (chatId) return false;
        return !charName;
    }

    _isStorageTruthy(key) {
        const raw = window.VirtualPhone?.storage?.get?.(key);
        return raw === true || raw === 'true' || raw === 1;
    }

    _isStorageEnabledByDefault(key) {
        const raw = window.VirtualPhone?.storage?.get?.(key);
        if (raw === undefined || raw === null || raw === '') return true;
        return raw === true || raw === 'true' || raw === 1;
    }

    _shouldUseRealTimeForPhoneDisplay() {
        const context = window.VirtualPhone?.storage?.getContext?.() || window.SillyTavern?.getContext?.() || {};
        const isLobby = this._isLobbyMode(context);
        const onlineOnlyKey = isLobby ? 'phone_lobby_wechat_online_only_mode' : 'wechat_online_only_mode';
        const interopKey = isLobby ? 'phone_lobby_wechat_online_mode' : 'wechat_online_mode';
        const realTimeKey = isLobby ? 'phone_lobby_wechat_online_only_real_time_enabled' : 'wechat_online_only_real_time_enabled';
        return this._isStorageTruthy(onlineOnlyKey)
            && !this._isStorageTruthy(interopKey)
            && this._isStorageEnabledByDefault(realTimeKey);
    }

    getCurrentTime() {
        const timeManager = window.VirtualPhone?.timeManager;

        if (timeManager) {
            if (this._shouldUseRealTimeForPhoneDisplay() && typeof timeManager.getRealTime === 'function') {
                return timeManager.getRealTime()?.time;
            }
            const storyTime = timeManager.getCurrentStoryTime();
            if (storyTime?.isReal) {
                this._lastStatusBarStoryTime = null;
                return storyTime.time;
            }
            if (storyTime?.time && !storyTime.isReal) {
                this._lastStatusBarStoryTime = storyTime;
                return storyTime.time;
            }
            if (this._lastStatusBarStoryTime?.time) {
                return this._lastStatusBarStoryTime.time;
            }
            return storyTime?.time;
        }

        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    }
    
    startClock() {
    // 初始化显示
    this.updateStatusBarTime();

    // 改为30秒更新一次（剧情时间不会秒秒变化）
    let lastTime = this.getCurrentTime();
    setInterval(() => {
        const newTime = this.getCurrentTime();
        if (newTime !== lastTime) {  // 只在时间变化时更新DOM
            lastTime = newTime;
            this.updateStatusBarTime();
        }
    }, 30000);  // 30秒检查一次
}

    // 🔥 强制刷新状态栏时间（供外部调用）
    updateStatusBarTime() {
        const timeEl = this.container?.querySelector('.statusbar-left .time');
        if (timeEl) {
            timeEl.textContent = this.getCurrentTime();
        }
        const home = window.VirtualPhone?.home;
        if (home?.phoneShell === this) home.updateTimeDisplay?.();
    }

    // 🔥 辅助方法：通过历史栈精准判断是否在主屏幕
    isAtHomeScreen() {
        return this.viewHistory.length <= 1 && (this.viewHistory.length === 0 || this.viewHistory[0].id === 'home');
    }

    releaseHomeTapGuard() {
        const now = Date.now();
        let released = false;

        if (Number(this._homeReturnGuardUntil || 0) > now) {
            this._homeReturnGuardUntil = now;
            released = true;
        }
        if (Number(this._swipeClickGuardUntil || 0) > now) {
            this._swipeClickGuardUntil = now;
            released = true;
        }

        if (typeof window !== 'undefined') {
            const globalGuardUntil = Number(window.VirtualPhone?._homeReturnGuardUntil || 0);
            if (globalGuardUntil > now) {
                window.VirtualPhone._homeReturnGuardUntil = now;
                released = true;
            }
        }
        return released;
    }

    prepareHomeReturn({ guardMs = 900 } = {}) {
        this.currentApp = null;
        this.viewHistory = [];

        const duration = Math.max(0, Number(guardMs) || 0);
        const guardUntil = Date.now() + duration;
        this._homeReturnGuardUntil = Math.max(Number(this._homeReturnGuardUntil || 0), guardUntil);

        if (typeof window !== 'undefined') {
            if (!window.VirtualPhone) window.VirtualPhone = {};
            window.VirtualPhone._homeReturnGuardUntil = Math.max(
                Number(window.VirtualPhone._homeReturnGuardUntil || 0),
                guardUntil
            );
        }
        return guardUntil;
    }

    isHomeReturnGuardActive() {
        const globalGuardUntil = typeof window !== 'undefined'
            ? Number(window.VirtualPhone?._homeReturnGuardUntil || 0)
            : 0;
        return Date.now() < Math.max(
            Number(this._homeReturnGuardUntil || 0),
            Number(this._swipeClickGuardUntil || 0),
            globalGuardUntil
        );
    }

    goHome() {
        this.prepareHomeReturn();
        window.dispatchEvent(new CustomEvent('phone:goHome'));
    }
    
    toggleScreen() {
        if (this.container) {
            this.container.classList.toggle('screen-off');
        }
    }

    showImageViewer(imageUrl, options = {}) {
        const safeUrl = String(imageUrl || '').trim();
        if (!safeUrl || !this.container) return;
        const allowDownload = options.download !== false;
        const downloadName = this._buildImageViewerDownloadName(options.filename || options.downloadName || 'phone-image');
        const videoGeneration = options?.videoGeneration && typeof options.videoGeneration === 'object'
            ? options.videoGeneration
            : null;
        const allowVideoGeneration = typeof videoGeneration?.onGenerate === 'function';
        const videoWorkflows = (Array.isArray(videoGeneration?.workflows) ? videoGeneration.workflows : [])
            .filter(item => item && String(item.id || '').trim() && String(item.name || '').trim());

        const phoneBody = this.container.querySelector('.phone-body-panel') || this.container;
        phoneBody.querySelector('#phone-image-viewer-overlay')?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'phone-image-viewer-overlay';
        overlay.className = 'phone-image-viewer-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `
            <button class="phone-image-viewer-close" type="button" aria-label="关闭图片预览">
                <i class="fa-solid fa-chevron-left"></i>
            </button>
            ${allowDownload ? `
                <button class="phone-image-viewer-download" type="button" aria-label="下载图片">
                    <i class="fa-solid fa-download"></i>
                </button>
            ` : ''}
            ${allowVideoGeneration ? `
                <button class="phone-image-viewer-video" type="button" aria-label="生成视频" title="生成视频" style="right: ${allowDownload ? '54px' : '12px'};">
                    <i class="fa-solid fa-video"></i>
                </button>
                <div class="phone-image-viewer-video-progress" role="status" aria-live="polite" hidden>
                    <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
                    <span class="phone-image-viewer-video-progress-label">视频生成中</span>
                </div>
            ` : ''}
            <div class="phone-image-viewer-stage">
                <img class="phone-image-viewer-img" alt="">
            </div>
        `;

        const img = overlay.querySelector('.phone-image-viewer-img');
        img.src = safeUrl;
        img.alt = String(options.alt || '图片预览');

        const close = () => overlay.remove();
        const closeFromControl = (e) => {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            close();
        };
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay || e.target?.classList?.contains('phone-image-viewer-stage')) {
                close();
            }
        });
        const closeBtn = overlay.querySelector('.phone-image-viewer-close');
        closeBtn?.addEventListener('pointerdown', closeFromControl);
        closeBtn?.addEventListener('touchstart', closeFromControl, { passive: false });
        closeBtn?.addEventListener('click', closeFromControl);
        const downloadBtn = overlay.querySelector('.phone-image-viewer-download');
        let lastDownloadTriggerTs = 0;
        let downloadInFlight = false;
        const downloadFromControl = async (e) => {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            const now = Date.now();
            if (downloadInFlight || now - lastDownloadTriggerTs < 800) return;
            lastDownloadTriggerTs = now;
            downloadInFlight = true;
            if (downloadBtn) downloadBtn.disabled = true;
            try {
                await this.downloadImage(safeUrl, downloadName);
            } finally {
                downloadInFlight = false;
                if (downloadBtn?.isConnected) {
                    downloadBtn.disabled = false;
                }
            }
        };
        downloadBtn?.addEventListener('click', downloadFromControl);

        const videoBtn = overlay.querySelector('.phone-image-viewer-video');
        const videoProgress = overlay.querySelector('.phone-image-viewer-video-progress');
        let videoGenerationInFlight = false;
        let videoProgressTimer = null;
        const setVideoProgress = (state = 'idle', label = '') => {
            if (!videoProgress?.isConnected) return;
            clearTimeout(videoProgressTimer);
            videoProgress.classList.remove('is-success', 'is-error');
            const icon = videoProgress.querySelector('i');
            const text = videoProgress.querySelector('.phone-image-viewer-video-progress-label');
            if (state === 'idle') {
                videoProgress.hidden = true;
                return;
            }
            videoProgress.hidden = false;
            if (state === 'success') {
                videoProgress.classList.add('is-success');
                if (icon) icon.className = 'fa-solid fa-check';
                if (text) text.textContent = label || '视频已生成';
                videoProgressTimer = setTimeout(() => setVideoProgress('idle'), 1800);
                return;
            }
            if (state === 'error') {
                videoProgress.classList.add('is-error');
                if (icon) icon.className = 'fa-solid fa-triangle-exclamation';
                if (text) text.textContent = label || '生成失败';
                videoProgressTimer = setTimeout(() => setVideoProgress('idle'), 2800);
                return;
            }
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            if (text) text.textContent = label || '视频生成中';
        };
        const runVideoGeneration = async (workflow) => {
            if (videoGenerationInFlight || !workflow) return;
            videoGenerationInFlight = true;
            if (videoBtn) {
                videoBtn.disabled = true;
                videoBtn.setAttribute('aria-busy', 'true');
                videoBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
            }
            setVideoProgress('loading', `正在生成 · ${String(workflow.name || '视频工作流')}`);
            try {
                await videoGeneration.onGenerate(workflow, {
                    imageUrl: safeUrl,
                    overlay,
                    setProgress: (label) => setVideoProgress('loading', label)
                });
                setVideoProgress('success', '视频已生成');
                videoProgressTimer = setTimeout(() => {
                    if (overlay.isConnected) close();
                }, 900);
            } catch (err) {
                const message = String(err?.message || err || '视频生成失败').trim();
                setVideoProgress('error', '视频生成失败');
                this.showNotification?.('视频生成失败', message, '⚠️');
            } finally {
                videoGenerationInFlight = false;
                if (videoBtn?.isConnected) {
                    videoBtn.disabled = false;
                    videoBtn.removeAttribute('aria-busy');
                    videoBtn.innerHTML = '<i class="fa-solid fa-video"></i>';
                }
            }
        };
        const openVideoWorkflowPicker = (e) => {
            e?.preventDefault?.();
            e?.stopPropagation?.();
            if (videoGenerationInFlight) return;
            if (videoWorkflows.length === 0) {
                this.showNotification?.('生成视频', '请先在生图设置中保存可接收首帧的视频工作流', '⚠️');
                return;
            }

            overlay.querySelector('.phone-image-viewer-workflow-picker')?.remove();
            const picker = document.createElement('div');
            picker.className = 'phone-image-viewer-workflow-picker';
            picker.setAttribute('role', 'presentation');
            picker.innerHTML = `
                <div class="phone-image-viewer-workflow-dialog" role="dialog" aria-modal="true" aria-label="选择视频工作流">
                    <div class="phone-image-viewer-workflow-header">
                        <span>选择视频工作流</span>
                        <button class="phone-image-viewer-workflow-close" type="button" aria-label="关闭">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                    <div class="phone-image-viewer-workflow-list"></div>
                </div>
            `;
            const list = picker.querySelector('.phone-image-viewer-workflow-list');
            videoWorkflows.forEach((workflow) => {
                const item = document.createElement('button');
                item.className = 'phone-image-viewer-workflow-item';
                item.type = 'button';
                item.innerHTML = '<i class="fa-solid fa-clapperboard" aria-hidden="true"></i><span></span><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
                const name = item.querySelector('span');
                if (name) name.textContent = String(workflow.name || '视频工作流');
                item.addEventListener('click', () => {
                    picker.remove();
                    runVideoGeneration(workflow);
                });
                list?.appendChild(item);
            });
            const closePicker = (event) => {
                event?.preventDefault?.();
                event?.stopPropagation?.();
                picker.remove();
            };
            picker.querySelector('.phone-image-viewer-workflow-close')?.addEventListener('click', closePicker);
            picker.addEventListener('click', (event) => {
                if (event.target === picker) closePicker(event);
            });
            overlay.appendChild(picker);
        };
        videoBtn?.addEventListener('click', openVideoWorkflowPicker);
        overlay.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
        overlay.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });

        phoneBody.appendChild(overlay);
    }

    _buildImageViewerDownloadName(rawName = 'phone-image') {
        const base = String(rawName || 'phone-image')
            .trim()
            .replace(/[\\/:*?"<>|]+/g, '_')
            .replace(/\s+/g, '_')
            .slice(0, 80) || 'phone-image';
        return /\.(?:png|jpe?g|webp|gif|avif)$/i.test(base) ? base : `${base}.png`;
    }

    async _downloadImageFromViewer(imageUrl, filename) {
        const safeUrl = String(imageUrl || '').trim();
        if (!safeUrl) return;
        let objectUrl = '';
        try {
            let href = safeUrl;
            if (!safeUrl.startsWith('data:image/')) {
                const response = await fetch(safeUrl, { credentials: 'include', cache: 'no-store' });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const blob = await response.blob();
                objectUrl = URL.createObjectURL(blob);
                href = objectUrl;
            }

            const link = document.createElement('a');
            link.href = href;
            link.download = filename;
            link.rel = 'noopener';
            document.body.appendChild(link);
            link.click();
            link.remove();
            this.showNotification?.('图片', '已触发下载', '⬇️');
        } catch (err) {
            console.warn('[PhoneShell] 图片下载失败，已尝试打开原图:', err);
            window.open(safeUrl, '_blank', 'noopener');
            this.showNotification?.('图片', '浏览器不支持直接下载，已打开原图', 'ℹ️');
        } finally {
            if (objectUrl) {
                setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
            }
        }
    }

    async downloadImage(imageUrl, filename = 'phone-image') {
        const downloadName = this._buildImageViewerDownloadName(filename);
        return this._downloadImageFromViewer(imageUrl, downloadName);
    }
    
    _syncChromeThemeForView(viewId = '', html = '') {
        const panel = this.container?.querySelector?.('.phone-body-panel') || document.querySelector('.phone-body-panel');
        if (!panel) return;

        panel.classList.remove('phone-body-panel-honey', 'phone-body-panel-games', 'phone-body-panel-wangxiang');

        const safeViewId = String(viewId || '');
        const safeHtml = String(html || '');
        if (safeViewId.startsWith('honey-') || /\bhoney-app\b/.test(safeHtml)) {
            panel.classList.add('phone-body-panel-honey');
            return;
        }
        if (safeViewId.startsWith('games-') || /\bgames-app\b/.test(safeHtml)) {
            panel.classList.add('phone-body-panel-games');
            return;
        }
        if (safeViewId.startsWith('wangxiang-') || /\bwangxiang-app\b/.test(safeHtml)) {
            panel.classList.add('phone-body-panel-wangxiang');
        }
    }

    _scopePhoneFormControls(root) {
        if (!root) return;
        root.querySelectorAll?.('.toggle-switch, .honey-toggle-switch, .phone-call-toggle, .st-phone-toggle-switch').forEach((el) => {
            el.classList.add('st-phone-toggle-switch');
            el.querySelectorAll?.('input[type="checkbox"]').forEach((input) => {
                input.classList.add('st-phone-toggle-input');
            });
        });
        root.querySelectorAll?.('.toggle-slider, .honey-toggle-slider, .phone-call-toggle-slider, .st-phone-toggle-slider').forEach((el) => {
            el.classList.add('st-phone-toggle-slider');
        });
    }

    setContent(html, viewId = null) {
        if (!this.screen) return;
        const revealVersion = this._backgroundRevealVersion = (this._backgroundRevealVersion || 0) + 1;
        const visibleView = this.screen.querySelector('.phone-view-current');
        const previousView = this._backgroundPendingTarget === visibleView
            ? this._backgroundPendingPreviousView || visibleView
            : visibleView;
        this.syncHomeLayoutChromeClass();

        // 1. 自动推断 viewId
        if (!viewId) {
            if (/class=["'][^"']*\bhome-screen\b/i.test(html)) viewId = 'home';
            else if (/class=["'][^"']*\bsettings-app\b/i.test(html)) viewId = 'settings';
            else {
                const titleMatch = html.match(/class="wechat-header-title"[^>]*>([\s\S]*?)<\/div>/i);
                viewId = titleMatch ? 'view-' + titleMatch[1].replace(/<[^>]+>/g, '').trim() : 'view-' + Math.random().toString(36).substr(2, 5);
            }
        }
        this._syncChromeThemeForView(viewId, html);

        // 2. 维护历史栈
        if (viewId === 'home') this.viewHistory =[];
        const existingIndex = this.viewHistory.findIndex(v => v.id === viewId);
        if (existingIndex !== -1) {
            this.viewHistory.splice(existingIndex + 1); // 后退：弹出顶部多余页面
        } else {
            this.viewHistory.push({ id: viewId }); // 前进：压入新页面
        }

        // 3. 初始化多图层容器
        if (!this.screen.querySelector('.view-stack-container')) {
            this.screen.innerHTML = '<div class="view-stack-container" style="position:relative;width:100%;height:100%;"></div><div class="phone-home-indicator"></div>';
            this.bindHomeIndicator();
        }
        const stack = this.screen.querySelector('.view-stack-container');

        // 4. 获取或创建目标图层
        let targetView = stack.querySelector(`[data-view-id="${viewId}"]`);
        if (!targetView) {
            targetView = document.createElement('div');
            targetView.setAttribute('data-view-id', viewId);
            targetView.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;background:transparent;overflow:hidden;border-radius:inherit;';
            stack.appendChild(targetView);
        }

        // 5. 终极 DOM Diffing：比对原始字符串，避免浏览器序列化导致的误判！
        const normalize = (str) => str.replace(/diary-view-enter/g, '').replace(/diary-view-exit/g, '').trim();
        const prevRawHtml = targetView.getAttribute('data-raw-html') || '';

        // 只有内容真正改变时才替换 HTML，彻底消灭 Base64 图片的重绘闪烁！
        if (normalize(prevRawHtml) !== normalize(html)) {
            let patched = false;
            const mainShell = viewId === 'wechat-main' && previousView === targetView
                ? targetView.querySelector('.wechat-app.wechat-main-shell') : null;
            if (mainShell && /data-wechat-main-view=/.test(html)) {
                const template = document.createElement('template');
                template.innerHTML = html;
                const nextShell = template.content.querySelector('.wechat-app.wechat-main-shell');
                if (nextShell) patched = patchWechatMainShell(mainShell, nextShell);
            }
            if (!patched) targetView.innerHTML = html;
            // 存下原始生成的 HTML 字符串，作为指纹
            targetView.setAttribute('data-raw-html', html);
        }
        this._scopePhoneFormControls(targetView);
        const backgroundReady = previousView && previousView !== targetView
            ? prepareWechatBackground(targetView)
            : null;
        this._backgroundPendingTarget = backgroundReady ? targetView : null;
        this._backgroundPendingPreviousView = backgroundReady ? previousView : null;

        // 6. 图层 Z-Index 管理（完美的 iOS/微信 原生堆叠效果）
        const allViews = stack.querySelectorAll('[data-view-id]');
        allViews.forEach(v => {
            const id = v.getAttribute('data-view-id');
            const historyIndex = this.viewHistory.findIndex(item => item.id === id);

            if (id === viewId) {
                // 当前置顶页面
                v.className = 'phone-view-layer phone-view-current';
                v.style.display = 'block';
                v.style.visibility = 'visible';
                v.style.zIndex = '10';
                v.style.boxShadow = '-5px 0 20px rgba(0,0,0,0.15)';
                v.style.transform = 'translate3d(0,0,0)';
                v.style.transition = 'none';
                v.style.opacity = '1';
                v.style.pointerEvents = '';
            } else if (historyIndex === this.viewHistory.length - 2) {
                // 上一页（垫在下面，滑动返回时可见）
                v.className = 'phone-view-layer phone-view-prev';
                v.style.display = 'block';
                // Transparent pages must not composite the previous page's text or blur layers.
                // Reveal this layer only while loading the next background or swiping back.
                v.style.visibility = 'hidden';
                v.style.zIndex = '5';
                v.style.boxShadow = 'none';
                v.style.transform = 'translate3d(0,0,0)';
                v.style.transition = 'none';
                v.style.opacity = '1';
            } else {
                // 历史深处页面，隐藏节省性能
                v.className = 'phone-view-layer';
                v.style.display = 'none';
            }
        });

        if (backgroundReady) {
            // Initialize the new page normally, but keep the old page painted
            // beneath it until the background has loaded and decoded.
            targetView.style.opacity = '0';
            targetView.style.pointerEvents = 'none';
            previousView.style.display = 'block';
            previousView.style.visibility = 'visible';
            previousView.style.opacity = '1';
            previousView.style.zIndex = '5';
            previousView.style.pointerEvents = 'none';
            void backgroundReady.then(() => {
                if (this._backgroundRevealVersion !== revealVersion) return;
                targetView.style.opacity = '1';
                targetView.style.pointerEvents = '';
                this._backgroundPendingTarget = null;
                this._backgroundPendingPreviousView = null;
                previousView.style.visibility = 'hidden';
                if (!this.viewHistory.some(item => item.id === previousView.getAttribute('data-view-id'))) {
                    previousView.remove();
                }
            });
        }

        // 7. 垃圾回收：清理被滑走并弹出的孤儿页面
        allViews.forEach(v => {
            const id = v.getAttribute('data-view-id');
            if (!this.viewHistory.find(item => item.id === id)) {
                if (backgroundReady && v === previousView) return;
                v.remove(); // 连同背景图缓存一起彻底销毁
            }
        });
        window.VirtualPhone?.refreshGlobalTextColorStyle?.();
        window.VirtualPhone?.refreshGlobalFontScale?.();
    }

    restoreView(viewId) {
        if (!this.screen) return false;
        const safeViewId = String(viewId || '').trim();
        if (!safeViewId) return false;

        const stack = this.screen.querySelector('.view-stack-container');
        if (!stack) return false;
        const allViews = Array.from(stack.querySelectorAll('[data-view-id]'));
        const targetView = allViews.find(view => view.getAttribute('data-view-id') === safeViewId);
        if (!targetView) return false;

        this._backgroundRevealVersion = (this._backgroundRevealVersion || 0) + 1;
        this._backgroundPendingTarget = null;
        this._backgroundPendingPreviousView = null;

        this.syncHomeLayoutChromeClass();
        this._syncChromeThemeForView(
            safeViewId,
            targetView.getAttribute('data-raw-html') || targetView.innerHTML || ''
        );
        this.currentApp = null;
        this.viewHistory = [{ id: safeViewId }];

        targetView.className = 'phone-view-layer phone-view-current';
        targetView.style.display = 'block';
        targetView.style.visibility = 'visible';
        targetView.style.zIndex = '10';
        targetView.style.boxShadow = '-5px 0 20px rgba(0,0,0,0.15)';
        targetView.style.transform = 'translate3d(0,0,0)';
        targetView.style.transition = 'none';
        targetView.style.opacity = '1';
        targetView.style.pointerEvents = '';

        allViews.forEach(view => {
            if (view !== targetView) view.remove();
        });

        window.VirtualPhone?.refreshGlobalTextColorStyle?.();
        window.VirtualPhone?.refreshGlobalFontScale?.();
        return true;
    }

    syncHomeLayoutChromeClass() {
        if (!this.container) return;
        this.container.classList.remove('phone-card-home-layout');
    }

    // 🔥 绑定 Home 指示器点击事件
    bindHomeIndicator() {
        const homeIndicator = this.screen?.querySelector('.phone-home-indicator');
        if (homeIndicator) {
            homeIndicator.style.cursor = 'pointer';
            homeIndicator.addEventListener('click', () => {
                if (this.isAtHomeScreen()) {
                    // 关闭抽屉
                    const drawerIcon = document.getElementById('phoneDrawerIcon');
                    const drawerPanel = document.getElementById('phone-panel');
                    if (drawerIcon && drawerPanel) {
                        drawerPanel.classList.remove('openDrawer', 'phone-panel-open', 'drawer-content', 'fillRight');
                        drawerPanel.classList.add('phone-panel-hidden');
                        drawerPanel.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important; position:absolute !important; width:0 !important; height:0 !important; overflow:hidden !important;';
                        window.dispatchEvent(new CustomEvent('phone:panelVisibility', { detail: { open: false } }));
                    }
                } else {
                    this.goHome();
                }
            });
        }
    }
    
    showNotification(title, message, icon = '📱', meta = {}) {
        if (!this.container) return;

        // 提取发件人标识用于防刷屏
        const safeMeta = (meta && typeof meta === 'object') ? meta : {};
        const senderMatch = String(message || '').match(/^(.+?)\s*给你发了/);
        const senderKey = String(safeMeta.senderKey || (senderMatch ? senderMatch[1] : title));

        // 防刷屏1：如果队列中已经在等候这个人的通知，只更新文字内容
        const existingInQueue = this.notificationQueue.find(n => n.senderKey === senderKey);
        if (existingInQueue) {
            existingInQueue.message = message;
            existingInQueue.title = title;
            existingInQueue.meta = safeMeta;
            return;
        }

        // 防刷屏2：如果当前屏幕上正好在显示这个人的通知，直接热更新文字
        if (this.isShowingNotification && this.currentNotificationData?.senderKey === senderKey) {
            const targetContainer = this.container.querySelector('.phone-body-panel') || this.container;
            const currentTitleEl = targetContainer.querySelector('.phone-notification .notification-title');
            const currentMsgEl = targetContainer.querySelector('.phone-notification .notification-message');
            const currentTimeEl = targetContainer.querySelector('.phone-notification .notification-time');
            if (currentTitleEl) {
                currentTitleEl.textContent = String(safeMeta.name || title || '');
            }
            if (currentMsgEl) {
                currentMsgEl.textContent = String(safeMeta.content || message || '');
            }
            if (currentTimeEl) {
                currentTimeEl.textContent = String(safeMeta.timeText || '刚刚');
            }
            return;
        }

        // 推入队列并尝试处理
        this.notificationQueue.push({ title, message, icon, senderKey, meta: safeMeta });
        this.processNotificationQueue();
    }

    processNotificationQueue() {
        if (this.isShowingNotification || this.notificationQueue.length === 0) return;

        this.isShowingNotification = true;
        const data = this.notificationQueue.shift();
        this.currentNotificationData = data;

        // 将 emoji 图标映射为 FontAwesome 图标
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
        const faClass = iconMap[data.icon] || 'fa-solid fa-bell';
        const iconHTML = `<i class="${faClass}"></i>`;
        const meta = data.meta || {};
        const useRichLayout = !!(meta.avatar || meta.avatarText || meta.name || meta.content || meta.timeText);

        const notification = document.createElement('div');
        notification.className = `phone-notification${useRichLayout ? ' phone-notification-rich' : ''}`;

        if (useRichLayout) {
            const isLikelyImagePath = (value) => /^(https?:\/\/|data:image\/|\/)/i.test(String(value || '').trim());

            const avatarEl = document.createElement('div');
            avatarEl.className = 'notification-avatar';
            if (meta.avatarBg) avatarEl.style.background = String(meta.avatarBg);
            if (meta.avatarColor) avatarEl.style.color = String(meta.avatarColor);

            const avatarRaw = String(meta.avatar || '').trim();
            if (avatarRaw && isLikelyImagePath(avatarRaw)) {
                const img = document.createElement('img');
                img.onerror = () => {
                    img.remove();
                    if (avatarEl.querySelector('.notification-avatar-text')) return;
                    const avatarText = document.createElement('span');
                    avatarText.className = 'notification-avatar-text';
                    avatarText.textContent = String(meta.avatarText || (meta.isGroup ? Array.from(String(meta.name || '').trim())[0] || '群' : (data.icon === '📱' ? '微' : '👤')));
                    avatarEl.appendChild(avatarText);
                    window.VirtualPhone?.wechatApp?.handleWechatAvatarImageError?.(img, avatarRaw);
                };
                img.src = avatarRaw;
                img.alt = String(meta.name || 'avatar');
                avatarEl.appendChild(img);
            } else {
                const avatarText = document.createElement('span');
                avatarText.className = 'notification-avatar-text';
                avatarText.textContent = avatarRaw || String(meta.avatarText || (meta.isGroup ? Array.from(String(meta.name || '').trim())[0] || '群' : (data.icon === '📱' ? '微' : '👤')));
                avatarEl.appendChild(avatarText);
            }

            const contentEl = document.createElement('div');
            contentEl.className = 'notification-content';

            const headerEl = document.createElement('div');
            headerEl.className = 'notification-header';

            const titleEl = document.createElement('div');
            titleEl.className = 'notification-title';
            titleEl.textContent = String(meta.name || data.title || '');

            const timeEl = document.createElement('div');
            timeEl.className = 'notification-time';
            timeEl.textContent = String(meta.timeText || '刚刚');

            const messageEl = document.createElement('div');
            messageEl.className = 'notification-message';
            messageEl.textContent = String(meta.content || data.message || '');

            headerEl.appendChild(titleEl);
            headerEl.appendChild(timeEl);
            contentEl.appendChild(headerEl);
            contentEl.appendChild(messageEl);
            notification.appendChild(avatarEl);
            notification.appendChild(contentEl);
        } else {
            notification.innerHTML = `
                <div class="notification-icon">${iconHTML}</div>
                <div class="notification-content">
                    <div class="notification-title">${data.title}</div>
                    <div class="notification-message">${data.message}</div>
                </div>
            `;
        }

        const phoneBody = this.container.querySelector('.phone-body-panel');
        const targetContainer = phoneBody || this.container;
        targetContainer.appendChild(notification);

        // 停留 4 秒后执行退出动画
        setTimeout(() => {
            notification.classList.add('fade-out');
            setTimeout(() => {
                notification.remove();
                this.isShowingNotification = false;
                this.currentNotificationData = null;
                // 继续处理队列中的下一个通知
                this.processNotificationQueue();
            }, 300);
        }, 4000);
    }
}
