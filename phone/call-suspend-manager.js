const SUSPEND_ROOT_ID = 'phone-call-suspend-root';

const CALL_TYPES = Object.freeze({
    voice: {
        icon: 'fa-phone-volume',
        label: '微信语音通话',
        caption: '语音',
        avatar: '.wechat-call-speaking-avatar',
        timer: '#call-timer',
        className: 'phone-call-suspend-voice'
    },
    video: {
        icon: 'fa-video',
        label: '微信视频通话',
        caption: '视频',
        avatar: '.wechat-video-backdrop',
        timer: '#video-timer',
        className: 'phone-call-suspend-video'
    },
    phone: {
        icon: 'fa-mobile-screen-button',
        label: '手机通话',
        caption: '电话',
        avatar: '.phone-call-active-avatar',
        timer: '#phone-call-timer',
        className: 'phone-call-suspend-phone'
    }
});

export class CallSuspendManager {
    constructor() {
        this.active = null;
    }

    register(options = {}) {
        this.clear();
        const type = CALL_TYPES[options.type] ? options.type : 'phone';
        this.active = {
            id: String(options.id || `${type}-${Date.now()}`),
            type,
            viewId: String(options.viewId || ''),
            phoneShell: options.phoneShell || null,
            pause: typeof options.pause === 'function' ? options.pause : () => {},
            resume: typeof options.resume === 'function' ? options.resume : () => {},
            suspended: false
        };
        return this.active.id;
    }

    suspend(id = '') {
        const active = this.active;
        if (!active || (id && active.id !== id) || active.suspended) return false;
        const { screen } = active.phoneShell || {};
        const layer = screen?.querySelector('.view-stack-container > .phone-view-current');
        const home = window.VirtualPhone?.home;
        if (layer?.dataset.viewId !== active.viewId || !home) return false;

        const root = screen.ownerDocument.createElement('div');
        root.id = SUSPEND_ROOT_ID;
        const config = CALL_TYPES[active.type];
        const button = screen.ownerDocument.createElement('button');
        button.type = 'button';
        button.className = `phone-call-suspend-button ${config.className}`;
        button.title = `继续${config.label}`;
        button.setAttribute('aria-label', button.title);
        button.setAttribute('data-no-swipe-back', '');
        button.innerHTML = `
            <span class="phone-call-suspend-portrait" aria-hidden="true">
                <span class="phone-call-suspend-avatar"></span>
                <i class="fa-solid ${config.icon}"></i>
            </span>
            <span class="phone-call-suspend-details">
                <strong></strong><small>${config.caption}</small>
            </span>`;
        const portrait = layer.querySelector(config.avatar);
        if (portrait) {
            button.querySelector('.phone-call-suspend-avatar').append(
                ...Array.from(portrait.childNodes, node => node.cloneNode(true))
            );
        }
        button.querySelector('strong').textContent = layer.querySelector(config.timer)?.textContent.trim() || '00:00';
        button.addEventListener('pointerdown', () => active.phoneShell.releaseHomeTapGuard?.());
        button.addEventListener('click', event => {
            event.stopPropagation();
            this.resume(active.id);
        });
        root.append(button);
        screen.append(root);
        active.root = root;
        active.layer = layer;
        active.suspended = true;
        active.pause();
        // Keep the live DOM and event handlers outside the navigation stack while browsing.
        layer.classList.remove('phone-view-current');
        layer.style.display = 'none';
        layer.inert = true;
        root.append(layer);
        try {
            home.render();
        } catch (error) {
            console.warn('[VirtualPhone] 收起通话页面失败:', error);
            this.resume(active.id);
            return false;
        }
        window.dispatchEvent(new CustomEvent('phone:callViewChanged', { detail: { appId: null } }));
        return true;
    }

    resume(id = '') {
        const active = this.active;
        if (!active || (id && active.id !== id) || !active.suspended) return false;
        const { phoneShell, layer, root } = active;
        const stack = phoneShell.screen?.querySelector('.view-stack-container');
        if (!stack?.isConnected || !root.isConnected) {
            this.clear(active.id);
            return false;
        }
        stack.append(layer);
        phoneShell.setContent(layer.dataset.rawHtml, active.viewId);
        layer.inert = false;
        active.suspended = false;
        active.layer = null;
        active.root = null;
        root.remove();
        active.resume();
        window.dispatchEvent(new CustomEvent('phone:callViewChanged', {
            detail: { appId: active.type === 'phone' ? 'phone' : 'wechat' }
        }));
        return true;
    }

    clear(id = '') {
        if (id && this.active?.id !== id) return;
        this.active?.root?.remove();
        this.active = null;
    }

    isSuspended(id = '') {
        return !!this.active && (!id || this.active.id === id) && this.active.suspended;
    }
}

export function getCallSuspendManager() {
    if (typeof window === 'undefined') return new CallSuspendManager();
    if (!window.VirtualPhone) window.VirtualPhone = {};
    if (!window.VirtualPhone.callSuspendManager) {
        window.VirtualPhone.callSuspendManager = new CallSuspendManager();
    }
    return window.VirtualPhone.callSuspendManager;
}
