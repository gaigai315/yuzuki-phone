function speechCharacters(text) {
    return [...text.matchAll(/\[[a-z][a-z ,'’-]*\]|\s+|([\s\S])/giu)]
        .filter(match => match[1])
        .map(match => ({ character: match[1], offset: match.index }));
}

export function callLineStarts(lines, alignment) {
    const chars = alignment?.characters;
    const times = alignment?.character_start_times_seconds;
    if (!Array.isArray(chars) || !Array.isArray(times) || chars.length !== times.length) return null;
    const aligned = speechCharacters(chars.join(''));
    const spokenLines = lines.map(speechCharacters);
    if (spokenLines.some(line => !line.length)
        || aligned.map(item => item.character).join('') !== spokenLines.flat().map(item => item.character).join('')) return null;
    const timeAtOffset = new Map();
    let offset = 0;
    chars.forEach((character, index) => {
        timeAtOffset.set(offset, times[index]);
        offset += character.length;
    });
    const starts = [0];
    let index = 0;
    for (const line of spokenLines.slice(0, -1)) {
        index += line.length;
        const time = timeAtOffset.get(aligned[index].offset);
        if (!Number.isFinite(time) || time <= starts[starts.length - 1]) return null;
        starts.push(time);
    }
    return starts;
}

const activePlayers = new WeakMap();

export async function playCallClip({ player, clip, bubbles, onlyLine = null, avatar, readLevels, onReady, onFinish, onActive }) {
    activePlayers.get(player)?.();
    const bubble = bubbles.find(Boolean);
    const blobUrl = clip.url;
    await new Promise(resolve => {
        const controller = new AbortController();
        const { signal } = controller;
        let frame = 0;
        let levels;
        let active;
        let started = false;
        let seeking = false;
        const hasValidStarts = clip.starts?.length === clip.ids.length
            && clip.starts.every((time, index) => Number.isFinite(time) && time >= 0
                && (index === 0 || time > clip.starts[index - 1]));
        const startAt = index => hasValidStarts ? clip.starts[index] : clip.fractions[index] * player.duration;
        const clearActive = () => {
            active?.style.removeProperty('--wechat-speech-level');
            active?.classList.remove('voice-playing');
            active = null;
        };
        const draw = () => {
            if (signal.aborted || seeking) return;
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
            if (activePlayers.get(player) === finish) activePlayers.delete(player);
            reset();
            player.pause();
            onFinish();
            resolve();
        };
        activePlayers.set(player, finish);
        onReady(finish);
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
        const play = () => {
            if (signal.aborted || started) return;
            started = true;
            seeking = false;
            player.play().catch(finish);
        };
        if (onlyLine !== null) {
            const seek = () => {
                if (signal.aborted || started || seeking || player.readyState < 1) return;
                const time = startAt(onlyLine);
                if (!Number.isFinite(time)) return;
                if (time === 0) {
                    play();
                    return;
                }
                seeking = true;
                player.addEventListener('seeked', play, { once: true, signal });
                player.currentTime = time;
            };
            player.addEventListener('loadedmetadata', seek, { signal });
            player.addEventListener('durationchange', seek, { signal });
            player.addEventListener('timeupdate', () => {
                if (started && !seeking && onlyLine + 1 < clip.ids.length
                    && player.currentTime >= startAt(onlyLine + 1)) finish();
            }, { signal });
            player.src = blobUrl;
        } else {
            player.src = blobUrl;
            play();
        }
    });
}
