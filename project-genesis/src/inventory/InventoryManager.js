/**
 * Collected items. Adding an item twice is a no-op, so rewards can never be collected repeatedly.
 * Items may be *used* at a specific place (e.g. the access chip at the exit lock).
 * Events: inventory:added { id, def }, inventory:used { id, target }
 */
export class InventoryManager {
  constructor({ bus, state, items }) {
    this.bus = bus;
    this.state = state;
    this.items = items;
    bus.on('puzzle:completed', ({ def }) => {
      if (def.reward?.item) this.add(def.reward.item);
    });
  }

  has(id) {
    return this.state.inventory.includes(id);
  }

  isUsed(id) {
    return this.state.usedItems.includes(id);
  }

  add(id) {
    if (!this.items[id] || this.has(id)) return false;
    this.state.inventory.push(id);
    this.bus.emit('inventory:added', { id, def: this.items[id] });
    return true;
  }

  use(id, target = null) {
    if (!this.has(id) || this.isUsed(id)) return false;
    this.state.usedItems.push(id);
    this.bus.emit('inventory:used', { id, target });
    return true;
  }

  list() {
    return this.state.inventory.map((id) => ({ ...this.items[id], used: this.isUsed(id) }));
  }
}
