import {html, nothing, type ReactiveControllerHost} from 'lit';
import {apiError} from './http-client';

export default class RequestState {
    pending = false;
    error = '';

    constructor(private readonly host: ReactiveControllerHost) {}

    async run<T>(request: () => Promise<T>, fallback: string, success: (result: T) => void) {
        if (this.pending) return;
        this.pending = true;
        this.error = '';
        this.host.requestUpdate();
        let result: T;
        try {
            result = await request();
        } catch (error) {
            this.error = apiError(error, fallback);
            return;
        } finally {
            this.pending = false;
            this.host.requestUpdate();
        }
        success(result);
    }

    feedback(retry?: () => void) {
        if (this.pending) return html`<span role="status">Please wait…</span>`;
        if (!this.error) return nothing;
        return html`<div class="request-error" role="alert">
            ${this.error}
            ${retry ? html`<button type="button" class="text-action" @click=${retry}>Retry</button>` : nothing}
        </div>`;
    }
}
