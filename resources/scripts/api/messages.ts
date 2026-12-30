import {api, http} from '@/services/http-client';

export interface Message {
    id: number;
    senderId: number;
    recipientId: number;
    text: string;
    createdAt: string;
}

export function getMessages(peerId?: number, before?: number) {
    return api<Message[]>(http.get('/messages', {params: {peerId, before}}));
}

export function sendMessage(recipientId: number, text: string, key: string) {
    return api<Message>(http.post('/messages', {recipientId, text}, {headers: {'Idempotency-Key': key}, timeout: 10000}));
}
