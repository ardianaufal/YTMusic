import AppKit
import WebKit
import YTMusicCore

final class AuthPopupWindowController: NSWindowController, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    private let webView: WKWebView
    private let onNavigateToYouTubeMusic: (URL) -> Void
    private let onAuthDidClose: () -> Void
    private let onClose: (AuthPopupWindowController) -> Void

    init(
        configuration: WKWebViewConfiguration,
        onNavigateToYouTubeMusic: @escaping (URL) -> Void,
        onAuthDidClose: @escaping () -> Void,
        onClose: @escaping (AuthPopupWindowController) -> Void
    ) {
        self.webView = WKWebView(frame: .zero, configuration: configuration)
        self.onNavigateToYouTubeMusic = onNavigateToYouTubeMusic
        self.onAuthDidClose = onAuthDidClose
        self.onClose = onClose

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 520, height: 680),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Google Account — \(AppConstants.appName)"
        window.minSize = NSSize(width: 420, height: 520)
        window.center()

        super.init(window: window)

        window.delegate = self
        webView.customUserAgent = UserAgentBuilder.safariUserAgent()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        window.contentView = webView
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func getWebView() -> WKWebView {
        webView
    }

    func windowWillClose(_ notification: Notification) {
        webView.navigationDelegate = nil
        webView.uiDelegate = nil
        onClose(self)
    }

    func webViewDidClose(_ webView: WKWebView) {
        onAuthDidClose()
        window?.close()
    }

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

        switch NavigationPolicy.classify(url) {
        case .auth:
            decisionHandler(.allow)
        case .ytmusic:
            decisionHandler(.cancel)
            onNavigateToYouTubeMusic(url)
            window?.close()
        case .external:
            decisionHandler(.cancel)
            NSWorkspace.shared.open(url)
        case .blocked:
            decisionHandler(.cancel)
        }
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard let url = navigationAction.request.url else {
            return nil
        }

        switch NavigationPolicy.classify(url) {
        case .auth:
            webView.load(navigationAction.request)
        case .ytmusic:
            onNavigateToYouTubeMusic(url)
            window?.close()
        case .external:
            NSWorkspace.shared.open(url)
        case .blocked:
            break
        }
        return nil
    }
}
