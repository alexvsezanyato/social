import XElement from '@/ui/XElement';
import {http, apiError} from '@/services/http-client';
import {CSSResultGroup, css, html} from 'lit';
import {state} from 'lit/decorators.js';

export default abstract class XAuthPage extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        :host {
            width: 100%;
            box-sizing: border-box;
            padding: 56px var(--page-padding);
            min-height: 100dvh;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            gap: var(--card-gap);
        }

        .link {
            color: var(--link);
        }

        .form {
            background: var(--surface);
            display: flex;
            flex-direction: column;
            gap: var(--card-gap);
            box-shadow: 0 15px 50px 0 var(--shadow);
            border: 1px solid var(--border);
            padding: var(--page-padding);
            border-radius: var(--card-radius);
            width: min(300px, 100%);
            text-align: center;
        }

        .form .title {
            font-size: 20px;
            font-weight: bold;
        }

        .form input, .form .primary-action {
            padding: var(--card-padding);
            width: 100%;
            font-size: 16px;
        }

        .form input {
            border: 1px solid var(--border);
            border-radius: var(--control-radius);
        }

        .form input:hover:not(:focus) {
            box-shadow: 0 0 0 1px var(--border);
        }

        .form input:focus {
            border-color: var(--muted);
        }

        [role=alert], [role=status] {
            line-height: 1.4;
            color: var(--error);
        }

        [role=status] {
            color: var(--success);
        }

        [role=alert]:empty {
            display: none;
        }
    `];

    protected abstract readonly registering: boolean;

    @state() private pending = false;
    @state() private error = '';

    render() {
        const register = this.registering;
        const registered = !register && new URL(window.location.href).searchParams.get('registered') === '1';
        return html`
            <form class="form" @submit=${this.submit} @input=${() => this.error = ''} aria-busy=${this.pending}>
                <div class="title">${register ? 'Register' : 'Login'}</div>
                ${registered && !this.error ? html`<div role="status">Account created. Log in to continue.</div>` : ''}
                <input name="login" required autocomplete="username" placeholder="Login" ?readonly=${this.pending}>
                <input name="password" required type="password" placeholder="Password" ?readonly=${this.pending}
                       autocomplete=${register ? 'new-password' : 'current-password'}>
                ${register ? html`
                    <input name="prepeat" required autocomplete="new-password" type="password"
                           placeholder="Repeat password" ?readonly=${this.pending}>
                    <input name="age" required type="number" min="14" placeholder="Age" ?readonly=${this.pending}>
                ` : ''}
                <div role="alert">${this.error}</div>
                <button class="primary-action" type="submit" ?disabled=${this.pending}>
                    ${this.pending ? (register ? 'Creating account…' : 'Logging in…') : 'Submit'}
                </button>
            </form>
            <div>Or ${register ? html`<a class="link" href="/auth/login">login</a>`
                : html`<a class="link" href="/auth/register">register</a>`}</div>
        `;
    }

    private async submit(event: SubmitEvent) {
        event.preventDefault();
        if (this.pending) return;
        const data = Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement));
        this.error = '';
        this.pending = true;
        try {
            const url = this.registering ? '/auth/register' : '/auth/login';
            const response = await http.post(url, data, {timeout: 15000});
            if (response.status !== 204) throw new Error('Unexpected authentication response');
            window.location.href = this.registering ? '/auth/login?registered=1' : '/';
        } catch (error) {
            this.error = apiError(error, this.registering
                ? 'Could not create your account. Please try again.'
                : 'Could not log in. Please try again.');
            this.pending = false;
        }
    }
}
