import XElement from '@/ui/XElement';
import {http, apiError} from '@/services/http-client';
import {CSSResultGroup, css, html} from 'lit';
import {state} from 'lit/decorators.js';

export default abstract class XAuthPage extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        :host {
            width: 100%;
            min-height: 100dvh;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            gap: 10px;
        }

        .link {
            color: var(--link);
        }

        .form {
            background: var(--surface);
            display: flex;
            flex-direction: column;
            gap: 10px;
            box-shadow: 0 15px 50px 0 var(--shadow);
            border: 1px solid var(--divider);
            padding: 15px;
            border-radius: 8px;
            width: 300px;
            text-align: center;
            font-size: 20px;
        }

        .form .title {
            font-weight: bold;
        }

        .form input, .form .submit {
            padding: 10px;
            border-radius: 5px;
            border: 1px solid var(--border);
            width: 100%;
            font-size: 13px;
            cursor: pointer;
            font-family: "Times New Roman", Times, serif;
            font-size: 16px;
        }

        .form input:hover:not(:focus) {
            box-shadow: 0 0 0 1px var(--border);
        }

        .form input:focus {
            border-color: var(--muted);
        }

        .form .submit {
            color: var(--on-primary);
            background: var(--primary);
            border: none;
            box-shadow: 0 3px 0 var(--primary-edge);
            transition: all .1s ease;
        }

        .form .submit:enabled:hover {
            background: var(--primary-hover);
        }

        .form .submit:enabled:active {
            transform: translate(0, 3px);
            box-shadow: none;
        }

        .submit:disabled {
            opacity: .7;
            cursor: wait;
        }

        [role=alert], [role=status] {
            font: 14px/1.4 Arial, sans-serif;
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
                <button class="submit" type="submit" ?disabled=${this.pending}>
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
