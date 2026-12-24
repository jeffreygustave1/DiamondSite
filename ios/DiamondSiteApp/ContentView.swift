import SwiftUI

struct ContentView: View {
    @StateObject private var browser = BrowserModel()
    @FocusState private var addressFocused: Bool
    @AppStorage("diamondsite.native.theme") private var theme = "automatic"
    @State private var showHistory = false
    @State private var showDefaultGuide = false
    @Environment(\.colorScheme) private var colorScheme

    private var requestedScheme: ColorScheme? {
        switch theme { case "dark": return .dark; case "light": return .light; default: return nil }
    }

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
        .background(colorScheme == .dark ? Color.black : Color(red: 0.965, green: 0.949, blue: 0.925))
        .preferredColorScheme(requestedScheme)
        .onOpenURL { browser.receiveExternalURL($0) }
        .sheet(isPresented: $showHistory) {
            NavigationStack {
                List(browser.history) { visit in
                    Button(visit.title) {
                        browser.openHistory(visit)
                        showHistory = false
                    }
                }
                .navigationTitle("Browsing history")
                .toolbar {
                    Button("Clear history", role: .destructive) { browser.clearHistory() }
                    Button("Done") { showHistory = false }
                }
            }
        }
        .alert("Default browser", isPresented: $showDefaultGuide) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("This prototype is not an approved default browser. An App Store build with Apple's browser entitlement is required before DiamondSite is selectable in Settings > Apps > Default Apps > Browser App.")
        }
        .onChange(of: browser.activeTabID) { _, _ in browser.refreshActiveAddress() }
    }

    private var header: some View {
        HStack(spacing: 10) {
            Image(systemName: "diamond.fill")
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(Color(red: 0.67, green: 0.49, blue: 0.25))
            Text("DiamondSite")
                .font(.system(size: 18, weight: .semibold, design: .rounded))
                .foregroundStyle(.primary)
            Spacer()
            if active?.isPrivate == true {
                Text("Private").font(.caption.weight(.semibold)).accessibilityLabel("Private browsing; no DiamondSite local history. Websites and network providers may retain records.")
            }
            Menu {
                Button("New tab") { browser.newTab() }
                Button("New private tab") { browser.newTab(isPrivate: true) }
                Button("Browsing history") { showHistory = true }.disabled(active?.isPrivate == true)
                Picker("Appearance", selection: $theme) {
                    Text("Automatic").tag("automatic")
                    Text("Dark").tag("dark")
                    Text("White").tag("light")
                }.disabled(active?.isPrivate == true)
                Button("Set as default browser") { showDefaultGuide = true }
            } label: {
                Image(systemName: "person.crop.circle").font(.title2)
            }
            .accessibilityLabel("Browser settings")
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
                            Text(tab.isPrivate ? "Private tab" : tab.title)
                                .lineLimit(1)
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(browser.activeTabID == tab.id ? Color.primary : Color.secondary)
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
                    .background(browser.activeTabID == tab.id ? Color.gray.opacity(0.25) : Color.gray.opacity(0.12),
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
                Image(systemName: active?.address.hasPrefix("https://") == true ? "lock.fill" : "globe")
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
            .background(Color.gray.opacity(0.12), in: Capsule())
            .overlay(Capsule().stroke(Color(red: 0.78, green: 0.68, blue: 0.53).opacity(0.45), lineWidth: 0.8))
            Button { browser.openDiamondChat() } label: { Image(systemName: "diamond").font(.title3) }
                .disabled(active?.isPrivate == true)
                .accessibilityLabel("Open shared DiamondChat")
        }
        .font(.system(size: 15, weight: .medium))
        .foregroundStyle(.primary)
        .padding(.horizontal, 12)
        .padding(.bottom, 9)
    }
}
