import AppKit
import YTMusicCore

enum MainMenuBuilder {
    struct Actions {
        let onShowAbout: () -> Void
        let onToggleKeepInBackground: () -> Void
        let onToggleNotifications: () -> Void
        let onToggleShowTrackInMenuBar: () -> Void
        let onToggleLaunchAtLogin: () -> Void
        let onSyncCompatibility: () -> Void
        let onResetCompatibility: () -> Void
        let onCheckAppUpdates: () -> Void
        let onOpenAccountChooser: () -> Void
        let onClearWebCache: () -> Void
        let onSignOutReset: () -> Void
        let onReload: () -> Void
        let onCommand: (PlaybackCommand) -> Void
        let onGoBack: () -> Void
        let onGoForward: () -> Void
        let onGoHome: () -> Void
        let onCopySongURL: () -> Void
        let onShowWindow: () -> Void
        let onQuit: () -> Void
    }

    static func buildMainMenu(
        track: TrackInfo,
        settings: AppSettings,
        canGoBack: Bool,
        canGoForward: Bool,
        hasSongURL: Bool,
        compatibilitySource: CompatibilityBundle.Source,
        actions: Actions
    ) -> NSMenu {
        let mainMenu = NSMenu()

        // 1. App Menu
        let appItem = NSMenuItem()
        let appMenu = NSMenu(title: AppConstants.appName)
        appMenu.addItem(
            ClosureMenuItem(title: "About \(AppConstants.appName)") {
                actions.onShowAbout()
            }
        )
        appMenu.addItem(.separator())

        let prefsItem = NSMenuItem(title: "Preferences", action: nil, keyEquivalent: "")
        let prefsMenu = NSMenu(title: "Preferences")

        let keepBg = ClosureMenuItem(title: "Keep Playing in Background on Close") {
            actions.onToggleKeepInBackground()
        }
        keepBg.state = settings.keepPlayingInBackground ? .on : .off
        prefsMenu.addItem(keepBg)

        let notifs = ClosureMenuItem(title: "Show Track Notifications") {
            actions.onToggleNotifications()
        }
        notifs.state = settings.notificationsEnabled ? .on : .off
        prefsMenu.addItem(notifs)

        let showBar = ClosureMenuItem(title: "Show Track Title in Menu Bar") {
            actions.onToggleShowTrackInMenuBar()
        }
        showBar.state = settings.showTrackInMenuBar ? .on : .off
        prefsMenu.addItem(showBar)

        let login = ClosureMenuItem(title: "Launch at Login") {
            actions.onToggleLaunchAtLogin()
        }
        login.state = settings.launchAtLogin ? .on : .off
        prefsMenu.addItem(login)

        prefsItem.submenu = prefsMenu
        appMenu.addItem(prefsItem)

        appMenu.addItem(.separator())
        appMenu.addItem(
            ClosureMenuItem(title: "Update Web Compatibility Now") {
                actions.onSyncCompatibility()
            }
        )
        let resetCompat = ClosureMenuItem(title: "Reset Compatibility Overrides") {
            actions.onResetCompatibility()
        }
        resetCompat.isEnabled = (compatibilitySource == .override)
        appMenu.addItem(resetCompat)
        appMenu.addItem(
            ClosureMenuItem(title: "Check for App Updates…") {
                actions.onCheckAppUpdates()
            }
        )

        appMenu.addItem(.separator())
        let hideItem = NSMenuItem(
            title: "Hide \(AppConstants.appName)",
            action: #selector(NSApplication.hide(_:)),
            keyEquivalent: "h"
        )
        appMenu.addItem(hideItem)

        let hideOthers = NSMenuItem(
            title: "Hide Others",
            action: #selector(NSApplication.hideOtherApplications(_:)),
            keyEquivalent: "h"
        )
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)

