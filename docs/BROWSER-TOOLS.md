# DiamondSite browser management and InPrivate
Regular visitor controls are stored on this device. They are available regardless of DIAMOND account status, without storing browsing records in the member account.

| DIAMOND ID menu item | Behavior |
| --- | --- |
| Go back / Go forward | Active tab navigation history; swipe gestures also remain available |
| New tab | Independent in-app tab |
| New window | Opens another DiamondSite window/tab as decided by the device |
| New InPrivate tab | Same-window navigation to a visually matched, separate memory-only browser shell, without DIAMOND ID, regular browser history, chat, favorites, downloads or account storage |
| Zoom in, out, reset | Actual DiamondSite page zoom; external publisher iframe layout remains browser controlled |
| Manage favorites / Add favorite | Save, reopen, reorder and remove local search/site bookmarks inside the DIAMOND ID menu or manager; no standalone favorites bar. Manage pinned live tabs here as well. |
| History | Reopen, remove and explicitly clear regular browsing records; selectable retention |
| Downloads | Initiate a real URL text file, visible DiamondSite-owned text, bookmark export or consented screenshot; real initiated-file list, preview/save again where supported; remove the record without deleting the underlying device file |
| Extensions | Search the registry; add, enable, disable, and remove supported built-in tools; no fake native extension install/connect |
| Passwords | Secure device/browser password manager instructions; no password collection |
| Delete browsing data | Specific selected categories plus explicit acknowledgment; excludes account, AI conversations, device history, external cookies and files |
| Print | Device print dialog for owned pages, original publisher for embedded pages |
| Split screen | Two navigable site panes; each publisher must permit framing |
| Screenshot | Device capture chooser, one image, then stops stream; unsupported browsers show native instructions |
| Find on page | Find visible DiamondSite-owned text; publisher’s own Find for cross-origin pages |
| Share | Device share sheet where supported; copy address/search or manual copy |
| Safe page | Conservative protocol/origin information, not a malware or legitimacy guarantee |
| Cast media to device | Available active owned player’s remote playback/AirPlay chooser, otherwise honest device instructions |
| Website apps | Actual DIAMOND ecosystem links |
| Perform shopping | Shopping search category for current query |
| Appearance / Customize | Dark, White, automatic OS theme, dim/soft/bright glass text, accent, font size, density, zoom, reduced motion, startup, discovery/news/topics/drama/cinema visibility, history retention, clear-data and built-in tools |

InPrivate is not a substitute for native incognito. It submits public search queries via same-origin POST with request credentials omitted and no application search/index/member history persistence; server calls the public providers using an empty environment and returns no-store responses. The separate page has no storage/account dependencies. Only browsers implementing a credentialless iframe can attempt an isolated website frame; HTTPS only, sandboxed and no referrer. Other browsers offer the copy address / device-private-browser route instead of opening a regular authenticated embedded frame. Publisher, operating-system, network and platform logging remain independently controlled. No user identity or private search query is included in the top-level private URL. Ending or reloading discards the in-memory tabs and history. Exit InPrivate returns to the regular DiamondSite window without carrying private state.

Native OS password vault, actual native extension installation, browser/device download history, browser default-app setting, authenticated website data and unrestricted cross-origin Find/Print/Cast cannot honestly be provided by a PWA. All currently displayed actions use an app-supported equivalent or explain the specific native capability and where to access it, rather than claiming unsupported actions are complete.

## Tab actions and spoken search
The existing animated upper-left DiamondSite icon opens a searchable list of open tabs, pin/unpin, named groups, close and reopen actions, and new/split/private navigation. The pin/group/order and recently closed list are restored only in the regular browser session on reload, not synced to a native browser or account. Bookmarks remain local to the regular device and appear only through DIAMOND ID. InPrivate keeps separate memory-only tabs.

Microphone search requires an explicit click and the device browser's available speech-recognition service and permission. The resulting transcript is a query preview, not an automatic search; stop, cancel and denial are handled, and no audio or query preview is stored by DiamondSite. Some browsers process speech via their own service. Voice search is not loaded in the isolated InPrivate document.
