// PROTOTYPE — the browser half. Runs once per page inside page.evaluate()
// and returns plain data. Nothing here judges anything.

export function measureInPage() {
  const MAX_ELEMENTS = 4000;

  function cssPath(el: Element): string {
    const parts: string[] = [];
    let node: Element | null = el;
    let depth = 0;
    while (node && node.nodeType === 1 && depth < 8) {
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) {
        parts.unshift('#' + node.id);
        break;
      }
      const parent: Element | null = node.parentElement;
      if (!parent) {
        parts.unshift(node.tagName.toLowerCase());
        break;
      }
      const sameTag = Array.prototype.filter.call(
        parent.children,
        (c: Element) => c.tagName === node!.tagName,
      ) as Element[];
      const idx = sameTag.indexOf(node) + 1;
      parts.unshift(
        sameTag.length > 1
          ? node.tagName.toLowerCase() + ':nth-of-type(' + idx + ')'
          : node.tagName.toLowerCase(),
      );
      node = parent;
      depth++;
    }
    return parts.join(' > ');
  }

  function label(el: Element): string {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? '#' + el.id : '';
    const cls = el.className && typeof el.className === 'string'
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '';
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return (tag + id + cls + (text ? ' — "' + text + '"' : '')).slice(0, 90);
  }

  function directText(el: Element): string {
    let out = '';
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) out += n.nodeValue || '';
    }
    return out.trim();
  }

  const INTERACTIVE = 'a[href],button,input,select,textarea,[role="button"],[role="link"],[onclick]';

  const all = Array.from(document.querySelectorAll('body *')).slice(0, MAX_ELEMENTS);
  const index = new Map<Element, number>();
  all.forEach((el, i) => index.set(el, i));

  const elements = all.map((el, i) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const dt = directText(el);
    const isImg = el.tagName === 'IMG';
    const img = isImg ? (el as HTMLImageElement) : null;
    const parentEl = el.parentElement;
    const interactive = el.matches(INTERACTIVE);

    return {
      i,
      parent: parentEl && index.has(parentEl) ? index.get(parentEl)! : -1,
      sel: cssPath(el),
      label: label(el),
      tag: el.tagName.toLowerCase(),
      rect: { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
      scrollW: el.scrollWidth,
      scrollH: el.scrollHeight,
      clientW: el.clientWidth,
      clientH: el.clientHeight,
      fontSize: parseFloat(cs.fontSize) || 0,
      overflowX: cs.overflowX,
      overflowY: cs.overflowY,
      display: cs.display,
      visibility: cs.visibility,
      opacity: parseFloat(cs.opacity),
      position: cs.position,
      hasText: dt.length > 0,
      textLen: dt.length,
      interactive,
      inlineInText: interactive && !!parentEl && directText(parentEl).length > 0,
      childCount: el.children.length,
      descendantTextLen: (el.textContent || '').trim().length,
      img: img
        ? {
            natW: img.naturalWidth,
            natH: img.naturalHeight,
            complete: img.complete,
            broken: img.complete && img.naturalWidth === 0,
            src: (img.currentSrc || img.src || '').slice(0, 200),
          }
        : null,
    };
  });

  const de = document.documentElement;
  return {
    title: document.title,
    viewport: { w: window.innerWidth, h: window.innerHeight },
    doc: { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight, clientH: de.clientHeight },
    elements,
  };
}
