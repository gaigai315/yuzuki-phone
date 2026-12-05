const openEditors = new WeakMap();

export function showCallMessageEditor({ host, text, onSave, onClose = () => {} }) {
    if (!host) return;
    openEditors.get(host)?.();
    const overlay = document.createElement('div');
    overlay.className = 'phone-call-editor-overlay';
    overlay.dataset.noSwipeBack = 'true';
    overlay.innerHTML = `
        <section class="phone-call-editor-dialog" role="dialog" aria-modal="true" aria-label="编辑通话内容">
            <div class="phone-call-editor-title">编辑通话内容</div>
            <textarea class="phone-call-editor-text" aria-label="通话内容" spellcheck="false"></textarea>
            <div class="phone-call-editor-actions">
                <button type="button" data-action="clear">清空</button>
                <button type="button" data-action="cancel">取消</button>
                <button type="button" data-action="save">保存</button>
            </div>
        </section>`;
    const textarea = overlay.querySelector('textarea');
    textarea.value = String(text ?? '');
    let closed = false;
    const close = () => {
        if (closed) return;
        closed = true;
        overlay.remove();
        openEditors.delete(host);
        onClose();
    };
    openEditors.set(host, close);
    for (const event of ['click', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'beforeinput', 'input', 'keyup', 'keypress', 'compositionstart', 'compositionend']) {
        overlay.addEventListener(event, e => e.stopPropagation());
    }
    overlay.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });
    overlay.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape' && !e.isComposing) {
            e.preventDefault();
            close();
        }
    });
    overlay.addEventListener('click', e => {
        if (e.target === overlay) close();
    });
    overlay.querySelector('[data-action="cancel"]').addEventListener('click', close);
    overlay.querySelector('[data-action="clear"]').addEventListener('click', () => {
        textarea.value = '';
        textarea.focus({ preventScroll: true });
    });
    overlay.querySelector('[data-action="save"]').addEventListener('click', () => {
        if (closed) return;
        onSave(textarea.value.trim());
        close();
    });
    host.appendChild(overlay);
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(0, 0);
    textarea.scrollTop = 0;
    return close;
}
