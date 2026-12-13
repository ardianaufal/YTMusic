import AppKit
import WebKit
import YTMusicCore

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

final class WebViewController: NSViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private static let messageHandlerName = "ytmusic"

    let webView: WKWebView
    private let userContentController = WKUserContentController()
    private var authPopups: [AuthPopupWindowController] = []
    private var urlObservation: NSKeyValueObservation?
    private var backObservation: NSKeyValueObservation?
    private var forwardObservation: NSKeyValueObservation?

    var onTrackStateUpdate: ((TrackInfo) -> Void)?
    var onNavigationStateChanged: ((_ canGoBack: Bool, _ canGoForward: Bool, _ currentURL: URL?) -> Void)?

    init(bundle: CompatibilityBundle) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.applicationNameForUserAgent = UserAgentBuilder.safariApplicationName()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.preferences.isElementFullscreenEnabled = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController = userContentController

        self.webView = WKWebView(frame: .zero, configuration: config)
        super.init(nibName: nil, bundle: nil)

        webView.customUserAgent = UserAgentBuilder.safariUserAgent()
        userContentController.add(WeakScriptMessageHandler(self), name: Self.messageHandlerName)
        installUserScripts(for: bundle)

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.setValue(false, forKey: "drawsBackground")

        setupKVO()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        userContentController.removeScriptMessageHandler(forName: Self.messageHandlerName)
        urlObservation?.invalidate()
        backObservation?.invalidate()
        forwardObservation?.invalidate()
    }

    override func loadView() {
        view = webView
    }

    func loadYouTubeMusic() {
        webView.load(URLRequest(url: AppConstants.ytMusicURL))
    }

    func loadURL(_ url: URL) {
        webView.load(URLRequest(url: url))
    }

    func reloadPage() {
        if let url = webView.url, url.isFileURL {
            loadYouTubeMusic()
        } else {
            webView.reload()
        }
    }

    func goBack() {
        if webView.canGoBack {
            webView.goBack()
        }
    }

    func goForward() {
        if webView.canGoForward {
            webView.goForward()
        }
    }

    func openAccountChooser() {
        webView.load(URLRequest(url: AppConstants.googleAccountChooserURL))
    }

    func clearWebCachePreservingSession() {
        let cacheTypes: Set<String> = [
            WKWebsiteDataTypeDiskCache,
            WKWebsiteDataTypeMemoryCache,
            WKWebsiteDataTypeFetchCache,
        ]
        let store = webView.configuration.websiteDataStore
        store.removeData(ofTypes: cacheTypes, modifiedSince: .distantPast) { [weak self] in
            DispatchQueue.main.async {
                self?.loadYouTubeMusic()
            }
        }
    }

    func signOutAndResetAccountData() {
        let allTypes = WKWebsiteDataStore.allWebsiteDataTypes()
        let store = webView.configuration.websiteDataStore
        store.removeData(ofTypes: allTypes, modifiedSince: .distantPast) { [weak self] in
            DispatchQueue.main.async {
                self?.loadYouTubeMusic()
            }
        }
    }

    func applyCompatibilityBundle(_ bundle: CompatibilityBundle, reloadPage shouldReload: Bool) {
        installUserScripts(for: bundle)
        if shouldReload {
            reloadPage()
        }
    }

    func sendPlaybackCommand(_ command: PlaybackCommand) {
        let escaped = command.rawValue
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "'", with: "\\'")
        let script = "window.__ytMusicCommand && window.__ytMusicCommand('\(escaped)');"
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    private func setupKVO() {
        urlObservation = webView.observe(\.url, options: [.new]) { [weak self] _, _ in
            self?.emitNavigationChange()
        }
        backObservation = webView.observe(\.canGoBack, options: [.new]) { [weak self] _, _ in
            self?.emitNavigationChange()
        }
        forwardObservation = webView.observe(\.canGoForward, options: [.new]) { [weak self] _, _ in
            self?.emitNavigationChange()
        }
    }

    private func emitNavigationChange() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.onNavigationStateChanged?(
                self.webView.canGoBack,
                self.webView.canGoForward,
                self.webView.url
            )
        }
    }

    private func installUserScripts(for bundle: CompatibilityBundle) {
        userContentController.removeAllUserScripts()

        let passkeyScript = WKUserScript(
            source: AuthScripts.passkeyFallbackScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: false
        )
        userContentController.addUserScript(passkeyScript)

        if !bundle.bridgeJS.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
           let selectorData = try? JSONEncoder().encode(bundle.selectors),
           let selectorJSON = String(data: selectorData, encoding: .utf8) {
            let bridgeSource = """
            (function() {
              if (!window.location || window.location.hostname !== 'music.youtube.com') {
                return;
              }
              \(bundle.bridgeJS)
              if (typeof window.__ytMusicInitBridge === 'function') {
                window.__ytMusicInitBridge(\(selectorJSON));
              }
            })();
            """
            let bridgeScript = WKUserScript(
                source: bridgeSource,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            userContentController.addUserScript(bridgeScript)
        }

        let cssBase64 = Data(bundle.css.utf8).base64EncodedString()
        let cssSource = """
        (function() {
          if (!window.location || window.location.hostname !== 'music.youtube.com') {
            return;
          }
          var css = atob('\(cssBase64)');
          var styleId = 'ytmusic-macos-style';
          var existing = document.getElementById(styleId);
          if (existing) {
            existing.textContent = css;
            return;
          }
          var style = document.createElement('style');
          style.id = styleId;
          style.textContent = css;
          (document.head || document.documentElement).appendChild(style);
        })();
        """
        let cssScript = WKUserScript(
            source: cssSource,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
        userContentController.addUserScript(cssScript)
    }

    private func loadOfflineFallback(reason: String) {
        if let offlineURL = AppResources.resourceURL(named: "offline.html") {
            var components = URLComponents(url: offlineURL, resolvingAgainstBaseURL: false)
            if !reason.isEmpty {
                components?.queryItems = [URLQueryItem(name: "reason", value: reason)]
            }
            if let finalURL = components?.url {
                webView.loadFileURL(finalURL, allowingReadAccessTo: offlineURL.deletingLastPathComponent())
                return
            }
        }

        let safeReason = reason
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
        let html = """
        <!DOCTYPE html>
        <html><body style="background:#030303;color:#f1f1f1;font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
        <div style="text-align:center;">
          <h2>Unable to reach YouTube Music</h2>
          <p style="color:#aaa;">\(safeReason)</p>
          <button onclick="location.href='https://music.youtube.com'" style="padding:10px 20px;border-radius:999px;border:none;font-weight:600;cursor:pointer;">Try Again</button>
        </div>
        </body></html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard message.name == Self.messageHandlerName else {
            return
        }
        if let senderURL = message.frameInfo.request.url,
           NavigationPolicy.classify(senderURL) != .ytmusic {
            return
        }

        if let jsonString = message.body as? String,
           let data = jsonString.data(using: .utf8),
           let track = try? JSONDecoder().decode(TrackInfo.self, from: data) {
            onTrackStateUpdate?(track)
            return
        }

        if let dict = message.body as? [String: Any],
           let data = try? JSONSerialization.data(withJSONObject: dict),
           let track = try? JSONDecoder().decode(TrackInfo.self, from: data) {
            onTrackStateUpdate?(track)
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let targetFrame = navigationAction.targetFrame, !targetFrame.isMainFrame {
            decisionHandler(.allow)
            return
        }

        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }

        if url.absoluteString == "about:blank" {
            decisionHandler(.allow)
            return
        }

        if url.isFileURL, url.lastPathComponent == "offline.html" {
            decisionHandler(.allow)
            return
        }

        switch NavigationPolicy.classify(url) {
        case .ytmusic, .auth:
            decisionHandler(.allow)
        case .external:
            decisionHandler(.cancel)
            NSWorkspace.shared.open(url)
        case .blocked:
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        emitNavigationChange()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        emitNavigationChange()
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        handleLoadFailure(error)
    }

    func webView(
        _ webView: WKWebView,
        didFail navigation: WKNavigation!,
        withError error: Error
    ) {
        handleLoadFailure(error)
    }

    private func handleLoadFailure(_ error: Error) {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled {
            return
        }
        if nsError.domain == "WebKitErrorDomain" && (nsError.code == 102 || nsError.code == 204) {
            return
        }
        loadOfflineFallback(reason: nsError.localizedDescription)
    }

    // MARK: - WKUIDelegate

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        let url = navigationAction.request.url

        let shouldOpenAuthPopup: Bool
        if let url {
            if url.absoluteString == "about:blank" {
                shouldOpenAuthPopup = true
            } else {
                switch NavigationPolicy.classify(url) {
                case .auth:
                    shouldOpenAuthPopup = true
                case .ytmusic:
                    webView.load(navigationAction.request)
                    return nil
                case .external:
                    NSWorkspace.shared.open(url)
                    return nil
                case .blocked:
                    return nil
                }
            }
        } else {
            shouldOpenAuthPopup = true
        }

        guard shouldOpenAuthPopup else {
            return nil
        }

        let popup = AuthPopupWindowController(
            configuration: configuration,
            onNavigateToYouTubeMusic: { [weak self] targetURL in
                self?.loadURL(targetURL)
            },
            onAuthDidClose: { [weak self] in
                self?.reloadPage()
            },
            onClose: { [weak self] closed in
                self?.authPopups.removeAll { $0 === closed }
            }
        )
        authPopups.append(popup)
        popup.showWindow(nil)
        return popup.getWebView()
    }
}
