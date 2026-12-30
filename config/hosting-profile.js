// Shared by the browser and the personal Worker. The Worker can decrypt at request time.
const bytes = new TextEncoder();
async function profileKey(token, channel) {
    const material = await crypto.subtle.importKey('raw',bytes.encode(token),'HKDF',false,['deriveKey']);
    return crypto.subtle.deriveKey({
        name:'HKDF',hash:'SHA-256',salt:bytes.encode(channel),info:bytes.encode('yzp/host-profile/v1')
    }, material, {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}

export async function sealProfile(profile, token, channel) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await profileKey(token,channel);
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.encode(JSON.stringify(profile)));
    const packed = btoa(String.fromCharCode(...iv,...new Uint8Array(ciphertext)));
    if (packed.length > 16384) throw Error('独立 API 配置过长');
    return packed;
}

export async function openProfile(packed, token, channel) {
    const data = Uint8Array.from(atob(packed),ch=>ch.charCodeAt(0));
    const key = await profileKey(token,channel);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12));
    return JSON.parse(new TextDecoder().decode(plain));
}
