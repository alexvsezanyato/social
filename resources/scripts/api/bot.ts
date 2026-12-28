import {api, http} from '@/services/http-client';

export interface BotInfo {
    id: string;
    name: string;
    provider: 'anthropic' | 'ollama';
    model: string;
    configured: boolean;
}

export interface BotConversation extends BotInfo {
    messages: {role: 'user' | 'assistant', text: string, createdAt: string}[];
}

export function getBots() {
    return api<BotInfo[]>(http.get('/bots', {timeout: 10000}));
}

export function getBotConversation(bot: string) {
    return api<BotConversation>(http.get('/bot/messages', {params: {bot}, timeout: 10000}));
}

export function sendToBot(text: string, bot: BotInfo) {
    return api<BotConversation>(http.post('/bot/messages', {text, provider: bot.provider}, {
        params: {bot: bot.id}, timeout: 75000,
    }));
}
