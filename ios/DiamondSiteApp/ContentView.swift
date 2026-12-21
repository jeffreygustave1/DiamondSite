import SwiftUI

struct ContentView: View {
    @StateObject private var browser = BrowserModel()
    @FocusState private var addressFocused: Bool

    private var active: BrowserTab? { browser.activeTab }

    var body: some View {
        VStack(spacing: 0) {
            header
            tabStrip
            navigationBar
            if let active {
                BrowserWebView(webView: active.webView)
                    .id(active.id)
                    .ignoresSafeArea(edges: .bottom)
            } else {
                ContentUnavailableView("No open tabs", systemImage: "safari", description: Text("Open a new tab to continue browsing."))
            }
        }
        .background(Color(red: 0.965, green: 0.949, blue: 0.925))
        .onChange(of: browser.activeTabID) { _, _ in browser.refreshActiveAddress() }
    }

    private var header: some View {
        HStack(spacing: 10) {
            Image(systemName: "diamond.fill")
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(Color(red: 0.67, green: 0.49, blue: 0.25))
            Text("DiamondSite")
                .font(.system(size: 18, weight: .semibold, design: .rounded))
                .foregroundStyle(Color(red: 0.25, green: 0.19, blue: 0.14))
            Spacer()
            Button { browser.newTab() } label: {
                Image(systemName: "plus")
                    .font(.system(size: 17, weight: .semibold))
                    .frame(width: 36, height: 36)
                    .background(.white.opacity(0.75), in: Circle())
            }
            .accessibilityLabel("New tab")
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 10)
    }

    private var tabStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 7) {
                ForEach(browser.tabs) { tab in
                    HStack(spacing: 7) {
                        Button { browser.select(tab) } label: {
                            Text(tab.title)
                                .lineLimit(1)
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(browser.activeTabID == tab.id ? Color.black : Color.secondary)
                                .frame(maxWidth: 125)
                        }
                        Button { browser.close(tab) } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundStyle(.secondary)
                        }
                        .accessibilityLabel("Close tab")
                    }
                    .padding(.horizontal, 11)
                    .padding(.vertical, 9)
                    .background(browser.activeTabID == tab.id ? Color.white : Color.white.opacity(0.42),
                                in: Capsule())
                    .overlay(Capsule().stroke(Color(red: 0.78, green: 0.68, blue: 0.53).opacity(0.35), lineWidth: 0.7))
                }
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 9)
        }
    }

    private var navigationBar: some View {
        HStack(spacing: 10) {
            Button { active?.webView.goBack(); active?.syncState() } label: {
                Image(systemName: "chevron.left")
            }
            .disabled(!(active?.canGoBack ?? false))
            Button { active?.webView.goForward(); active?.syncState() } label: {
                Image(systemName: "chevron.right")
            }
            .disabled(!(active?.canGoForward ?? false))
            HStack(spacing: 8) {
                Image(systemName: "lock.fill")
                    .font(.system(size: 10))
                    .foregroundStyle(.secondary)
                TextField("Search or enter website", text: $browser.addressDraft)
                    .font(.system(size: 13))
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .submitLabel(.go)
                    .focused($addressFocused)
                    .onSubmit {
                        browser.navigateDraft()
                        addressFocused = false
                    }
                if active?.isLoading == true {
                    ProgressView().scaleEffect(0.75)
                } else {
                    Button { active?.webView.reload() } label: {
                        Image(systemName: "arrow.clockwise")
                            .font(.system(size: 13))
                    }
                }
            }
            .padding(.horizontal, 11)
            .frame(height: 38)
            .background(.white.opacity(0.9), in: Capsule())
            .overlay(Capsule().stroke(Color(red: 0.78, green: 0.68, blue: 0.53).opacity(0.45), lineWidth: 0.8))
        }
        .font(.system(size: 15, weight: .medium))
        .foregroundStyle(Color(red: 0.35, green: 0.27, blue: 0.20))
        .padding(.horizontal, 12)
        .padding(.bottom, 9)
    }
}
