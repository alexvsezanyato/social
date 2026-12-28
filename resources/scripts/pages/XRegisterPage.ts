import {customElement} from 'lit/decorators.js';
import XAuthPage from './XAuthPage';

@customElement('x-register-page')
export default class XRegisterPage extends XAuthPage {
    protected readonly registering = true;
}
