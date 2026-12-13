import AppKit
import YTMusicCore

final class ClosureMenuItem: NSMenuItem {
    private let handler: () -> Void

    init(
        title: String,
        keyEquivalent: String = "",
        modifiers: NSEvent.ModifierFlags = [.command],
        handler: @escaping () -> Void
    ) {
        self.handler = handler
        super.init(title: title, action: #selector(triggerAction), keyEquivalent: keyEquivalent)
        self.target = self
        if !keyEquivalent.isEmpty {
            self.keyEquivalentModifierMask = modifiers
        }
    }

    @available(*, unavailable)
    required init(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    @objc private func triggerAction() {
        handler()
    }
}

final class MenuBarController {
    struct Actions {
        let onCommand: (PlaybackCommand) -> Void
        let onToggleWindow: () -> Void
        let onOpenAccountChooser: () -> Void
        let onClearWebCache: () -> Void
        let onSignOutReset: () -> Void
        let onToggleKeepInBackground: () -> Void
        let onToggleNotifications: () -> Void
        let onToggleShowTrackInMenuBar: () -> Void
        let onToggleLaunchAtLogin: () -> Void
        let onSyncCompatibility: () -> Void
        let onCheckAppUpdates: () -> Void
        let onQuit: () -> Void
    }

    private let statusItem: NSStatusItem
    private let actions: Actions

    init(actions: Actions) {
        self.actions = actions
        self.statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.image = AppResources.trayTemplateImage()
            button.imagePosition = .imageLeading
            button.toolTip = AppConstants.appName
        }
    }

    func update(
        track: TrackInfo,
        settings: AppSettings,
        isWindowVisible: Bool,
        compatibilitySource: CompatibilityBundle.Source
    ) {
        if let button = statusItem.button {
            let barTitle = PlaybackStateCoordinator.menuBarTitle(
                for: track,
                showTrack: settings.showTrackInMenuBar
            )
            button.title = barTitle.isEmpty ? "" : " \(barTitle)"
        }

        let menu = NSMenu()

        let header = NSMenuItem(
            title: PlaybackStateCoordinator.nowPlayingSummary(for: track),
            action: nil,
            keyEquivalent: ""
        )
        header.isEnabled = false
        menu.addItem(header)
        menu.addItem(.separator())

        let playPause = ClosureMenuItem(title: track.isPlaying ? "Pause" : "Play") { [actions] in
            actions.onCommand(.playPause)
        }
        playPause.isEnabled = track.hasTrack
        menu.addItem(playPause)

        let nextItem = ClosureMenuItem(title: "Next Track") { [actions] in
            actions.onCommand(.next)
        }
        nextItem.isEnabled = track.hasTrack
        menu.addItem(nextItem)

        let prevItem = ClosureMenuItem(title: "Previous Track") { [actions] in
            actions.onCommand(.previous)
        }
        prevItem.isEnabled = track.hasTrack
        menu.addItem(prevItem)

        menu.addItem(.separator())

        let likeItem = ClosureMenuItem(title: track.likeStatus == .like ? "Liked" : "Like") { [actions] in
            actions.onCommand(.like)
        }
        likeItem.state = track.likeStatus == .like ? .on : .off
        likeItem.isEnabled = track.hasTrack
        menu.addItem(likeItem)

        let muteItem = ClosureMenuItem(title: "Mute") { [actions] in
            actions.onCommand(.toggleMute)
        }
        muteItem.state = track.isMuted ? .on : .off
        muteItem.isEnabled = track.hasTrack
        menu.addItem(muteItem)

        menu.addItem(.separator())

        menu.addItem(
            ClosureMenuItem(title: isWindowVisible ? "Hide \(AppConstants.appName)" : "Show \(AppConstants.appName)") { [actions] in
                actions.onToggleWindow()
            }
        )

        let accountSubmenu = NSMenu()
        accountSubmenu.addItem(
            ClosureMenuItem(title: "Switch / Sign In to Google Account…") { [actions] in
                actions.onOpenAccountChooser()
            }
        )
        accountSubmenu.addItem(
            ClosureMenuItem(title: "Clear Web Cache (Keep Sign-In)") { [actions] in
                actions.onClearWebCache()
            }
        )
        accountSubmenu.addItem(
            ClosureMenuItem(title: "Sign Out & Reset Account Data…") { [actions] in
                actions.onSignOutReset()
            }
        )
        let accountMenuItem = NSMenuItem(title: "Account", action: nil, keyEquivalent: "")
        accountMenuItem.submenu = accountSubmenu
        menu.addItem(accountMenuItem)

        let prefsSubmenu = NSMenu()
        let keepBgItem = ClosureMenuItem(title: "Keep Playing in Background on Close") { [actions] in
            actions.onToggleKeepInBackground()
        }
        keepBgItem.state = settings.keepPlayingInBackground ? .on : .off
        prefsSubmenu.addItem(keepBgItem)

        let notifItem = ClosureMenuItem(title: "Show Track Notifications") { [actions] in
            actions.onToggleNotifications()
        }
        notifItem.state = settings.notificationsEnabled ? .on : .off
        prefsSubmenu.addItem(notifItem)

        let barTrackItem = ClosureMenuItem(title: "Show Track Title in Menu Bar") { [actions] in
            actions.onToggleShowTrackInMenuBar()
        }
        barTrackItem.state = settings.showTrackInMenuBar ? .on : .off
        prefsSubmenu.addItem(barTrackItem)

        let loginItem = ClosureMenuItem(title: "Launch at Login") { [actions] in
            actions.onToggleLaunchAtLogin()
        }
        loginItem.state = settings.launchAtLogin ? .on : .off
        prefsSubmenu.addItem(loginItem)

        let prefsMenuItem = NSMenuItem(title: "Preferences", action: nil, keyEquivalent: "")
        prefsMenuItem.submenu = prefsSubmenu
        menu.addItem(prefsMenuItem)

        let updatesSubmenu = NSMenu()
        let sourceLabel = compatibilitySource == .override ? "Active Rules: Remote Override" : "Active Rules: Bundled"
        let sourceInfo = NSMenuItem(title: sourceLabel, action: nil, keyEquivalent: "")
        sourceInfo.isEnabled = false
        updatesSubmenu.addItem(sourceInfo)
        updatesSubmenu.addItem(.separator())
        updatesSubmenu.addItem(
            ClosureMenuItem(title: "Update YouTube Music Web Compatibility Now") { [actions] in
                actions.onSyncCompatibility()
            }
        )
        updatesSubmenu.addItem(
            ClosureMenuItem(title: "Check for App Updates…") { [actions] in
                actions.onCheckAppUpdates()
            }
        )
        let updatesMenuItem = NSMenuItem(title: "Updates", action: nil, keyEquivalent: "")
        updatesMenuItem.submenu = updatesSubmenu
        menu.addItem(updatesMenuItem)

        menu.addItem(.separator())
        menu.addItem(
            ClosureMenuItem(title: "Quit \(AppConstants.appName)", keyEquivalent: "q") { [actions] in
                actions.onQuit()
            }
        )

        statusItem.menu = menu
    }
}
