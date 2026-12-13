import Foundation

public final class PlaybackStateCoordinator {
    public private(set) var currentTrack: TrackInfo = .empty
    private var lastNotifiedTrackKey = ""

    public init() {}

    /// Updates the current track state and returns true when a new playing track
    /// should trigger a track-change notification.
    @discardableResult
    public func update(with track: TrackInfo) -> Bool {
        currentTrack = track

        guard track.hasTrack, !track.title.isEmpty else {
            lastNotifiedTrackKey = ""
            return false
        }

        guard track.isPlaying else {
            return false
        }

        let trackKey = "\(track.title)\u{0}\(track.artist)"
        if trackKey != lastNotifiedTrackKey {
            lastNotifiedTrackKey = trackKey
            return true
        }
        return false
    }

    public static func windowTitle(for track: TrackInfo) -> String {
        guard track.hasTrack, !track.title.isEmpty else {
            return AppConstants.appName
        }
        if track.artist.isEmpty {
            return "\(track.title) · \(AppConstants.appName)"
        }
        return "\(track.title) — \(track.artist) · \(AppConstants.appName)"
    }

    public static func menuBarTitle(
        for track: TrackInfo,
        showTrack: Bool,
        maxLength: Int = 36
    ) -> String {
        guard showTrack, track.hasTrack, track.isPlaying, !track.title.isEmpty else {
            return ""
        }
        let text = track.artist.isEmpty
            ? track.title
            : "\(track.title) — \(track.artist)"
        return truncate(text, maxLength: maxLength)
    }

    public static func nowPlayingSummary(
        for track: TrackInfo,
        maxLength: Int = 48
    ) -> String {
        guard track.hasTrack, !track.title.isEmpty else {
            return "Not Playing"
        }
        let status = track.isPlaying ? "Playing" : "Paused"
        let detail = track.artist.isEmpty
            ? track.title
            : "\(track.title) — \(track.artist)"
        return truncate("\(status): \(detail)", maxLength: maxLength)
    }

    private static func truncate(_ text: String, maxLength: Int) -> String {
        guard maxLength > 1, text.count > maxLength else {
            return text
        }
        return String(text.prefix(maxLength - 1)) + "…"
    }
}
