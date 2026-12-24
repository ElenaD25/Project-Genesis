import { h } from './dom.js';

/** Inventory screen (key I). Shows collected items with details; read-only. */
export class InventoryUI {
  constructor({ root, getItems }) {
    this.root = root;
    this.getItems = getItems;
    this.selected = null;
  }

  open() {
    this.render();
    this.root.classList.remove('hidden');
  }

  close() {
    this.root.classList.add('hidden');
  }

  render() {
    const items = this.getItems();
    if (!items.find((i) => i.id === this.selected)) this.selected = items[0]?.id ?? null;
    const sel = items.find((i) => i.id === this.selected);
    this.root.replaceChildren(
      h(
        'div',
        { class: 'holo wide' },
        h('div', { class: 'holo-tag' }, 'INVENTORY'),
        h('h2', {}, `ITEMS (${items.length})`),
        items.length === 0
          ? h('p', { class: 'empty', id: 'inv-empty' }, 'You are carrying nothing yet.')
          : h(
              'div',
              { class: 'split' },
              h(
                'div',
                { class: 'grid', id: 'inv-grid' },
                items.map((it) =>
                  h(
                    'button',
                    { class: `slot ${it.id === this.selected ? 'sel' : ''} ${it.color ?? ''}`, 'data-item': it.id, onclick: () => ((this.selected = it.id), this.render()) },
                    h('span', { class: 'ico' }, it.icon),
                    h('span', { class: 'nm' }, it.name),
                    it.used ? h('em', {}, 'USED') : null,
                  ),
                ),
              ),
              sel
                ? h('div', { class: 'detail', id: 'inv-detail' }, h('div', { class: 'holo-tag' }, sel.type), h('h3', {}, sel.name), h('p', {}, sel.description), sel.used ? h('p', { class: 'pz-small' }, 'Already used.') : null, sel.chapter2 ? h('p', { class: 'pz-small' }, 'Left behind by Subject 04. Kept in your save for Chapter 2.') : null)
                : null,
            ),
        h('div', { class: 'holo-foot' }, 'Press ', h('span', { class: 'key' }, 'I'), ' or ', h('span', { class: 'key' }, 'ESC'), ' to close'),
      ),
    );
  }
}
