import Foundation
import WebKit
import SwiftUI
import Combine
import UIKit

@MainActor
final class BrowserTab: NSObject, ObservableObject, Identifiable, WKNavigationDelegate, WKUIDelegate {
    let id = UUID()
    let webView: WKWebView
    @Published var title = "New tab"
    @Published var address = ""
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var isLoading = false
    private var pendingSearchQuery: String?

    init(startURL: URL? = URL(string: "https://diamondsite.pages.dev")) {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        if let startURL { load(startURL) }
    }

    func load(_ url: URL) {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return }
        webView.load(URLRequest(url: url))
    }

    func syncState() {
        title = webView.title?.isEmpty == false ? webView.title! : (webView.url?.host ?? "New tab")
        address = webView.url?.absoluteString ?? ""
        canGoBack = webView.canGoBack
        canGoForward = webView.canGoForward
        isLoading = webView.isLoading
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        syncState()
        guard let query = pendingSearchQuery else { return }
        // A redirect away from DiamondSite must not leave a stale search queued
        // to run unexpectedly if the user later returns to the homepage.
        pendingSearchQuery = nil
        guard webView.url?.host?.lowercased() == "diamondsite.pages.dev" else { return }
        guard let data = try? JSONSerialization.data(withJSONObject: query, options: [.fragmentsAllowed]),
              let safeQuery = String(data: data, encoding: .utf8) else { return }
        let script = "document.querySelector('#query').value = " + safeQuery + "; document.querySelector('#searchForm').requestSubmit();"
        webView.evaluateJavaScript(script)
    }

    func searchDiamondSite(_ query: String) {
        pendingSearchQuery = query
        load(URL(string: "https://diamondsite.pages.dev")!)
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { syncState() }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        pendingSearchQuery = nil
        syncState()
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        pendingSearchQuery = nil
        syncState()
    }

    // Promote links opened inside DiamondSite's embedded page viewer into this
    // tab's top-level WKWebView. This avoids relying on third-party iframe permission.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url,
              let scheme = url.scheme?.lowercased() else {
            decisionHandler(.cancel)
            return
        }
        guard scheme == "http" || scheme == "https" else {
            // Hand off common contact links to their matching iOS app.
            // Unknown and potentially unsafe schemes remain blocked.
            if ["mailto", "tel", "sms", "facetime", "facetime-audio"].contains(scheme) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            decisionHandler(.cancel)
            return
        }
        let sourceHost = navigationAction.sourceFrame.securityOrigin.host.lowercased()
        let originatedInDiamondSite = sourceHost == "diamondsite.pages.dev"

        if let target = navigationAction.targetFrame, !target.isMainFrame {
            // Only promote navigations from DiamondSite's own embedded browser.
            // Do not hijack unrelated frames belonging to third-party websites.
            guard originatedInDiamondSite else {
                decisionHandler(.allow)
                return
            }
            decisionHandler(.cancel)
            load(url)
            return
        }
        if navigationAction.targetFrame == nil {
            decisionHandler(.cancel)
            load(url)
            return
        }
        decisionHandler(.allow)
    }

    // Let WebKit present its native, per-site permission prompt for camera and microphone.
    // The app's Info.plist usage descriptions explain why each permission is requested.
    func webView(_ webView: WKWebView,
                 requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.prompt)
    }

    // window.open and target=_blank stay inside the current browser tab for now.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { load(url) }
        return nil
    }
}

@MainActor
final class BrowserModel: ObservableObject {
    @Published var tabs: [BrowserTab] = [BrowserTab()]
    @Published var activeTabID: UUID?
    @Published var addressDraft = ""
    private var tabSubscriptions: [UUID: AnyCancellable] = [:]

    init() {
        activeTabID = tabs.first?.id
        tabs.forEach(observe)
    }

    private func observe(_ tab: BrowserTab) {
        tabSubscriptions[tab.id] = tab.objectWillChange
            .receive(on: RunLoop.main)
            .sink { [weak self, weak tab] _ in
                guard let self else { return }
                self.objectWillChange.send()
                if let tab, self.activeTabID == tab.id {
                    self.addressDraft = tab.address
                }
            }
    }

    var activeTab: BrowserTab? { tabs.first(where: { $0.id == activeTabID }) }

    func select(_ tab: BrowserTab) {
        activeTabID = tab.id
        addressDraft = tab.address
    }

    func newTab() {
        let tab = BrowserTab(startURL: URL(string: "https://diamondsite.pages.dev"))
        tabs.append(tab)
        observe(tab)
        select(tab)
    }

    func close(_ tab: BrowserTab) {
        if tabs.count == 1 {
            tab.webView.loadHTMLString("<html><body style='font: -apple-system-body;padding:32px'>New tab</body></html>", baseURL: nil)
            tab.title = "New tab"
            tab.address = ""
            addressDraft = ""
            return
        }
        let wasActive = activeTabID == tab.id
        tabSubscriptions[tab.id] = nil
        tab.webView.stopLoading()
        tab.webView.navigationDelegate = nil
        tab.webView.uiDelegate = nil
        tabs.removeAll { $0.id == tab.id }
        if wasActive, let next = tabs.last { select(next) }
    }

    func navigateDraft() {
        let raw = addressDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return }
        if raw.contains(" ") || !raw.contains(".") {
            activeTab?.searchDiamondSite(raw)
            return
        }
        let candidate = raw.contains("://") ? raw : "https://" + raw
        guard let url = URL(string: candidate), let host = url.host, host.contains(".") else { return }
        activeTab?.load(url)
    }

    func refreshActiveAddress() {
        addressDraft = activeTab?.address ?? ""
    }
}
