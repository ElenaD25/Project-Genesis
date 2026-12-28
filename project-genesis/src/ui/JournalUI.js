import { h } from './dom.js';

/** Journal screen (key J). Entries are grouped by category; opening one marks it read. */
export class JournalUI {
  constructor({ root, getEntries, categories, onRead }) {
    this.root = root;
    this.getEntries = getEntries;
    this.categories = categories;
    this.onRead = onRead;
    this.selected = null;
  }

  open() {
    const entries = this.getEntries();
    if (!entries.find((e) => e.id === this.selected)) {
      this.selected = (entries.find((e) => e.unread) ?? entries[entries.length - 1])?.id ?? null;
    }
    if (this.selected) this.onRead(this.selected);
    this.render();
    this.root.classList.remove('hidden');
    this.root.querySelector('#jr-item-sel')?.scrollIntoView({ block: 'nearest' }); // opening: show the selected entry
  }

  close() {
    this.root.classList.add('hidden');
  }

  render() {
    // Keep the list where it was scrolled to: picking an entry low in the list must not jump it back to the top
    const listTop = this.root.querySelector('#jr-list')?.scrollTop ?? 0;
    const entries = this.getEntries();
    const sel = entries.find((e) => e.id === this.selected);
    this.root.replaceChildren(
      h(
        'div',
        { class: 'holo wide' },
        h('div', { class: 'holo-tag' }, 'JOURNAL'),
        h('h2', {}, `NOTES (${entries.length})`),
        entries.length === 0
          ? h('p', { class: 'empty', id: 'jr-empty' }, 'Nothing recorded yet. Documents and observations you find are kept here.')
          : h(
              'div',
              { class: 'split' },
              h(
                'div',
                { class: 'list', id: 'jr-list' },
                this.categories.flatMap((c) => {
                  const es = entries.filter((e) => e.category === c.id);
                  return es.length
                    ? [
                        h('div', { class: 'cat' }, c.label),
                        ...es.map((e) =>
                          h(
                            'button',
                            { class: `jr-item ${e.id === this.selected ? 'sel' : ''}`, id: e.id === this.selected ? 'jr-item-sel' : null, 'data-entry': e.id, onclick: () => ((this.selected = e.id), this.onRead(e.id), this.render()) },
                            e.title,
                            e.unread ? h('i', { class: 'new' }, 'NEW') : null,
                            e.optional ? h('em', {}, 'OPTIONAL') : null,
                          ),
                        ),
                      ]
                    : [];
                }),
              ),
              sel ? h('div', { class: 'detail', id: 'jr-detail' }, h('div', { class: 'holo-tag' }, sel.category.toUpperCase()), h('h3', {}, sel.title), String(sel.text ?? '').split('\n\n').map((p) => h('p', {}, p))) : null,
            ),
        h('div', { class: 'holo-foot' }, 'Press ', h('span', { class: 'key' }, 'J'), ' or ', h('span', { class: 'key' }, 'ESC'), ' to close'),
      ),
    );
    const list = this.root.querySelector('#jr-list');
    if (list) list.scrollTop = listTop;
  }
}
