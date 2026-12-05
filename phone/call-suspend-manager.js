const SUSPEND_ROOT_ID = 'phone-call-suspend-root';

const CALL_TYPES = Object.freeze({
    voice: {
        icon: 'fa-phone-volume',
        label: '微信语音通话',
        className: 'phone-call-suspend-voice'
    },
    video: {
        icon: 'fa-video',
        label: '微信视频通话',
        className: 'phone-call-suspend-video'
    },
    phone: {
        icon: 'fa-mobile-screen-button',
        label: '手机通话',
        className: 'phone-call-suspend-phone'
    }
});

function getRoot() {
    let root = document.getElementById(SUSPEND_ROOT_ID);
    if (root) return root;
    root = document.createElement('div');
    root.id = SUSPEND_ROOT_ID;
    root.setAttribute('aria-live', 'polite');
    (document.body || document.documentElement).appendChild(root);
    return root;
}

export class CallSuspendManager {
    constructor() {
        this.active = null;
        this.button = null;
        this.panelOpen = true;
        this._visibilityBound = false;
        this._bindPanelVisibility();
        if (typeof window !== 'undefined') {
            window.addEventListener('resize', () => this._syncButton(), { passive: true });
            window.visualViewport?.addEventListener?.('resize', () => this._syncButton(), { passive: true });
        }
    }

    _bindPanelVisibility() {
        if (this._visibilityBound || typeof window === 'undefined') return;
        this._visibilityBound = true;
        window.addEventListener('phone:panelVisibility', event => {
            this.panelOpen = event?.detail?.open !== false;
            this._syncButton();
        });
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
        this._ensureButton();
        this._syncButton();
        return this.active.id;
    }

    _ensureButton() {
        const root = getRoot();
        if (this.button?.isConnected) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'phone-call-suspend-button';
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            this.resume();
        });
        root.appendChild(button);
        this.button = button;
    }

    _syncButton() {
        const button = this.button;
        const active = this.active;
        if (!button) return;
        if (!active || !active.suspended || !this.panelOpen) {
            button.hidden = true;
            return;
        }
        const config = CALL_TYPES[active.type];
        button.hidden = false;
        button.className = `phone-call-suspend-button ${config.className}`;
        button.title = `继续${config.label}`;
        button.setAttribute('aria-label', `继续${config.label}`);
        button.innerHTML = `<i class="fa-solid ${config.icon}" aria-hidden="true"></i><span class="phone-call-suspend-pulse"></span>`;
        const panel = document.querySelector('#phone-panel');
        const panelRect = panel?.getBoundingClientRect?.();
        if (panelRect?.width > 0 && panelRect?.height > 0) {
            button.style.right = `${Math.max(0, window.innerWidth - panelRect.right)}px`;
            button.style.top = `${Math.max(0, panelRect.top + panelRect.height * 0.42)}px`;
        } else {
            button.style.right = '0px';
            button.style.top = '42%';
        }
    }

    suspend(id = '') {
        const active = this.active;
        if (!active || (id && active.id !== id) || active.suspended) return false;
        active.suspended = true;
        active.pause();
        try {
            window.VirtualPhone?.home?.render?.();
        } catch (error) {
            console.warn('[VirtualPhone] 收起通话页面失败:', error);
        }
        this._syncButton();
        return true;
    }

    resume(id = '') {
        const active = this.active;
        if (!active || (id && active.id !== id) || !active.suspended) return false;
        const restored = active.phoneShell?.restoreView?.(active.viewId);
        if (!restored) return false;
        active.suspended = false;
        active.resume();
        this._syncButton();
        return true;
    }

    clear(id = '') {
        if (id && this.active?.id !== id) return;
        this.active = null;
        if (this.button) this.button.hidden = true;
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
