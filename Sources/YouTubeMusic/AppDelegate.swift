import AppKit
import ServiceManagement
import YTMusicCore

final class AppDelegate: NSObject, NSApplicationDelegate {
    private let settingsStore = SettingsStore()
    private let compatibilityManager: CompatibilityConfigManager
    private let playbackCoordinator = PlaybackStateCoordinator()

    private var compatibilityBundle: CompatibilityBundle
    private var webViewController: WebViewController!
    private var mainWindowController: MainWindowController!
    private var menuBarController: MenuBarController!
    private var notificationManager: TrackNotificationManager!

    private var playbackActivity: NSObjectProtocol?
    private var canGoBack = false
    private var canGoForward = false
    private var currentURL: URL?
    private var isQuitting = false

    override init() {
        self.compatibilityManager = CompatibilityConfigManager(
            bundledResourceURL: { filename in
                AppResources.resourceURL(named: filename)
            }
        )
        self.compatibilityBundle = compatibilityManager.loadBundle()
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let appIcon = AppResources.appIconImage() {
            NSApp.applicationIconImage = appIcon
        }

        notificationManager = TrackNotificationManager { [weak self] in
            self?.mainWindowController.showAndFocus()
        }

        webViewController = WebViewController(bundle: compatibilityBundle)
        webViewController.onTrackStateUpdate = { [weak self] track in
            self?.handleTrackStateUpdate(track)
        }
        webViewController.onNavigationStateChanged = { [weak self] back, forward, url in
            guard let self else { return }
            self.canGoBack = back
            self.canGoForward = forward
            self.currentURL = url
            self.mainWindowController.updateNavigationButtons(canGoBack: back, canGoForward: forward)
            self.refreshMenus()
        }

        mainWindowController = MainWindowController(
            webViewController: webViewController,
            savedFrame: settingsStore.settings.windowFrame,
            shouldHideOnClose: { [weak self] in
                self?.settingsStore.settings.keepPlayingInBackground ?? true
            },
            isQuitting: { [weak self] in
                self?.isQuitting ?? false
            },
            onSaveFrame: { [weak self] frame in
                self?.settingsStore.updateWindowFrame(frame)
            },
            onVisibilityChanged: { [weak self] in
                self?.refreshMenus()
            },
            onOpenAccountChooser: { [weak self] in
                self?.openGoogleAccountChooser()
            }
        )

        menuBarController = MenuBarController(
            actions: MenuBarController.Actions(
                onCommand: { [weak self] cmd in self?.sendPlaybackCommand(cmd) },
                onToggleWindow: { [weak self] in self?.mainWindowController.toggleVisibility() },
                onOpenAccountChooser: { [weak self] in self?.openGoogleAccountChooser() },
                onClearWebCache: { [weak self] in self?.clearWebCache() },
                onSignOutReset: { [weak self] in self?.confirmSignOutReset() },
                onToggleKeepInBackground: { [weak self] in self?.toggleKeepInBackground() },
                onToggleNotifications: { [weak self] in self?.toggleNotifications() },
                onToggleShowTrackInMenuBar: { [weak self] in self?.toggleShowTrackInMenuBar() },
                onToggleLaunchAtLogin: { [weak self] in self?.toggleLaunchAtLogin() },
                onSyncCompatibility: { [weak self] in self?.syncCompatibilityRules() },
                onCheckAppUpdates: { [weak self] in self?.checkForAppUpdates() },
                onQuit: { [weak self] in self?.quitApplication() }
            )
        )

        refreshMenus()
        webViewController.loadYouTubeMusic()
        mainWindowController.showAndFocus()
    }

    func applicationShouldHandleReopen(
        _ sender: NSApplication,
        hasVisibleWindows flag: Bool
    ) -> Bool {
        if !flag {
            mainWindowController.showAndFocus()
        }
        return true
    }

    func applicationDockMenu(_ sender: NSApplication) -> NSMenu? {
        MainMenuBuilder.buildDockMenu(track: playbackCoordinator.currentTrack) { [weak self] cmd in
            self?.sendPlaybackCommand(cmd)
        }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        isQuitting = true
        return .terminateNow
    }

    func applicationWillTerminate(_ notification: Notification) {
        endPlaybackActivityIfNeeded()
        notificationManager?.dispose()
    }

    // MARK: - Playback & App Nap

