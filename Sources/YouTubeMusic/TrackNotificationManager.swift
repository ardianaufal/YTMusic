import AppKit
import UserNotifications
import YTMusicCore

final class TrackNotificationManager: NSObject, UNUserNotificationCenterDelegate {
    private static let notificationIdentifier = "ytmusic-now-playing"

    private let onActivateWindow: () -> Void
    private var authorizationRequested = false
    private var authorizationGranted = false
    private var sequence = 0
    private var lastTempArtworkURL: URL?

    private var canUseUserNotifications: Bool {
        Bundle.main.bundleURL.pathExtension == "app" && Bundle.main.bundleIdentifier != nil
    }

    init(onActivateWindow: @escaping () -> Void) {
        self.onActivateWindow = onActivateWindow
        super.init()
        if canUseUserNotifications {
            UNUserNotificationCenter.current().delegate = self
        }
    }

    func notifyTrack(_ track: TrackInfo, enabled: Bool, isAppActive: Bool) {
        guard enabled,
              !isAppActive,
              track.hasTrack,
              !track.title.isEmpty,
              track.isPlaying,
              canUseUserNotifications else {
            return
        }

        sequence += 1
        let currentSeq = sequence

        Task { [weak self] in
            guard let self else { return }
            let granted = await self.ensureAuthorized()
            guard granted else { return }

            let attachmentURL = await self.downloadArtworkTempFile(from: track.artworkUrl)
            await MainActor.run {
                guard currentSeq == self.sequence, !NSApp.isActive else {
                    if let attachmentURL {
                        try? FileManager.default.removeItem(at: attachmentURL)
                    }
                    return
                }
                self.postNotification(track: track, artworkFileURL: attachmentURL)
            }
        }
    }

    private func ensureAuthorized() async -> Bool {
        if authorizationRequested {
            return authorizationGranted
        }
        authorizationRequested = true
        let center = UNUserNotificationCenter.current()
        do {
            let granted = try await center.requestAuthorization(options: [.alert])
            authorizationGranted = granted
            return granted
        } catch {
            authorizationGranted = false
            return false
        }
    }

    private func downloadArtworkTempFile(from rawURL: String) async -> URL? {
        guard let url = URL(string: rawURL),
              url.scheme?.lowercased() == "https" || url.scheme?.lowercased() == "http" else {
            return nil
        }

        var request = URLRequest(url: url, timeoutInterval: 3.0)
        request.setValue("YouTubeMusic-macOS", forHTTPHeaderField: "User-Agent")

        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
                return nil
            }
            guard !data.isEmpty, NSImage(data: data) != nil else {
                return nil
            }
            let tempURL = FileManager.default.temporaryDirectory
                .appendingPathComponent("ytmusic-art-\(UUID().uuidString).jpg")
            try data.write(to: tempURL, options: .atomic)
            return tempURL
        } catch {
            return nil
        }
    }

    @MainActor
    private func postNotification(track: TrackInfo, artworkFileURL: URL?) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.notificationIdentifier])
        center.removeDeliveredNotifications(withIdentifiers: [Self.notificationIdentifier])

        if let previous = lastTempArtworkURL {
            try? FileManager.default.removeItem(at: previous)
            lastTempArtworkURL = nil
        }

        let content = UNMutableNotificationContent()
        content.title = track.title
        let subtitleParts = [track.artist, track.album].filter { !$0.isEmpty }
        content.body = subtitleParts.isEmpty ? AppConstants.appName : subtitleParts.joined(separator: " — ")
        content.sound = nil

        if let artworkFileURL {
            if let attachment = try? UNNotificationAttachment(
                identifier: "artwork",
                url: artworkFileURL,
                options: nil
            ) {
                content.attachments = [attachment]
                lastTempArtworkURL = artworkFileURL
            } else {
                try? FileManager.default.removeItem(at: artworkFileURL)
            }
        }

        let request = UNNotificationRequest(
            identifier: Self.notificationIdentifier,
            content: content,
            trigger: nil
        )
        center.add(request, withCompletionHandler: nil)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        DispatchQueue.main.async { [weak self] in
            self?.onActivateWindow()
            completionHandler()
        }
    }

    func dispose() {
        sequence += 1
        if let previous = lastTempArtworkURL {
            try? FileManager.default.removeItem(at: previous)
            lastTempArtworkURL = nil
        }
    }
}
