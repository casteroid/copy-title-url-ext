// Runs inside the page via scripting.executeScript: it is serialised, so it
// must not reference anything from this module. Chrome resolves executeScript
// with a null result when this rejects, so success is signalled by returning true.
// `linkUrl` is the clicked link's URL as the browser reported it; `url` is the one to copy.
export const copyToClipboard = async (useSelection: boolean, url: string, linkUrl: string | null = null) => {
  const readLinkText = () => {
    // biome-ignore lint/performance/useDomNodeTextContent: textContent runs adjacent blocks together and includes hidden text.
    const textOf = (link: HTMLElement) => link.innerText.replace(/\s+/g, " ").trim();
    // Right-clicking focuses the link, which tells apart links that share a URL. Pages that
    // cancel mousedown leave the focus elsewhere, so the focused link must have the clicked URL.
    let focused = document.activeElement;
    while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
    const focusedLink = focused?.closest<HTMLAnchorElement>("a[href]");
    if (focusedLink?.href === linkUrl) return textOf(focusedLink);
    const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
    const texts = new Set(links.filter(({ href }) => href === linkUrl).map(textOf));
    return texts.size === 1 ? [...texts][0] : "";
  };
  const readSelection = () => (useSelection ? getSelection()?.toString().trim() : "");
  const readTitle = () => document.title.replace(/^\(\d+\+?\)\s+/, "");
  const text = linkUrl === null ? readSelection() || readTitle() : readLinkText() || url;
  const plain = `${text}\n${url}`;
  // ClipboardItem is missing in Firefox before 127: copy plain text only there.
  if (typeof ClipboardItem === "undefined") {
    await navigator.clipboard.writeText(plain);
    return true;
  }
  const escapeHtml = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const html = `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
  await navigator.clipboard.write([
    new ClipboardItem({
      "text/plain": new Blob([plain], { type: "text/plain" }),
      "text/html": new Blob([html], { type: "text/html" }),
    }),
  ]);
  return true;
};
