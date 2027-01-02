import { copyToClipboard } from "./copy";
import { removeTrackingParams } from "./url";

// Firefox exposes the promise-based `browser`; Chrome exposes `chrome` (and `browser` from 137).
declare var browser: typeof chrome | undefined;
const api = globalThis.browser ?? chrome;

type ContextType = `${chrome.contextMenus.ContextType}`;
type Menu = { id: string; i18nKey: string; contexts: [ContextType, ...ContextType[]] };

// "page" applies only when no other context does, so only one item shows at a time and
// Chrome does not group them into a submenu.
const Menus = {
  copyTitle: { id: "copy_title_url_menu", i18nKey: "copyTitleUrlMenu", contexts: ["page"] },
  copyText: { id: "copy_text_url_menu", i18nKey: "copyTextUrlMenu", contexts: ["link", "selection"] },
} satisfies Record<string, Menu>;

const BADGE_MS = 1000;
const badgeTimers = new Map<number, number>();

const flashBadge = (tabId: number, copied: boolean) => {
  clearTimeout(badgeTimers.get(tabId));
  // The tab may close before the badge is set or cleared.
  const ignore = () => {};
  api.action.setBadgeBackgroundColor({ tabId, color: copied ? "#1a7f37" : "#d1242f" }).catch(ignore);
  api.action.setBadgeText({ tabId, text: copied ? "✓" : "!" }).catch(ignore);
  badgeTimers.set(
    tabId,
    setTimeout(() => {
      badgeTimers.delete(tabId);
      api.action.setBadgeText({ tabId, text: "" }).catch(ignore);
    }, BADGE_MS),
  );
};

const copy = (
  target: chrome.scripting.InjectionTarget,
  useSelection: boolean,
  url: string,
  linkUrl: string | null = null,
) => {
  api.scripting
    .executeScript({ target, func: copyToClipboard, args: [useSelection, removeTrackingParams(url), linkUrl] })
    .then((results) => {
      if (!results.every(({ result }) => result === true)) throw new Error("the page did not write the clipboard");
    })
    .then(
      () => flashBadge(target.tabId, true),
      (error: unknown) => {
        console.error("Copy Title and URL: copy failed", error);
        flashBadge(target.tabId, false);
      },
    );
};

const handleMenuClick = (info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab) => {
  if (tab?.id === undefined || info.pageUrl === undefined) return;
  switch (info.menuItemId) {
    case Menus.copyTitle.id:
      copy({ tabId: tab.id }, false, info.pageUrl);
      break;
    case Menus.copyText.id: {
      // The link and the selection live in the frame that was clicked; the title is the tab's.
      const target = { tabId: tab.id, frameIds: [info.frameId ?? 0] };
      if (info.linkUrl === undefined) copy(target, true, info.pageUrl);
      else copy(target, false, info.linkUrl, info.linkUrl);
      break;
    }
  }
};

api.contextMenus.onClicked.addListener(handleMenuClick);

// The toolbar button and its shortcut (_execute_action) do not say which frame holds the
// selection, so only the top frame's selection is used, falling back to the title.
api.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  // No URL means the browser withheld activeTab, as on chrome:// and about: pages.
  if (tab.url === undefined) return flashBadge(tab.id, false);
  copy({ tabId: tab.id }, true, tab.url);
});

api.runtime.onInstalled.addListener(() => {
  api.contextMenus.removeAll().then(() => {
    for (const { id, i18nKey, contexts } of Object.values(Menus)) {
      api.contextMenus.create({ id, title: api.i18n.getMessage(i18nKey), contexts });
    }
  });
});