    private func handleTrackStateUpdate(_ track: TrackInfo) {
        let shouldNotify = playbackCoordinator.update(with: track)
        updateAppNapActivity(isPlaying: track.hasTrack && track.isPlaying)

        let windowTitle = PlaybackStateCoordinator.windowTitle(for: track)
        mainWindowController.updateTrackTitle(windowTitle)
        refreshMenus()

        if shouldNotify {
            notificationManager.notifyTrack(
                track,
                enabled: settingsStore.settings.notificationsEnabled,
                isAppActive: NSApp.isActive
            )
        }
    }

    private func updateAppNapActivity(isPlaying: Bool) {
        if isPlaying {
            if playbackActivity == nil {
                playbackActivity = ProcessInfo.processInfo.beginActivity(
                    options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical],
                    reason: "YouTube Music Audio Playback"
                )
            }
        } else {
            endPlaybackActivityIfNeeded()
        }
    }

    private func endPlaybackActivityIfNeeded() {
        if let activity = playbackActivity {
            ProcessInfo.processInfo.endActivity(activity)
            playbackActivity = nil
        }
    }

    private func sendPlaybackCommand(_ command: PlaybackCommand) {
        webViewController.sendPlaybackCommand(command)
    }

    // MARK: - Menus

    private func refreshMenus() {
        let track = playbackCoordinator.currentTrack
        let settings = settingsStore.settings
        let hasSongURL = !track.url.isEmpty || (currentURL.map { NavigationPolicy.classify($0) == .ytmusic } ?? false)

        NSApp.mainMenu = MainMenuBuilder.buildMainMenu(
            track: track,
            settings: settings,
            canGoBack: canGoBack,
            canGoForward: canGoForward,
            hasSongURL: hasSongURL,
            compatibilitySource: compatibilityBundle.source,
            actions: MainMenuBuilder.Actions(
                onShowAbout: { [weak self] in self?.showAboutPanel() },
                onToggleKeepInBackground: { [weak self] in self?.toggleKeepInBackground() },
                onToggleNotifications: { [weak self] in self?.toggleNotifications() },
                onToggleShowTrackInMenuBar: { [weak self] in self?.toggleShowTrackInMenuBar() },
                onToggleLaunchAtLogin: { [weak self] in self?.toggleLaunchAtLogin() },
                onSyncCompatibility: { [weak self] in self?.syncCompatibilityRules() },
                onResetCompatibility: { [weak self] in self?.resetCompatibilityRules() },
                onCheckAppUpdates: { [weak self] in self?.checkForAppUpdates() },
                onOpenAccountChooser: { [weak self] in self?.openGoogleAccountChooser() },
                onClearWebCache: { [weak self] in self?.clearWebCache() },
                onSignOutReset: { [weak self] in self?.confirmSignOutReset() },
                onReload: { [weak self] in self?.webViewController.reloadPage() },
                onCommand: { [weak self] cmd in self?.sendPlaybackCommand(cmd) },
                onGoBack: { [weak self] in self?.webViewController.goBack() },
                onGoForward: { [weak self] in self?.webViewController.goForward() },
                onGoHome: { [weak self] in self?.webViewController.loadYouTubeMusic() },
                onCopySongURL: { [weak self] in self?.copyCurrentSongURL() },
                onShowWindow: { [weak self] in self?.mainWindowController.showAndFocus() },
                onQuit: { [weak self] in self?.quitApplication() }
            )
        )

        menuBarController.update(
            track: track,
            settings: settings,
            isWindowVisible: mainWindowController.isWindowVisible,
            compatibilitySource: compatibilityBundle.source
        )
    }

    // MARK: - Actions

    private func showAboutPanel() {
        NSApp.activate(ignoringOtherApps: true)
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: AppConstants.appName,
            .applicationVersion: currentAppVersion(),
            .credits: NSAttributedString(
                string: "Lightweight native macOS WebKit client for YouTube Music."
            ),
        ])
    }

    private func currentAppVersion() -> String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
    }

    private func toggleKeepInBackground() {
        settingsStore.update { $0.keepPlayingInBackground.toggle() }
        refreshMenus()
    }

    private func toggleNotifications() {
        settingsStore.update { $0.notificationsEnabled.toggle() }
        refreshMenus()
    }

    private func toggleShowTrackInMenuBar() {
        settingsStore.update { $0.showTrackInMenuBar.toggle() }
        refreshMenus()
    }

    private func toggleLaunchAtLogin() {
        settingsStore.update { $0.launchAtLogin.toggle() }
        let enabled = settingsStore.settings.launchAtLogin
        if Bundle.main.bundleURL.pathExtension == "app" {
            do {
                if enabled {
                    try SMAppService.mainApp.register()
                } else {
                    try SMAppService.mainApp.unregister()
                }
            } catch {
                presentAlert(
                    title: "Launch at Login Unavailable",
                    message: error.localizedDescription,
                    style: .warning
                )
            }
        }
        refreshMenus()
    }

    private func openGoogleAccountChooser() {
        mainWindowController.showAndFocus()
        webViewController.openAccountChooser()
    }

    private func clearWebCache() {
        webViewController.clearWebCachePreservingSession()
    }

    private func confirmSignOutReset() {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "Sign Out & Reset Account Data?"
        alert.informativeText = "This clears saved Google cookies and website data for YouTube Music so you can sign in cleanly with another account."
        alert.alertStyle = .warning
        alert.addButton(withTitle: "Sign Out & Reset")
        alert.addButton(withTitle: "Cancel")

        if alert.runModal() == .alertFirstButtonReturn {
            webViewController.signOutAndResetAccountData()
            mainWindowController.showAndFocus()
        }
    }

    private func copyCurrentSongURL() {
        let trackURL = playbackCoordinator.currentTrack.url
        let urlString = !trackURL.isEmpty
            ? trackURL
            : (currentURL?.absoluteString ?? AppConstants.ytMusicURL.absoluteString)
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(urlString, forType: .string)
    }

    private func syncCompatibilityRules() {
        Task { [weak self] in
            guard let self else { return }
            do {
                let updated = try await self.compatibilityManager.syncFromRemote()
                await MainActor.run {
                    self.compatibilityBundle = updated
                    self.webViewController.applyCompatibilityBundle(updated, reloadPage: true)
                    self.refreshMenus()
                    self.presentAlert(
                        title: "Web Compatibility Updated",
                        message: "Downloaded the latest YouTube Music selectors, stylesheet, and playback bridge from GitHub and reloaded the player.",
                        style: .informational
                    )
                }
            } catch {
                await MainActor.run {
                    self.presentAlert(
                        title: "Compatibility Update Failed",
                        message: error.localizedDescription,
                        style: .warning
                    )
                }
            }
        }
    }

    private func resetCompatibilityRules() {
        do {
            try compatibilityManager.resetOverrides()
            let bundled = compatibilityManager.loadBundle()
            compatibilityBundle = bundled
            webViewController.applyCompatibilityBundle(bundled, reloadPage: true)
            refreshMenus()
        } catch {
            presentAlert(
                title: "Reset Failed",
                message: error.localizedDescription,
                style: .warning
            )
        }
    }

    private func checkForAppUpdates() {
        let version = currentAppVersion()
        Task { [weak self] in
            guard let self else { return }
            do {
                let result = try await AppUpdateChecker.checkLatestRelease(currentVersion: version)
                await MainActor.run {
                    switch result {
                    case let .upToDate(current):
                        self.presentAlert(
                            title: "You’re Up to Date",
                            message: "\(AppConstants.appName) \(current) is the latest published version.",
                            style: .informational
                        )
                    case let .updateAvailable(latest, releaseURL, _):
                        NSApp.activate(ignoringOtherApps: true)
                        let alert = NSAlert()
                        alert.messageText = "Update Available: v\(latest)"
                        alert.informativeText = "A newer macOS release of \(AppConstants.appName) is available on GitHub (current: v\(version))."
                        alert.alertStyle = .informational
                        alert.addButton(withTitle: "Open Download Page")
                        alert.addButton(withTitle: "Later")
                        if alert.runModal() == .alertFirstButtonReturn {
                            NSWorkspace.shared.open(releaseURL)
                        }
                    case .noReleasesYet:
                        NSApp.activate(ignoringOtherApps: true)
                        let alert = NSAlert()
                        alert.messageText = "No Tagged Releases Yet"
                        alert.informativeText = "You are running v\(version). Check GitHub Actions for the latest Universal .dmg build or use \"Update Web Compatibility Now\" for instant selector updates."
                        alert.alertStyle = .informational
                        alert.addButton(withTitle: "Open GitHub Repo")
                        alert.addButton(withTitle: "OK")
                        if alert.runModal() == .alertFirstButtonReturn {
                            NSWorkspace.shared.open(AppConstants.repoURL)
                        }
                    }
                }
            } catch {
                await MainActor.run {
                    self.presentAlert(
                        title: "Update Check Failed",
                        message: error.localizedDescription,
                        style: .warning
                    )
                }
            }
        }
    }

    private func presentAlert(title: String, message: String, style: NSAlert.Style) {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.alertStyle = style
        alert.addButton(withTitle: "OK")
        alert.runModal()
    }

    private func quitApplication() {
        isQuitting = true
        NSApp.terminate(nil)
    }
}
