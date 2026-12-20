/**
 * Picks what an interactable shows. `variants` are checked in order; the first whose
 * `requires` flags are all set (and `excludes` flags unset) wins, else the default `content`.
 * {tokens} in lines are filled from `tokens` (e.g. {done}/{total}).
 */
export function resolveContent(def, getFlag, tokens = {}) {
  let content = def.content;
  let extras = {};
  for (const v of def.variants ?? []) {
    const ok = (v.requires ?? []).every((f) => getFlag(f)) && !(v.excludes ?? []).some((f) => getFlag(f));
    if (ok) {
      content = v.content;
      extras = { journal: v.journal, setsFlag: v.setsFlag, effects: v.effects };
      break;
    }
  }
  const fill = (s) => s.replace(/\{(\w+)\}/g, (m, k) => (k in tokens ? String(tokens[k]) : m));
  return { ...content, lines: content.lines.map(fill), extras };
}
