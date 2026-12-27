import XElement from '@/ui/XElement';
import axios from 'axios';
import {CSSResultGroup, LitElement, css, html} from 'lit';
import {customElement} from 'lit/decorators.js';

@customElement('x-register-page')
export default class XRegisterPage extends XElement {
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
        .form input:hover {
            box-shadow: 0 0 0 1px var(--border);
        }
        .form input:focus {
            outline: none;
            border: 1px solid var(--focus);
            box-shadow: 0 0 0 1px var(--focus);
        }
        .form .submit {
            color: var(--text);
            background: var(--raised);
            box-shadow: 0 2px 0 0 var(--border);
            border: 1px solid var(--border);
            transition: all .1s ease;
        }
        .form .submit:hover {
            background: var(--hover);
            box-shadow: 0 2px 0 0 var(--border);
        }
        .form .submit:active {
            transform: translate(0, 3px);
            box-shadow: none;
        }
        .form input::placeholder {
            color: var(--placeholder);
        }
    `];

    render() {
        return html`
            <div class="form"> 
                <div class="title">Register</div> 
                <input name="login" required autocomplete="off" type="text" placeholder="Login">
                <input name="password" required autocomplete="new-password" type="password" placeholder="Password">
                <input name="password-repeat" required autocomplete="new-password" type="password" placeholder="Repeat password">
                <input name="age" required type="text" placeholder="Age">
                <button class="submit" @click="${this.submit}">Submit</button>
            </div>
            <div>Or <a class="link" href="/auth/login">login</a></div>
        `;
    }

    submit() {
        axios.post('/api/auth/register', {
            login: (this.shadowRoot.querySelector('[name="login"]') as HTMLInputElement).value,
            password: (this.shadowRoot.querySelector('[name="password"]') as HTMLInputElement).value,
            prepeat: (this.shadowRoot.querySelector('[name="password-repeat"]') as HTMLInputElement).value,
            age: (this.shadowRoot.querySelector('[name="age"]') as HTMLInputElement).value,
        }).then(() => {
            window.location.href = '/auth/login';
        });
    }
}