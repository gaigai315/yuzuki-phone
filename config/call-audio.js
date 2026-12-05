export function callLineStarts(lines, alignment) {
    const chars = alignment?.characters;
    const times = alignment?.character_start_times_seconds;
    if (!Array.isArray(chars) || !Array.isArray(times) || chars.length !== times.length
        || chars.join('') !== lines.join('\n')) return null;
    const starts = [0];
    let index = 0;
    for (const line of lines.slice(0, -1)) {
        index += Array.from(line).length + 1;
        if (!Number.isFinite(times[index]) || times[index] < starts[starts.length - 1]) return null;
        starts.push(times[index]);
    }
    return starts;
}

export async function playCallClip({ player, clip, bubbles, onlyLine = null, avatar, readLevels, onReady, onFinish, onActive }) {
    const bubble = bubbles.find(Boolean);
    const blobUrl = clip.url;
    await new Promise(resolve => {
        const controller = new AbortController();
        const { signal } = controller;
        let frame = 0;
        let levels;
        let active;
        const startAt = index => clip.starts?.[index] ?? (clip.fractions[index] * player.duration || 0);
        const clearActive = () => {
            active?.style.removeProperty('--wechat-speech-level');
            active?.classList.remove('voice-playing');
            active = null;
        };
        const draw = () => {
            const level = levels?.[Math.floor(player.currentTime * 25)] || 0;
            if (!bubble.isConnected || (onlyLine !== null && onlyLine + 1 < clip.ids.length
                && player.currentTime >= startAt(onlyLine + 1))) {
                finish();
                return;
            }
            let index = onlyLine ?? 0;
            if (onlyLine === null && (clip.starts || Number.isFinite(player.duration))) {
                while (index + 1 < bubbles.length && player.currentTime >= startAt(index + 1)) index++;
            }
            if (active !== bubbles[index]) {
                clearActive();
                active = bubbles[index];
                active?.classList.add('voice-playing');
                onActive?.(active);
            }
            active?.style.setProperty('--wechat-speech-level', level);
            avatar?.style.setProperty('--wechat-speech-level', level);
            frame = requestAnimationFrame(draw);
        };
        const reset = () => {
            cancelAnimationFrame(frame);
            clearActive();
            avatar?.style.removeProperty('--wechat-speech-level');
        };
        const finish = () => {
            if (signal.aborted) return;
            controller.abort();
            reset();
            player.pause();
            onFinish();
            resolve();
        };
        onReady(finish);
        player.src = blobUrl;
        player.onended = null;
        player.onerror = null;
        player.addEventListener('playing', () => {
            cancelAnimationFrame(frame);
            draw();
        }, { signal });
        player.addEventListener('waiting', reset, { signal });
        for (const event of ['ended', 'error']) player.addEventListener(event, finish, { signal });
        player.addEventListener('playing', () => {
            player.addEventListener('pause', finish, { signal });
        }, { once: true, signal });
        readLevels?.(blobUrl, signal).then(result => { levels = result; }).catch(() => {});
        if (onlyLine !== null) {
            player.addEventListener('loadedmetadata', () => {
                player.currentTime = startAt(onlyLine);
                player.play().catch(finish);
            }, { once: true, signal });
        } else {
            player.play().catch(finish);
        }
    });
}
