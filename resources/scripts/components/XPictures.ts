import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {map} from 'lit/directives/map.js';
import IPicture from '@/types/picture';

@customElement('x-pictures')
export default class XPictures extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr));
            gap: var(--item-gap);
        }

        .item {
            border-radius: var(--card-radius);
            aspect-ratio: 4 / 3;
            max-height: 300px;
        }
    `];

    @property({attribute: false})
    public data: IPicture[];

    render() {
        return map(this.data, picture => html`<a href="/pictures/${picture.id}/download">
            <div class="item" style="background: url('/pictures/${picture.id}/download') center / cover no-repeat"></div>
        </a>`);
    }
}