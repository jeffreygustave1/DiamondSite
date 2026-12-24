# Native DiamondSite readiness (prototype branch only)

The web/PWA product remains the existing deployment. An installed PWA is not a system browser. The native app may directly load an external page with a platform renderer instead of framing it; it must never strip publisher framing protections, intercept credentials, turn off TLS verification, or inject privileged bridges into arbitrary sites.

## Current implementation and evidence

- iOS native SwiftUI/WKWebView skeleton is extended for iPhone and iPad. External HTTP(S) links can be delivered to SwiftUI and load directly. Userinfo URLs and unknown schemes are rejected, and contact schemes require a clicked link. The actual default-app entitlement is not present; no default OS association has been changed.
- Each native private tab has its own `WKWebsiteDataStore.nonPersistent()`. Its app history is never written, settings changes are disabled in private tabs, and close removes the webview and model state. An external search provider still sees private search traffic. A visited external website, explicit download, OS, or network provider may independently retain records. This is not anonymity; device testing must verify cookies/storage isolation.
- Regular history is bounded to 200 entries and can be cleared; appearance uses Dark, White, or Automatic; native assistant launcher opens the original DiamondChat product in a normal tab, never a local clone or private-to-regular hidden handoff.
- Android role adapter and intent filter and Linux desktop entry remain source templates. A separate [desktop Chromium pilot](desktop/README.md) now has actual top-level navigation, trusted browser chrome, regular/ephemeral profiles, and native central-search handoff. Its Windows fixture smoke passed; signed/default-ready distribution and physical-device compatibility are still unverified. The portable unsigned pilot bundle has a gated CI packaging workflow.
- `node native/browser-contract.test.mjs` exercises cross-platform state rules, safe HTTP(S) parsing, private-state writes, and capability decision paths. This is a model contract, not proof that native browsers have shipped.
- iOS simulator workflow is configured for this branch; actual builds, device compatibility, store approval and signing remain separate gates.

## Platform implementation gates

| Platform | Renderer candidate | System-default path | Before launch |
|---|---|---|---|
| iPhone/iPad | OS WebKit via WKWebView | Apple managed `com.apple.developer.web-browser`, App Store review and the user selecting DiamondSite in Settings; newer iOS/iPadOS exposes a restricted default-status query | Xcode compile, test devices, accurate privacy disclosures, entitlement request, build signature; implement OS APIs only on supported versions and do not repeatedly nag |
| Android phones/tablets | Maintained Android browser-capable engine; evaluate AndroidX WebView multi-profile support or GeckoView before choosing | Declare HTTP(S) VIEW/DEFAULT/BROWSABLE intent filter, check ROLE_BROWSER availability and held status, request via RoleManager only on user action | Build genuine BrowserActivity, check current target SDK, add isolated private profile and profile deletion tests, verify links, default-app prompt, and app-store policy |
| Windows | Electron/Chromium native WebContentsView pilot, profile isolation; future production renderer/security review | Register app capabilities and URL associations in installer, open Windows Default Apps for explicit selection | Signed Windows package, full navigation and download lifecycle, profile/cookie isolation, verify OS-selected associations; never edit UserChoice hash or silently claim default |
| macOS | WKWebView with separate nonpersistent private stores | Register bundle HTTP/HTTPS handlers; NSWorkspace can query current app and request approved associations with system consent | App bundle, signing/notarization, macOS native lifecycle and privacy tests |
| Linux | Maintained WebKitGTK or fuller browser engine | Desktop Entry advertises HTTP/HTTPS MIME handlers, OS desktop's Default Applications handles explicit selection | Install real binary/desktop entry, user association selection, private profile and permissions tests in GNOME/KDE |

## Edge-like customization acceptance

Real user-facing controls require backed functions before they appear: appearance, startup/home, new tabs, pinned/favorite pages, history, downloads, accessibility, search preferences, privacy and explicit clear-data actions. Web product settings remain web-specific. Native adapters additionally require real site permission controls, download selection/storage and completed download tracking, password-manager OS integration, supported extension API and curated user consent, update and safe-browsing plan, signed distribution, and cross-profile isolation. No arbitrary extension packages or secrets should be accepted in a prototype.

For default-browser acceptance: a consenting test user can install the native package, select it from their OS settings, tap a normal HTTPS link in another app, open it directly in DiamondSite with truthful address and security state, and switch back to another default browser without interference. Prove private browsing by visiting a controlled site in private, closing the tab, relaunching the app and checking local persisted history, cookies, cache and regular/profile data for traces. Do not transmit private URLs to analytics, DiamondChat memory, crash metadata, or sync. No launch claim without end-to-end tests and a truthful user-facing privacy explanation.

## Official platform documentation reviewed

- [Apple: Preparing your app to be the default web browser](https://developer.apple.com/documentation/Xcode/preparing-your-app-to-be-the-default-browser)
- [Apple: Default-browser managed entitlement](https://developer.apple.com/documentation/BundleResources/Entitlements/com.apple.developer.web-browser)
- [Apple: Default apps updates](https://developer.apple.com/documentation/updates/defaultapps)
- [Android: RoleManager](https://developer.android.com/reference/android/app/role/RoleManager)
- [AndroidX: browser role requirements](https://developer.android.com/reference/androidx/core/role/RoleManagerCompat)
- [AndroidX WebKit: Profile](https://developer.android.com/reference/androidx/webkit/Profile)
- [Microsoft: Default Programs registration](https://learn.microsoft.com/en-us/windows/win32/shell/default-programs)
- [Microsoft: User-managed default applications](https://learn.microsoft.com/en-us/windows/win32/shell/vista-managing-defaults)
- [Apple: NSWorkspace default URL handler](https://developer.apple.com/documentation/appkit/nsworkspace/urlforapplication%28toopen%3A%29-7qkzf)
- [Apple: NSWorkspace association consent](https://developer.apple.com/documentation/appkit/nsworkspace/setdefaultapplication%28at%3Atoopenurlswithscheme%3Acompletion%3A%29)
- [freedesktop: MIME application association defaults](https://specifications.freedesktop.org/mime-apps/latest/default)
