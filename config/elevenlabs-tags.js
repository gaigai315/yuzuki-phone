const audioCues = new Set([
    'american accent', 'angrily, fed up', 'angry', 'annoyed', 'australian accent', 'awe',
    'big laugh', 'breath', 'breathes', 'breathless whisper close against ear', 'breathless whisper hot against skin', 'british accent',
    'burps', 'calm', 'calmly', 'casual', 'cheeky', 'cheerfully',
    'childlike tone', 'chuckle', 'clapping', 'clear-throat', 'clears throat', 'continues after a beat',
    'continues softly', 'conversational tone', 'coughs', 'curiously', 'cuts in', 'deadpan',
    'deep voice', 'deliberate', 'dismissive', 'dramatic tone', 'drawn out', 'emm',
    'emphasized', 'exasperated', 'excited', 'exhale', 'explosion', 'fast-paced',
    'flatly', 'flustered', 'french accent', 'frustrated', 'gasps', 'gentle warm voice soft chuckle',
    'german accent', 'giggle', 'groans', 'gulps', 'gunshot', 'happily',
    'happy', 'hesitant', 'hesitates', 'hissing', 'humming', 'indian english',
    'inhale', 'interjecting', 'interrupting', 'irish accent', 'italian accent', 'laughing',
    'laughs', 'laughs harder', 'laughs softly', 'light chuckle', 'lighthearted', 'lip-smacking',
    'low voice breathless close to ear', 'matter-of-fact', 'nervous', 'nervously', 'neutral tone', 'new york accent',
    'overlapping', 'panicking', 'pant', 'pause', 'pauses', 'pirate voice',
    'playfully', 'questioning', 'quietly', 'quietly, after a pause', 'rapid-fire', 'reflective',
    'regretful', 'repeats', 'resigned', 'resigned tone', 'robotic tone', 'rushed',
    'russian accent', 'sad', 'sarcastic tone', 'sarcastically', 'scottish accent', 'serious tone',
    'shouting', 'shouts', 'sigh', 'sigh of relief', 'sighing', 'sighs',
    'slows down', 'sneezes', 'sniffs', 'sniffs slow deep against your neck', 'snorts', 'soft chuckle',
    'soft singing low gentle lullaby', 'sorrowful', 'southern us accent', 'spanish accent', 'stammers', 'starting to speak',
    'stress on next word', 'surprised', 'suspicious tone', 'thick irish accent', 'timidly', 'tired',
    'understated', 'wheezing', 'whisper', 'whispering', 'whispers', 'wistful',
]);

// Recognize compound performance cues while preserving unrelated bracketed text.
export function hideElevenLabsTags(value = '', { callDialogue = false } = {}) {
    return String(value || '').replace(/\[([a-z][a-z ,'’-]*)\](?!\()/gi, (match, text) => {
        const cue = text.toLowerCase().trim();
        const delivery = /\b(?:whispers?|whispering|laughs?|sighs?|breathless|chuckle|voice|tone|accent|singing)\b/.test(cue);
        const performanceCue = callDialogue && text !== text.toUpperCase();
        return audioCues.has(cue) || delivery || performanceCue ? '' : match;
    }).trim();
}
