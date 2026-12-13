import AppKit
import YTMusicCore

private final class TitlebarView: NSView {
    private let backButton: NSButton
    private let forwardButton: NSButton
    private let homeButton: NSButton
    private let titleLabel: NSTextField
    private let reloadButton: NSButton
    private let accountButton: NSButton
    private let bottomHairline: NSView
    private var leftLeadingConstraint: NSLayoutConstraint!

    var onBack: (() -> Void)?
    var onForward: (() -> Void)?
    var onHome: (() -> Void)?
    var onReload: (() -> Void)?
    var onAccount: (() -> Void)?

    override init(frame frameRect: NSRect) {
        self.backButton = Self.makeSymbolButton(
            symbol: "chevron.left",
            tooltip: "Back (Cmd+[)"
        )
        self.forwardButton = Self.makeSymbolButton(
            symbol: "chevron.right",
            tooltip: "Forward (Cmd+])"
        )
        self.homeButton = Self.makeSymbolButton(
            symbol: "house",
            tooltip: "Home (Cmd+Shift+H)"
        )
        self.titleLabel = NSTextField(labelWithString: AppConstants.appName)
        self.reloadButton = Self.makeSymbolButton(
            symbol: "arrow.clockwise",
            tooltip: "Reload (Cmd+R)"
        )
        self.accountButton = Self.makeSymbolButton(
            symbol: "person.crop.circle",
            tooltip: "Google Account"
        )
        self.bottomHairline = NSView()

        super.init(frame: frameRect)
        setupUI()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    private static func makeSymbolButton(symbol: String, tooltip: String) -> NSButton {
        let image = NSImage(systemSymbolName: symbol, accessibilityDescription: tooltip)
        let button = NSButton(image: image ?? NSImage(), target: nil, action: nil)
        button.isBordered = false
        button.bezelStyle = .regularSquare
        button.imageScaling = .scaleProportionallyDown
        button.contentTintColor = NSColor.white.withAlphaComponent(0.78)
        button.toolTip = tooltip
        button.translatesAutoresizingMaskIntoConstraints = false
        button.widthAnchor.constraint(equalToConstant: 26).isActive = true
        button.heightAnchor.constraint(equalToConstant: 24).isActive = true
        return button
    }

    private func setupUI() {
        wantsLayer = true
        layer?.backgroundColor = NSColor(srgbRed: 0.045, green: 0.045, blue: 0.045, alpha: 1.0).cgColor

        backButton.target = self
        backButton.action = #selector(didTapBack)
        forwardButton.target = self
        forwardButton.action = #selector(didTapForward)
        homeButton.target = self
        homeButton.action = #selector(didTapHome)
        reloadButton.target = self
        reloadButton.action = #selector(didTapReload)
        accountButton.target = self
        accountButton.action = #selector(didTapAccount)

        titleLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        titleLabel.textColor = NSColor.white.withAlphaComponent(0.68)
        titleLabel.alignment = .center
        titleLabel.lineBreakMode = .byTruncatingTail
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        bottomHairline.wantsLayer = true
        bottomHairline.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.08).cgColor
        bottomHairline.translatesAutoresizingMaskIntoConstraints = false

        let leftStack = NSStackView(views: [backButton, forwardButton, homeButton])
        leftStack.orientation = .horizontal
        leftStack.spacing = 4
        leftStack.translatesAutoresizingMaskIntoConstraints = false

        let rightStack = NSStackView(views: [reloadButton, accountButton])
        rightStack.orientation = .horizontal
        rightStack.spacing = 6
        rightStack.translatesAutoresizingMaskIntoConstraints = false

        addSubview(leftStack)
        addSubview(titleLabel)
        addSubview(rightStack)
        addSubview(bottomHairline)

        leftLeadingConstraint = leftStack.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 76)