        appMenu.addItem(
            NSMenuItem(
                title: "Show All",
                action: #selector(NSApplication.unhideAllApplications(_:)),
                keyEquivalent: ""
            )
        )
        appMenu.addItem(.separator())
        appMenu.addItem(
            ClosureMenuItem(title: "Quit \(AppConstants.appName)", keyEquivalent: "q") {
                actions.onQuit()
            }
        )

        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        // 2. Edit Menu (First Responder wiring for Search & Google Sign-In)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(NSMenuItem(title: "Undo", action: Selector(("undo:")), keyEquivalent: "z"))
        let redoItem = NSMenuItem(title: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(redoItem)
        editMenu.addItem(.separator())
        editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        editMenu.addItem(NSMenuItem(title: "Delete", action: #selector(NSText.delete(_:)), keyEquivalent: ""))
        editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        // 3. Account Menu
        let accountItem = NSMenuItem()
        let accountMenu = NSMenu(title: "Account")
        accountMenu.addItem(
            ClosureMenuItem(title: "Switch / Sign In to Google Account…") {
                actions.onOpenAccountChooser()
            }
        )
        accountMenu.addItem(
            ClosureMenuItem(title: "Clear Web Cache (Keep Sign-In)") {
                actions.onClearWebCache()
            }
        )
        accountMenu.addItem(.separator())
        accountMenu.addItem(
            ClosureMenuItem(title: "Sign Out & Reset Account Data…") {
                actions.onSignOutReset()
            }
        )
        accountItem.submenu = accountMenu
        mainMenu.addItem(accountItem)

        // 4. View Menu
        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(
            ClosureMenuItem(title: "Reload", keyEquivalent: "r") {
                actions.onReload()
            }
        )
        viewMenu.addItem(.separator())
        let fullScreen = NSMenuItem(
            title: "Toggle Full Screen",
            action: #selector(NSWindow.toggleFullScreen(_:)),
            keyEquivalent: "f"
        )
        fullScreen.keyEquivalentModifierMask = [.command, .control]
        viewMenu.addItem(fullScreen)
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        // 5. Playback Menu
        let playbackItem = NSMenuItem()
        let playbackMenu = NSMenu(title: "Playback")
        playbackMenu.addItem(
            ClosureMenuItem(
                title: track.isPlaying ? "Pause" : "Play",
                keyEquivalent: "p",
                modifiers: [.command, .shift]
            ) {
                actions.onCommand(.playPause)
            }
        )
        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Next Track",
                keyEquivalent: String(UnicodeScalar(NSRightArrowFunctionKey)!),
                modifiers: [.command]
            ) {
                actions.onCommand(.next)
            }
        )
        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Previous Track",
                keyEquivalent: String(UnicodeScalar(NSLeftArrowFunctionKey)!),
                modifiers: [.command]
            ) {
                actions.onCommand(.previous)
            }
        )
        playbackMenu.addItem(.separator())
        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Seek Forward 10s",
                keyEquivalent: String(UnicodeScalar(NSRightArrowFunctionKey)!),
                modifiers: [.command, .shift]
            ) {
                actions.onCommand(.seekForward)
            }
        )
        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Seek Backward 10s",
                keyEquivalent: String(UnicodeScalar(NSLeftArrowFunctionKey)!),
                modifiers: [.command, .shift]
            ) {
                actions.onCommand(.seekBackward)
            }
        )
        playbackMenu.addItem(.separator())

        let likeMenuItem = ClosureMenuItem(title: "Like", keyEquivalent: "l") {
            actions.onCommand(.like)
        }
        likeMenuItem.state = track.likeStatus == .like ? .on : .off
        likeMenuItem.isEnabled = track.hasTrack
        playbackMenu.addItem(likeMenuItem)

        let dislikeMenuItem = ClosureMenuItem(title: "Dislike") {
            actions.onCommand(.dislike)
        }
        dislikeMenuItem.state = track.likeStatus == .dislike ? .on : .off
        dislikeMenuItem.isEnabled = track.hasTrack
        playbackMenu.addItem(dislikeMenuItem)

        playbackMenu.addItem(.separator())

        let muteMenuItem = ClosureMenuItem(
            title: "Mute",
            keyEquivalent: "m",
            modifiers: [.command, .shift]
        ) {
            actions.onCommand(.toggleMute)
        }
        muteMenuItem.state = track.isMuted ? .on : .off
        playbackMenu.addItem(muteMenuItem)

        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Volume Up",
                keyEquivalent: String(UnicodeScalar(NSUpArrowFunctionKey)!),
                modifiers: [.command]
            ) {
                actions.onCommand(.volumeUp)
            }
        )
        playbackMenu.addItem(
            ClosureMenuItem(
                title: "Volume Down",
                keyEquivalent: String(UnicodeScalar(NSDownArrowFunctionKey)!),
                modifiers: [.command]
            ) {
                actions.onCommand(.volumeDown)
            }
        )
        playbackItem.submenu = playbackMenu
        mainMenu.addItem(playbackItem)

        // 6. Go Menu
        let goItem = NSMenuItem()
        let goMenu = NSMenu(title: "Go")
        let backItem = ClosureMenuItem(title: "Back", keyEquivalent: "[") {
            actions.onGoBack()
        }
        backItem.isEnabled = canGoBack
        goMenu.addItem(backItem)

        let forwardItem = ClosureMenuItem(title: "Forward", keyEquivalent: "]") {
            actions.onGoForward()
        }
        forwardItem.isEnabled = canGoForward
        goMenu.addItem(forwardItem)

        goMenu.addItem(
            ClosureMenuItem(
                title: "Home",
                keyEquivalent: "h",
                modifiers: [.command, .shift]
            ) {
                actions.onGoHome()
            }
        )
        goMenu.addItem(.separator())

        let copyURLItem = ClosureMenuItem(
            title: "Copy Current Song URL",
            keyEquivalent: "c",
            modifiers: [.command, .shift]
        ) {
            actions.onCopySongURL()
        }
        copyURLItem.isEnabled = hasSongURL
        goMenu.addItem(copyURLItem)

        goItem.submenu = goMenu
        mainMenu.addItem(goItem)

        // 7. Window Menu
        let windowItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(
            NSMenuItem(
                title: "Minimize",
                action: #selector(NSWindow.performMiniaturize(_:)),
                keyEquivalent: "m"
            )
        )
        windowMenu.addItem(
            NSMenuItem(
                title: "Zoom",
                action: #selector(NSWindow.performZoom(_:)),
                keyEquivalent: ""
            )
        )
        windowMenu.addItem(.separator())
        windowMenu.addItem(
            NSMenuItem(
                title: "Close",
                action: #selector(NSWindow.performClose(_:)),
                keyEquivalent: "w"
            )
        )
        windowMenu.addItem(.separator())
        windowMenu.addItem(
            ClosureMenuItem(title: "Show \(AppConstants.appName)") {
                actions.onShowWindow()
            }
        )
        windowItem.submenu = windowMenu
        mainMenu.addItem(windowItem)
        NSApp.windowsMenu = windowMenu

        // 8. Help Menu
        let helpItem = NSMenuItem()
        let helpMenu = NSMenu(title: "Help")
        helpMenu.addItem(
            ClosureMenuItem(title: "\(AppConstants.appName) on GitHub") {
                NSWorkspace.shared.open(AppConstants.repoURL)
            }
        )
        helpMenu.addItem(
            ClosureMenuItem(title: "Report an Issue") {
                NSWorkspace.shared.open(AppConstants.issuesURL)
            }
        )
        helpItem.submenu = helpMenu
        mainMenu.addItem(helpItem)
        NSApp.helpMenu = helpMenu

        return mainMenu
    }

    static func buildDockMenu(
        track: TrackInfo,
        onCommand: @escaping (PlaybackCommand) -> Void
    ) -> NSMenu {
        let menu = NSMenu()
        let header = NSMenuItem(
            title: PlaybackStateCoordinator.nowPlayingSummary(for: track),
            action: nil,
            keyEquivalent: ""
        )
        header.isEnabled = false
        menu.addItem(header)
        menu.addItem(.separator())

        let playPause = ClosureMenuItem(title: track.isPlaying ? "Pause" : "Play") {
            onCommand(.playPause)
        }
        playPause.isEnabled = track.hasTrack
        menu.addItem(playPause)

        let next = ClosureMenuItem(title: "Next Track") {
            onCommand(.next)
        }
        next.isEnabled = track.hasTrack
        menu.addItem(next)

        let previous = ClosureMenuItem(title: "Previous Track") {
            onCommand(.previous)
        }
        previous.isEnabled = track.hasTrack
        menu.addItem(previous)

        menu.addItem(.separator())

        let like = ClosureMenuItem(title: track.likeStatus == .like ? "Liked" : "Like") {
            onCommand(.like)
        }
        like.state = track.likeStatus == .like ? .on : .off
        like.isEnabled = track.hasTrack
        menu.addItem(like)

        return menu
    }
}
