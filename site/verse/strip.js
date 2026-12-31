/* The Bible as one line, a column for each chapter, with arcs from a verse to its matches. */
const NS = 'http://www.w3.org/2000/svg';
const draw = (tag, attributes = {}, ...kids) => {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
};

export class Strip {
  /* `onPick(k)` runs when a reader points at arc k, `onOpen(k)` when they click it. */
  constructor(books, { onPick, onOpen }) {
    this.start = new Map(); this.sizes = []; this.old = 0;
    books.forEach(([code, , counts], k) => { this.start.set(code, this.sizes.length); this.sizes.push(...counts); if (k === 38) this.old = this.sizes.length; });
    this.svg = draw('svg', { 'aria-hidden': 'true', focusable: 'false' });
    this.from = Object.assign(document.createElement('span'), { className: 'end' });
    this.to = Object.assign(document.createElement('span'), { className: 'end here' });
    this.node = Object.assign(document.createElement('div'), { className: 'strip' });
    this.node.append(this.svg, this.from, this.to);
    this.onPick = onPick; this.onOpen = onOpen;
    this.links = []; this.active = 0;
    new ResizeObserver(() => { if (this.node.clientWidth !== this.width) this.render(false); }).observe(this.node);
  }

  /* How far along the line a verse falls, from 0 to 1. */
  along(ref) {
    const [code, chapter, verse = 1] = ref.split('.');
    const k = this.start.get(code) + Number(chapter) - 1;
    return (k + (Number(verse) - 0.5) / Math.max(this.sizes[k], Number(verse))) / this.sizes.length;
  }

  /* Each link has from, to, kind, strength and the names of its two ends. */
  show(links) { this.links = links; this.active = 0; this.render(true); }

  light(k) {
    if (!this.links[k]) return;
    this.active = k;
    this.arcs?.forEach((arc, i) => arc.classList.toggle('lit', i === k));
    this.arcs?.[k] && this.arcs[k].parentNode.append(this.arcs[k]);
    this.name();
  }

  render(fresh) {
    const w = this.width = this.node.clientWidth, h = this.node.clientHeight;
    if (!w || !h) return;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const floor = this.floor = h - 58, step = w / this.sizes.length;
    const shape = (first, last) => {
      let path = `M${(first * step).toFixed(1)} ${floor}`;
      for (let k = first; k < last; k++) path += `V${(floor + 3 + this.sizes[k] * 0.16).toFixed(1)}H${((k + 1) * step).toFixed(1)}`;
      return `${path}V${floor}Z`;
    };
    const arcs = draw('g');
    this.arcs = this.links.map((link, k) => {
      const [a, b] = [this.along(link.from) * w, this.along(link.to) * w].sort((x, y) => x - y);
      const rx = Math.max(1, (b - a) / 2), ry = Math.min(rx * 0.92, floor - 8);
      const d = `M${a.toFixed(1)} ${floor}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${b.toFixed(1)} ${floor}`;
      const arc = draw('g', { class: `arc ${link.kind}${fresh ? ' fresh-ink' : ''}` },
        draw('path', { d, pathLength: 1, 'stroke-width': (1 + link.strength / 50).toFixed(2), style: `animation-delay:${k * 45}ms` }),
        draw('circle', { cx: (this.along(link.to) * w).toFixed(1), cy: floor, r: 2.6 }),
        draw('path', { d, class: 'reach' }));
      arc.addEventListener('pointerenter', () => this.onPick(k));
      arc.addEventListener('click', () => this.onOpen(k));
      return arc;
    });
    arcs.append(...[...this.arcs].reverse());
    this.svg.replaceChildren(draw('path', { class: 'old', d: shape(0, this.old) }), draw('path', { class: 'new', d: shape(this.old, this.sizes.length) }), arcs);
    this.light(this.active);
    if (!this.links.length) { this.from.hidden = this.to.hidden = true; }
  }

  /* Name the two ends of the lit arc, side by side if they would overlap. */
  name() {
    const link = this.links[this.active];
    this.from.hidden = this.to.hidden = !link;
    if (!link) return;
    this.from.className = `end${this.along(link.from) < this.old / this.sizes.length ? ' of-old' : ''}`;
    this.from.textContent = link.names[0]; this.to.textContent = link.names[1];
    this.to.className = `end here ${link.kind}`;
    const half = [this.from.offsetWidth / 2, this.to.offsetWidth / 2], gap = 8;
    const keep = (x, k) => Math.min(this.width - half[k], Math.max(half[k], x));
    let a = keep(this.along(link.from) * this.width, 0), b = keep(this.along(link.to) * this.width, 1);
    const need = half[0] + half[1] + gap - Math.abs(a - b);
    if (need > 0) {
      const side = a >= b ? 1 : -1;
      a = keep(a + (side * need) / 2, 0); b = a - side * (half[0] + half[1] + gap);
      if (b !== keep(b, 1)) { b = keep(b, 1); a = b + side * (half[0] + half[1] + gap); }
    }
    this.from.style.left = `${a}px`; this.to.style.left = `${b}px`;
  }
}
