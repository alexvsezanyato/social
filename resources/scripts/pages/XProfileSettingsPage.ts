import XElement from '@/ui/XElement';
import {apiError} from '@/services/http-client';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {patchUser} from '@/api/user';
import {currentUser} from '@/states';

const fields = [
    {key: 'public', label: 'Public name', limit: 20, placeholder: 'Alex Smith', hint: 'You need a public name to post or comment.'},
    {key: 'city', label: 'City', limit: 80, placeholder: 'Novosibirsk', hint: ''},
    {key: 'occupation', label: 'Occupation', limit: 100, placeholder: 'Software developer', hint: ''},
    {key: 'interests', label: 'Interests', limit: 200, placeholder: 'Cycling, jazz, photography', hint: 'Separate interests with commas.'},
    {key: 'bio', label: 'About me', limit: 300, placeholder: 'Tell people a little about yourself…', hint: 'Up to 300 characters. Profile details are visible in friend suggestions.'},
] as const;

@customElement('x-profile-settings-page')
export default class XProfileSettingsPage extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        x-block { overflow: hidden; }

        .set-desc {
            padding: var(--card-padding) 0;
            margin: 0 var(--card-padding);
            border-top: 1px dashed var(--divider);
            color: var(--muted);
            font-size: var(--caption-size);
        }

        .input {
            display: flex;
            flex-direction: column;
            padding: var(--card-padding);
            gap: var(--compact-gap);
            cursor: text;
            transition: background-color var(--hover-time) ease;
        }

        .input > span { font-weight: var(--medium); }
        .input:hover, .input:focus-within { background: var(--hover); }
        input, textarea {
            width: 100%;
            min-width: 0;
            padding: 0;
            border: none;
            background: transparent;
            font: inherit;
        }
        .error { color: var(--error); margin: 0; }

        .save-actions {
            display: flex;
            align-items: center;
            gap: var(--item-gap);
        }

        .saved {
            display: flex;
            align-items: center;
            min-height: var(--action-height);
            padding: 0 var(--card-padding);
            border-radius: var(--control-radius);
            font-weight: bold;
            gap: var(--compact-gap);
            background: var(--success-bg);
            color: var(--success);
            visibility: hidden;
            opacity: 0;
            transform: translateY(4px);
            transition: opacity var(--feedback-time) ease, transform var(--feedback-time) ease, visibility var(--feedback-time);
        }

        .saved svg {
            background: var(--primary);
            color: var(--on-primary);
            border-radius: 50%;
        }

        .saved[aria-hidden="false"] {
            visibility: visible;
            opacity: 1;
            transform: translateY(0);
        }
    `];

    @state()
    private _error = '';

    @state()
    private _status: 'idle' | 'saving' | 'saved' = 'idle';

    private _savedTimer?: ReturnType<typeof setTimeout>;

    private readonly bioObserver = CSS.supports('field-sizing', 'content')
        ? null : new ResizeObserver(() => this.resizeBio());

    private resizeBio() {
        const field = this.shadowRoot.querySelector('textarea');
        if (field) this.fitTextarea(field);
    }

    protected updated() {
        if (!this.bioObserver) return;
        const field = this.shadowRoot.querySelector('textarea');
        if (field) this.bioObserver.observe(field);
        this.resizeBio();
    }

    disconnectedCallback() {
        this.bioObserver?.disconnect();
        clearTimeout(this._savedTimer);
        if (this._status === 'saved') this._status = 'idle';
        super.disconnectedCallback();
    }

    private onInput(event: Event) {
        if (this.bioObserver && event.target instanceof HTMLTextAreaElement) this.resizeBio();
        clearTimeout(this._savedTimer);
        this._error = '';
        this._status = 'idle';
    }

    render() {
        const saving = this._status === 'saving';
        return html`
            <h3>Profile settings</h3>

            <form class="sections" @input=${this.onInput} @submit=${this.save}>
                <x-blocks>
                    ${fields.map(({key, label, limit, placeholder, hint}) => html`
                        <x-block>
                            <label class="input">
                                <span>${label}</span>
                                ${key === 'bio' ? html`
                                    <textarea class="autogrow" name=${key} placeholder=${placeholder} rows="1" maxlength=${limit} ?disabled=${saving}
                                        .value=${currentUser()[key]}></textarea>
                                ` : html`
                                    <input name=${key} placeholder=${placeholder} maxlength=${limit} ?disabled=${saving}
                                        .value=${currentUser()[key]}>
                                `}
                            </label>
                            ${hint ? html`<div class="set-desc">${hint}</div>` : ''}
                        </x-block>
                    `)}
                </x-blocks>
                ${this._error ? html`<p class="error" role="alert">${this._error}</p>` : ''}
                <div class="save-actions">
                    <button type="submit" class="primary-action" ?disabled=${saving}>
                        ${saving ? 'Saving…' : 'Apply'}
                    </button>
                    <span role="status">
                        <span class="saved" aria-hidden=${this._status !== 'saved'}>
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none"
                                 stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                                <path d="M5 10l3.3 3.3L15 6.6" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                            Saved
                        </span>
                    </span>
                </div>
            </form>
        `;
    }

    async save(event: SubmitEvent) {
        event.preventDefault();
        if (this._status === 'saving') return;

        clearTimeout(this._savedTimer);
        this._error = '';
        this._status = 'saving';
        const user = currentUser();
        const form = new FormData(event.currentTarget as HTMLFormElement);
        const changes: Partial<Record<typeof fields[number]['key'], string>> = {};
        for (const {key} of fields) {
            const value = String(form.get(key) ?? '').trim();
            if (value !== user[key]) changes[key] = value;
        }
        try {
            if (Object.keys(changes).length) {
                await patchUser(user.id, changes);
                Object.assign(user, changes);
            }
            this._status = 'saved';
            this._savedTimer = setTimeout(() => {
                this._status = 'idle';
            }, 2500);
        } catch (error) {
            this._status = 'idle';
            this._error = apiError(error, 'Could not save your settings. Please try again.');
        }
    }
}