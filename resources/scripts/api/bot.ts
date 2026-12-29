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
    conversationId?: string;
    title?: string;
}

export interface BotDialog { id: string; title: string; updatedAt: string; }

export function getBots() {
    return api<BotInfo[]>(http.get('/bots', {timeout: 10000}));
}

export function getBotDialogs(bot: string) {
    return api<BotDialog[]>(http.get('/bot/conversations', {params: {bot}, timeout: 10000}));
}

export function createBotDialog(bot: string) {
    return api<BotDialog>(http.post('/bot/conversations', {}, {params: {bot}, timeout: 10000}));
}

export function renameBotDialog(bot: string, id: string, title: string) {
    return api<BotDialog>(http.patch('/bot/conversations', {id, title}, {params: {bot}, timeout: 10000}));
}

export function getBotConversation(bot: string, conversation?: string) {
    return api<BotConversation>(http.get('/bot/messages', {params: {bot, conversation}, timeout: 10000}));
}

export function sendToBot(text: string, bot: BotInfo, conversation?: string) {
    return api<BotConversation>(http.post('/bot/messages', {text, provider: bot.provider}, {
        params: {bot: bot.id, conversation}, timeout: 75000,
    }));
}
