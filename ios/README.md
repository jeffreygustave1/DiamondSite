# DiamondSite iOS browser foundation

This is a separate native iOS app foundation. It does not change the existing Cloudflare Pages website or its production deployment.

## What is included

- SwiftUI browser shell with a DiamondSite cocoa-and-champagne visual direction.
- Native `WKWebView` page rendering.
- Multiple in-app tabs, address entry, back, forward, and reload.
- Navigation delegate that promotes links navigated inside embedded frames to the top-level native web view. This is intended to handle sites that refuse iframe embedding.
- New-window links are kept in the current tab in this first foundation.

## Requirements

- macOS with Xcode 16 or later.
- iOS 17 deployment target.
- No paid API, account, or subscription is required to build the app itself. Apple Developer Program membership may be required for certain distribution and device-installation workflows.

## Open and run

The Xcode project is generated from `project.yml` using XcodeGen:

```sh
brew install xcodegen
cd ios
xcodegen generate
open DiamondSite.xcodeproj
```

Choose an iPhone simulator and press Run. To install on a physical iPhone, select your Apple development team in Signing & Capabilities. A free Personal Team can be used for limited local testing where supported by Apple.

## Important limitations

This is an initial browser foundation, not a complete Safari replacement. Some services intentionally restrict embedded browsers, require supported authentication flows, or refuse WebKit-based clients. Download handling, private browsing, content blockers, bookmarks, history UI, and advanced permission prompts are not included yet.

The app currently opens the live DiamondSite homepage at `https://diamondsite.pages.dev`. Native navigation is separate from the website's current iframe implementation.
