import {customElement} from 'lit/decorators.js';
import XAuthPage from './XAuthPage';

@customElement('x-login-page')
export default class XLoginPage extends XAuthPage {
    protected readonly registering = false;
}