        NSLayoutConstraint.activate([
            leftLeadingConstraint,
            leftStack.centerYAnchor.constraint(equalTo: centerYAnchor),

            rightStack.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -12),
            rightStack.centerYAnchor.constraint(equalTo: centerYAnchor),

            titleLabel.centerYAnchor.constraint(equalTo: centerYAnchor),
            titleLabel.centerXAnchor.constraint(equalTo: centerXAnchor),
            titleLabel.leadingAnchor.constraint(greaterThanOrEqualTo: leftStack.trailingAnchor, constant: 12),
            titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: rightStack.leadingAnchor, constant: -12),

            bottomHairline.leadingAnchor.constraint(equalTo: leadingAnchor),
            bottomHairline.trailingAnchor.constraint(equalTo: trailingAnchor),
            bottomHairline.bottomAnchor.constraint(equalTo: bottomAnchor),
            bottomHairline.heightAnchor.constraint(equalToConstant: 1),
        ])

        updateNavigation(canGoBack: false, canGoForward: false)
    }

    func updateTitle(_ title: String) {
        titleLabel.stringValue = title
    }

    func updateNavigation(canGoBack: Bool, canGoForward: Bool) {
        backButton.isEnabled = canGoBack
        forwardButton.isEnabled = canGoForward
        backButton.alphaValue = canGoBack ? 1.0 : 0.35
        forwardButton.alphaValue = canGoForward ? 1.0 : 0.35
    }

    func setFullscreen(_ isFullscreen: Bool) {
        leftLeadingConstraint.constant = isFullscreen ? 14 : 76
    }

    override func mouseDown(with event: NSEvent) {
        let localPoint = convert(event.locationInWindow, from: nil)
        let interactiveViews: [NSView] = [
            backButton, forwardButton, homeButton, reloadButton, accountButton,
        ]
        if interactiveViews.contains(where: { $0.frame.contains(convert(localPoint, to: $0.superview)) }) {
            super.mouseDown(with: event)
            return
        }

        if event.clickCount == 2 {
            window?.performZoom(nil)
        } else {
            window?.performDrag(with: event)
        }
    }

    @objc private func didTapBack() { onBack?() }
    @objc private func didTapForward() { onForward?() }
    @objc private func didTapHome() { onHome?() }
    @objc private func didTapReload() { onReload?() }
    @objc private func didTapAccount() { onAccount?() }
}

final class MainWindowController: NSWindowController, NSWindowDelegate {
    private let webViewController: WebViewController
    private let titlebarView = TitlebarView()
    private let shouldHideOnClose: () -> Bool
    private let isQuitting: () -> Bool
    private let onSaveFrame: (WindowFrame) -> Void
    private let onVisibilityChanged: () -> Void
    private var frameSaveTimer: Timer?

