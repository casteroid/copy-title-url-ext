import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard } from "../../app/scripts/copy";

const TITLE = 'A [weird] "title" & <stuff>';
const writeText = vi.fn<(text: string) => Promise<void>>();
const write = vi.fn<(items: ClipboardItem[]) => Promise<void>>();
let selection = "";

class FakeClipboardItem {
  items: Record<string, Blob>;
  constructor(items: Record<string, Blob>) {
    this.items = items;
  }
}

// What the last clipboard.write call put on the clipboard, by MIME type.
const written = async () => {
  const item = write.mock.calls.at(-1)?.[0][0] as unknown as FakeClipboardItem | undefined;
  if (!item) throw new Error("clipboard.write was not called");
  const entries = Object.entries(item.items).map(async ([type, blob]) => [type, await blob.text()] as const);
  return Object.fromEntries(await Promise.all(entries));
};

beforeEach(() => {
  selection = "";
  writeText.mockReset().mockResolvedValue(undefined);
  write.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("document", { title: TITLE });
  vi.stubGlobal("getSelection", () => ({ toString: () => selection }));
  vi.stubGlobal("navigator", { clipboard: { writeText, write } });
  vi.stubGlobal("ClipboardItem", FakeClipboardItem);
});

afterEach(() => vi.unstubAllGlobals());

describe("copyToClipboard", () => {
  it("writes the title and URL as plain text and as an escaped HTML link", async () => {
    await expect(copyToClipboard(false, "https://a.com/?q=1&r=2")).resolves.toBe(true);
    expect(await written()).toEqual({
      "text/plain": `${TITLE}\nhttps://a.com/?q=1&r=2`,
      "text/html": '<a href="https://a.com/?q=1&amp;r=2">A [weird] &quot;title&quot; &amp; &lt;stuff&gt;</a>',
    });
  });

  it.each([
    { title: "(3) Inbox", expected: "Inbox" },
    { title: "(12) Inbox (4)", expected: "Inbox (4)" },
    { title: "(99+) Updates", expected: "Updates" },
    { title: "Inbox (3)", expected: "Inbox (3)" },
    { title: "(3)D", expected: "(3)D" },
    { title: "(Draft) Notes", expected: "(Draft) Notes" },
  ])("copies $title as $expected", async ({ title, expected }) => {
    document.title = title;
    await copyToClipboard(false, "https://a.com/");
    expect(await written()).toEqual({
      "text/plain": `${expected}\nhttps://a.com/`,
      "text/html": `<a href="https://a.com/">${expected}</a>`,
    });
  });

  it("keeps a leading count in selected text", async () => {
    selection = "(3) Items";
    await copyToClipboard(true, "https://a.com/");
    expect((await written())["text/plain"]).toBe("(3) Items\nhttps://a.com/");
  });

  it.each([
    { useSelection: true, selected: "  picked text \n", first: "picked text" },
    { useSelection: true, selected: " \n ", first: TITLE },
    { useSelection: false, selected: "picked text", first: TITLE },
  ])("copies $first when useSelection is $useSelection and the selection is $selected", async (c) => {
    selection = c.selected;
    await copyToClipboard(c.useSelection, "https://a.com/");
    expect((await written())["text/plain"]).toBe(`${c.first}\nhttps://a.com/`);
  });

  it("falls back to plain text when ClipboardItem is missing", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    document.title = `(12) ${TITLE}`;
    await copyToClipboard(true, "https://a.com/");
    expect(writeText).toHaveBeenCalledWith(`${TITLE}\nhttps://a.com/`);
    expect(write).not.toHaveBeenCalled();
  });

  it("rejects when the clipboard write fails, so the copy is not reported as done", async () => {
    write.mockRejectedValue(new Error("Document is not focused"));
    await expect(copyToClipboard(false, "https://a.com/")).rejects.toThrow("Document is not focused");
  });
});

describe("copyToClipboard on a link", () => {
  const LINK = "https://b.com/?utm_source=x&id=9";
  const COPIED = "https://b.com/?id=9";
  type Link = { href: string; innerText: string };

  // `focused` is the element that has focus; closest() resolves it to the link around it, if any.
  const page = (links: Link[], focused?: Link) =>
    vi.stubGlobal("document", {
      title: TITLE,
      activeElement: { closest: () => focused ?? null },
      querySelectorAll: () => links,
    });
  const copiedText = async () => {
    await copyToClipboard(false, COPIED, LINK);
    const [text, url] = (await written())["text/plain"]?.split("\n") ?? [];
    expect(url).toBe(COPIED);
    return text;
  };

  const first = { href: LINK, innerText: "First" };
  const second = { href: LINK, innerText: "Second" };
  const other = { href: "https://c.com/", innerText: "Other" };
  const empty = { href: LINK, innerText: " \n " };

  it.each([
    {
      name: "the focused link, though another has the same URL",
      links: [first, second],
      focused: second,
      text: "Second",
    },
    {
      name: "the link with the clicked URL when another is focused",
      links: [other, first],
      focused: other,
      text: "First",
    },
    { name: "the text shared by every match", links: [first, { ...first }], focused: undefined, text: "First" },
    { name: "the URL when the matches have different text", links: [first, second], focused: undefined, text: COPIED },
    { name: "the URL when the focused link has no text", links: [empty, first], focused: empty, text: COPIED },
    { name: "the URL when no link matches", links: [other], focused: undefined, text: COPIED },
  ])("copies $name", async ({ links, focused, text }) => {
    page(links, focused);
    expect(await copiedText()).toBe(text);
  });

  it("finds the focused link inside shadow roots", async () => {
    page([]);
    const inner = { closest: () => second };
    Object.assign(document, { activeElement: { shadowRoot: { activeElement: inner }, closest: () => null } });
    expect(await copiedText()).toBe("Second");
  });

  it("turns line breaks and repeated spaces into single spaces", async () => {
    const link = { href: LINK, innerText: "\n Two\n\nlines  and\u00a0 spaces " };
    page([link], link);
    expect(await copiedText()).toBe("Two lines and spaces");
  });
});
