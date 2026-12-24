/** In-game HUD: room name, task tracker, prompt, toasts, hint card, banner. Pure DOM, no gameplay logic. */
export class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.root = $('hud');
    this.room = $('room-name');
    this.prompt = $('prompt');
    this.promptText = $('prompt-text');
    this.objCount = $('obj-count');
    this.objList = $('obj-list');
    this.toasts = $('toasts');
    this.hintCard = $('hint-card');
    this.hintTag = $('hint-tag');
    this.hintText = $('hint-text');
    this.bannerEl = $('banner');
    this.bannerTitle = $('banner-title');
    this.bannerSub = $('banner-sub');
    this.letterbox = $('letterbox');
    this.lives = $('lives');
    this.coinsEl = $('coins');
    this.coinCount = $('coin-count');
    this.codePips = $('code-pips');
    this.codeCount = $('code-count');
    this.invBadge = $('inv-badge');
    this.jrBadge = $('jr-badge');
    this._hintTimer = null;
    this._bannerTimer = null;
  }

  setVisible(v) {
    this.root.classList.toggle('hidden', !v);
  }

  setRoom(name) {
    this.room.textContent = name;
  }

  setPrompt(text) {
    if (!text) {
      this.prompt.classList.add('hidden');
      return;
    }
    // "\u2713 INSPECTED ..." (an object already looked at) is shown in green after the action
    const at = text.indexOf('\u2713');
    this.promptText.textContent = at < 0 ? text : text.slice(0, at).trimEnd() + ' ';
    if (at >= 0) {
      const tag = document.createElement('span');
      tag.className = text.includes('STILL TO SOLVE') ? 'inspected open' : 'inspected';
      tag.textContent = text.slice(at);
      this.promptText.append(tag);
    }
    this.prompt.classList.remove('hidden');
  }

  setObjectives(snap) {
    this.objCount.textContent = `${snap.requiredDone}/${snap.requiredTotal}`;
    const nodes = [];
    for (const g of snap.groups) {
      if (!g.items.length) continue;
      const head = document.createElement('li');
      head.className = 'grp';
      head.textContent = g.title;
      const n = document.createElement('span');
      n.textContent = `${g.done}/${g.total}`;
      head.append(n);
      nodes.push(head);
      // Every task stays in the list, in its original order; a finished one is ticked and struck through
      for (const it of g.items) {
        const li = document.createElement('li');
        li.className = `${it.done ? 'done' : ''} ${it.required ? '' : 'optional'}`.trim();
        const box = document.createElement('span');
        box.className = 'chk';
        const label = document.createElement('span');
        label.textContent = it.title;
        li.append(box, label);
        nodes.push(li);
      }
    }
    this.objList.classList.toggle('dense', nodes.length > 14); // long lists get a tighter line so they all fit
    this.objList.replaceChildren(...nodes);
  }

  setLives(n, max = 5) {
    this.lives.setAttribute('data-lives', String(n));
    this.lives.setAttribute('aria-label', `${n} of ${max} lives`);
    this.lives.replaceChildren(
      ...Array.from({ length: max }, (_, i) => {
        const el = document.createElement('i');
        el.className = i < n ? 'on' : 'off';
        el.textContent = '\u2665';
        return el;
      }),
    );
  }

  /** Genesis coins; `delta` makes the counter pulse (green when earned, pink when spent). */
  setCoins(n, delta = 0) {
    this.coinCount.textContent = String(n);
    this.coinsEl.setAttribute('aria-label', `${n} Genesis coins`);
    this.coinsEl.classList.toggle('empty', n === 0);
    if (!delta) return;
    const cls = delta > 0 ? 'earned' : 'spent';
    this.coinsEl.classList.remove('earned', 'spent');
    void this.coinsEl.offsetWidth; // restart the animation
    this.coinsEl.classList.add(cls);
  }

  setCode(count, total) {
    this.codeCount.textContent = `${count}/${total}`;
    this.codePips.replaceChildren(
      ...Array.from({ length: total }, (_, i) => {
        const el = document.createElement('i');
        el.className = i < count ? 'on' : '';
        return el;
      }),
    );
  }

  /** The running punishment and the time it has left; null hides it. */
  setPenalty(label, seconds = 0, total = 1) {
    const el = document.getElementById('penalty');
    el.classList.toggle('hidden', !label);
    if (!label) return;
    document.getElementById('penalty-name').textContent = label;
    document.getElementById('penalty-time').textContent = `${Math.ceil(seconds)}s`;
    document.getElementById('penalty-bar').style.transform = `scaleX(${Math.max(0, seconds / total)})`;
  }

  setBadges({ items, unread }) {
    this.invBadge.textContent = `INVENTORY${items ? ` (${items})` : ''}`;
    this.jrBadge.textContent = `JOURNAL${unread ? ` (${unread} new)` : ''}`;
    this.jrBadge.classList.toggle('alert', unread > 0);
  }

  toast(text, kind = 'info', ms = 4800) {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 500);
    }, ms);
  }

  showHint(tag, text, ms = 11000) {
    this.hintTag.textContent = tag;
    this.hintText.textContent = text;
    this.hintCard.classList.remove('hidden');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.hintCard.classList.add('hidden'), ms);
  }

  banner(title, sub, ms = 6500) {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.bannerEl.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this.bannerEl.classList.add('hidden'), ms);
  }

  setLetterbox(on) {
    this.letterbox.classList.toggle('on', on);
  }
}