    init(
        webViewController: WebViewController,
        savedFrame: WindowFrame?,
        shouldHideOnClose: @escaping () -> Bool,
        isQuitting: @escaping () -> Bool,
        onSaveFrame: @escaping (WindowFrame) -> Void,
        onVisibilityChanged: @escaping () -> Void,
        onOpenAccountChooser: @escaping () -> Void
    ) {
        self.webViewController = webViewController
        self.shouldHideOnClose = shouldHideOnClose
        self.isQuitting = isQuitting
        self.onSaveFrame = onSaveFrame
        self.onVisibilityChanged = onVisibilityChanged

        let initialRect = Self.resolveInitialRect(savedFrame: savedFrame)
        let window = NSWindow(
            contentRect: initialRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = AppConstants.appName
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.backgroundColor = NSColor(srgbRed: 0.012, green: 0.012, blue: 0.012, alpha: 1.0)
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(
            width: AppConstants.minWindowWidth,
            height: AppConstants.minWindowHeight
        )
        if savedFrame?.x == nil || savedFrame?.y == nil {
            window.center()
        }

        super.init(window: window)

        window.delegate = self

        let rootView = NSView()
        rootView.wantsLayer = true
        rootView.layer?.backgroundColor = NSColor(srgbRed: 0.012, green: 0.012, blue: 0.012, alpha: 1.0).cgColor

        titlebarView.translatesAutoresizingMaskIntoConstraints = false
        let webView = webViewController.view
        webView.translatesAutoresizingMaskIntoConstraints = false

        rootView.addSubview(titlebarView)
        rootView.addSubview(webView)

        NSLayoutConstraint.activate([
            titlebarView.topAnchor.constraint(equalTo: rootView.topAnchor),
            titlebarView.leadingAnchor.constraint(equalTo: rootView.leadingAnchor),
            titlebarView.trailingAnchor.constraint(equalTo: rootView.trailingAnchor),
            titlebarView.heightAnchor.constraint(equalToConstant: 38),

            webView.topAnchor.constraint(equalTo: titlebarView.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: rootView.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: rootView.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: rootView.bottomAnchor),
        ])

        window.contentView = rootView

        titlebarView.onBack = { [weak webViewController] in webViewController?.goBack() }
        titlebarView.onForward = { [weak webViewController] in webViewController?.goForward() }
        titlebarView.onHome = { [weak webViewController] in webViewController?.loadYouTubeMusic() }
        titlebarView.onReload = { [weak webViewController] in webViewController?.reloadPage() }
        titlebarView.onAccount = onOpenAccountChooser
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func showAndFocus() {
        guard let window else { return }
        if window.isMiniaturized {
            window.deminiaturize(nil)
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        onVisibilityChanged()
    }

    func toggleVisibility() {
        guard let window else { return }
        if window.isVisible {
            window.orderOut(nil)
            onVisibilityChanged()
        } else {
            showAndFocus()
        }
    }

    var isWindowVisible: Bool {
        window?.isVisible ?? false
    }

    func updateTrackTitle(_ title: String) {
        window?.title = title
        titlebarView.updateTitle(title)
    }

    func updateNavigationButtons(canGoBack: Bool, canGoForward: Bool) {
        titlebarView.updateNavigation(canGoBack: canGoBack, canGoForward: canGoForward)
    }

    private static func resolveInitialRect(savedFrame: WindowFrame?) -> NSRect {
        let width = max(
            AppConstants.minWindowWidth,
            savedFrame?.width ?? AppConstants.defaultWindowWidth
        )
        let height = max(
            AppConstants.minWindowHeight,
            savedFrame?.height ?? AppConstants.defaultWindowHeight
        )

        if let x = savedFrame?.x, let y = savedFrame?.y {
            let candidate = NSRect(x: x, y: y, width: width, height: height)
            let onAnyScreen = NSScreen.screens.contains { $0.visibleFrame.intersects(candidate) }
            if onAnyScreen {
                return candidate
            }
        }

        return NSRect(x: 0, y: 0, width: width, height: height)
    }

    private func scheduleFrameSave() {
        frameSaveTimer?.invalidate()
        frameSaveTimer = Timer.scheduledTimer(withTimeInterval: 0.35, repeats: false) { [weak self] _ in
            self?.saveCurrentFrame()
        }
    }

    private func saveCurrentFrame() {
        guard let window,
              !window.styleMask.contains(.fullScreen) else {
            return
        }
        let f = window.frame
        onSaveFrame(WindowFrame(x: f.origin.x, y: f.origin.y, width: f.width, height: f.height))
    }

    // MARK: - NSWindowDelegate

    func windowDidResize(_ notification: Notification) {
        scheduleFrameSave()
    }

    func windowDidMove(_ notification: Notification) {
        scheduleFrameSave()
    }

    func windowWillEnterFullScreen(_ notification: Notification) {
        titlebarView.setFullscreen(true)
    }

    func windowWillExitFullScreen(_ notification: Notification) {
        titlebarView.setFullscreen(false)
    }

    func windowDidBecomeKey(_ notification: Notification) {
        onVisibilityChanged()
    }

    func windowDidResignKey(_ notification: Notification) {
        onVisibilityChanged()
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        frameSaveTimer?.invalidate()
        saveCurrentFrame()

        if shouldHideOnClose() && !isQuitting() {
            sender.orderOut(nil)
            onVisibilityChanged()
            return false
        }
        return true
    }
}
