// Turns Confluence storage format into safe, display-only HTML for the page preview.
// Whitelist only: unknown tags are dropped (their text is kept); no attributes survive except safe hrefs.
const ALLOWED = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'br', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre', 'span', 'div', 'del', 's', 'small', 'sub', 'sup']);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function storageToSafeHtml(storage: string, names: Record<string, string> = {}): string {
  const doc = new DOMParser().parseFromString(`<div>${storage}</div>`, 'text/html');
  return walk(doc.body.firstChild as Element, names);
}

function walk(node: Node, names: Record<string, string>): string {
  let out = '';
  node.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      out += esc(n.textContent ?? '');
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'ac:parameter' && !isStatus(el.parentElement)) {
      return;
    }
    if (tag === 'ac:link') {
      const user = el.querySelector('*');
      const id = user?.getAttribute('ri:account-id');
      if (id) {
        out += `<span class="mention">@${esc(names[id] ?? 'cover')}</span>`;
        return;
      }
      out += walk(el, names);
      return;
    }
    if (tag === 'ac:structured-macro' && isStatus(el)) {
      const title = el.querySelector('[ac\\:name="title"]')?.textContent ?? el.textContent ?? '';
      const lvl = title.toLowerCase();
      out += `<span class="chip risk ${lvl === 'high' ? 'high' : lvl === 'medium' ? 'medium' : 'low'}">${esc(title)}</span>`;
      return;
    }
    if (tag === 'a') {
      const href = el.getAttribute('href') ?? '';
      const safe = /^https?:\/\//i.test(href) ? ` href="${esc(href)}" target="_blank" rel="noreferrer"` : '';
      out += `<a${safe}>${walk(el, names)}</a>`;
      return;
    }
    if (ALLOWED.has(tag)) {
      out += tag === 'br' || tag === 'hr' ? `<${tag}>` : `<${tag}>${walk(el, names)}</${tag}>`;
      return;
    }
    out += walk(el, names);
  });
  return out;
}

function isStatus(el: Element | null): boolean {
  return !!el && el.tagName.toLowerCase() === 'ac:structured-macro' && el.getAttribute('ac:name') === 'status';
}
