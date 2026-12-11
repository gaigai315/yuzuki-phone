// Shared by online replies and story-to-phone synchronization.
export function parseWechatPaymentAction(value) {
    const match = String(value || '').trim().match(/^\[(领取转账|收款|领取(?:拼手气|均分|平均|群)?红包|退回转账|退回红包)\s*(?:[¥￥]\s*(\d+(?:\.\d+)?))?\](?:\s*[（(]\s*([^）)]*)\s*[）)])?$/);
    if (!match) return null;
    const marker = match[1].trim();
    const amount = match[2] ? Number.parseFloat(match[2]).toFixed(2) : '';
    return {
        type: 'payment_action', action: marker.includes('退回') ? 'refund' : 'accept',
        targetType: marker.includes('红包') ? 'redpacket' : 'transfer',
        claimMode: marker.includes('拼手气') ? 'lucky' : /均分|平均|群/.test(marker) ? 'average' : 'single',
        amount, note: String(match[3] || '').trim(), content: `[${marker}${amount ? `¥${amount}` : ''}]`
    };
}


export function captureWechatPaymentState(message = {}) {
    const fields = ['status', 'claims', 'packetClaimCount', 'claimedAmount', 'remainingAmount', 'lastClaimedBy',
        'lastClaimedAmount', 'paymentHandledBy', 'paymentHandledAt'];
    return Object.fromEntries(fields.map(key => [key, message[key] === undefined ? null
        : JSON.parse(JSON.stringify(message[key]))]));
}

export function parseWechatGroupRedPacket(content) {
    const detailedGroupRedPacketMatch = content.match(/\[群红包\s*[｜|]\s*类型[：:]\s*(拼手气红包|均分红包|平均分红包)\s*[｜|]\s*总金额[：:]\s*[¥￥]?\s*(\d+(?:\.\d+)?)\s*[｜|]\s*红包个数[：:]\s*(\d+)\s*\](?:\s*[（(]\s*状态[：:]\s*(未领取|部分领取|已领取|已领完|已退回)[^）)]*[）)])?/);
    if (detailedGroupRedPacketMatch) {
        const packetType = String(detailedGroupRedPacketMatch[1] || '').trim();
        const amount = Number.parseFloat(detailedGroupRedPacketMatch[2] || 0);
        const packetCount = Math.max(0, Number.parseInt(detailedGroupRedPacketMatch[3] || 0, 10) || 0);
        const statusText = String(detailedGroupRedPacketMatch[4] || '').trim();
        const status = statusText === '已退回'
            ? 'refunded'
            : (statusText === '已领取' || statusText === '已领完' ? 'opened' : 'sent');
        return {
            type: 'redpacket',
            isGroupPacket: true,
            packetMode: packetType === '拼手气红包' ? 'group_lucky' : 'group_average',
            amount: Number.isFinite(amount) ? amount.toFixed(2) : '0.00',
            count: packetCount,
            packetCount,
            claims: [],
            packetClaimCount: 0,
            wish: '恭喜发财，大吉大利',
            status,
            content: '[群红包]'
        };
    }
    return null;
}
