# Privacy policy

Copy Title and URL does not collect, transmit, sell or share any personal or browsing data.

- **What it reads.** Only when you click one of its context-menu items, click its toolbar button or press its keyboard shortcut, the extension reads the title and URL of the current tab ("Copy Title and URL"), or the text you selected and the URL, or the text and URL of the link you clicked ("Copy Text and URL"). The toolbar button and the shortcut read the selected text if there is any, and the title otherwise.
- **Where it goes.** That text is written to your clipboard with `navigator.clipboard`, and nowhere else.
- **How it runs.** The extension has no content script and no access to websites while you browse. When you click a menu item or the toolbar button, or press the shortcut, the browser grants it access to that one tab (`activeTab`) and it runs a small function there that reads the title, the selection or the clicked link's text and writes the clipboard. Nothing runs before that.
- **Storage and network.** The extension stores nothing, makes no network requests, loads no remote code, and contains no analytics or tracking.

Because nothing is stored, nothing remains after you uninstall the extension.

Questions: open an issue at <https://github.com/casteroid/copy-title-url-ext/issues>.

Last updated: 2027-01-02.
