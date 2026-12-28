import {api, http} from '@/services/http-client';

export interface BotConversation {
    configured: boolean;
    messages: {role: 'user' | 'assistant', text: string, createdAt: string}[];
}

export function getBotConversation() {
    return api<BotConversation>(http.get('/bot/messages', {timeout: 10000}));
}

export function sendToBot(text: string) {
    return api<BotConversation>(http.post('/bot/messages', {text}, {timeout: 75000}));
}
