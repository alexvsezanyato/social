import axios, {AxiosResponse, isAxiosError} from 'axios';

export const http = axios.create({
    baseURL: '/api',
});

export function apiError(error: unknown, fallback: string): string {
    if (!isAxiosError(error)) return fallback;
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return 'The request timed out. Please try again.';
    }
    if (!error.response) return 'Could not reach the server. Check your connection and try again.';

    const {status, data} = error.response;
    if (status === 401) return 'Your session has expired. Please log in again.';
    if (status >= 500) return 'The server could not complete your request. Please try again later.';
    if (typeof data?.message === 'string' && data.message.trim()) return data.message;
    switch (status) {
        case 403: return 'You do not have permission to do that.';
        case 404: return 'The requested item could not be found.';
        case 413: return 'The upload is too large. Choose smaller files.';
        case 429: return 'Too many requests. Please wait and try again.';
        default: return fallback;
    }
}

export async function api<T>(promise: Promise<AxiosResponse<T>>): Promise<T> {
    const response = await promise;
    return response.data;
}
