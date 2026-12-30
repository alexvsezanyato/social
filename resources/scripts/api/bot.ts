import {api, http} from '@/services/http-client';

export interface BotInfo {
    id: string;
    name: string;
    provider: 'anthropic' | 'ollama';
    model: string;
    configured: boolean;
}

export interface BotConversation extends BotInfo {
    messages: {id: number, status?: 'queued' | 'processing' | 'done' | 'failed', error?: string, attempt?: number, role: 'user' | 'assistant', text: string, createdAt: string}[];
    conversationId?: string;
    title?: string;
}

export interface BotDialog { id: string; title: string; updatedAt: string; preview?: string; }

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

export function getBotConversation(bot: string, conversation?: string, before?: number) {
    return api<BotConversation>(http.get('/bot/messages', {params: {bot, conversation, before}, timeout: 10000}));
}

export function sendToBot(content: string | {retry: number, attempt: number}, bot: BotInfo, key: string, conversation?: string) {
    const payload = typeof content === 'string' ? {text: content} : content;
    return api<BotConversation>(http.post('/bot/messages', {...payload, provider: bot.provider}, {
        params: {bot: bot.id, conversation}, headers: {'Idempotency-Key': key}, timeout: 10000,
    }));
}
