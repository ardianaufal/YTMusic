import Foundation

public enum LikeStatus: String, Codable, Equatable, Sendable {
    case like
    case dislike
    case indifferent
}

public struct TrackInfo: Codable, Equatable, Sendable {
    public var title: String
    public var artist: String
    public var album: String
    public var artworkUrl: String
    public var url: String
    public var durationSeconds: Int
    public var currentTimeSeconds: Int
    public var isPlaying: Bool
    public var isMuted: Bool
    public var likeStatus: LikeStatus
    public var hasTrack: Bool

    public static let empty = TrackInfo(
        title: "",
        artist: "",
        album: "",
        artworkUrl: "",
        url: "",
        durationSeconds: 0,
        currentTimeSeconds: 0,
        isPlaying: false,
        isMuted: false,
        likeStatus: .indifferent,
        hasTrack: false
    )

    public init(
        title: String,
        artist: String,
        album: String,
        artworkUrl: String,
        url: String,
        durationSeconds: Int,
        currentTimeSeconds: Int,
        isPlaying: Bool,
        isMuted: Bool,
        likeStatus: LikeStatus,
        hasTrack: Bool
    ) {
        self.title = title
        self.artist = artist
        self.album = album
        self.artworkUrl = artworkUrl
        self.url = url
        self.durationSeconds = durationSeconds
        self.currentTimeSeconds = currentTimeSeconds
        self.isPlaying = isPlaying
        self.isMuted = isMuted
        self.likeStatus = likeStatus
        self.hasTrack = hasTrack
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.title = try container.decodeIfPresent(String.self, forKey: .title) ?? ""
        self.artist = try container.decodeIfPresent(String.self, forKey: .artist) ?? ""
        self.album = try container.decodeIfPresent(String.self, forKey: .album) ?? ""
        self.artworkUrl = try container.decodeIfPresent(String.self, forKey: .artworkUrl) ?? ""
        self.url = try container.decodeIfPresent(String.self, forKey: .url) ?? ""
        self.durationSeconds = try container.decodeIfPresent(Int.self, forKey: .durationSeconds) ?? 0
        self.currentTimeSeconds = try container.decodeIfPresent(Int.self, forKey: .currentTimeSeconds) ?? 0
        self.isPlaying = try container.decodeIfPresent(Bool.self, forKey: .isPlaying) ?? false
        self.isMuted = try container.decodeIfPresent(Bool.self, forKey: .isMuted) ?? false
        self.likeStatus = try container.decodeIfPresent(LikeStatus.self, forKey: .likeStatus) ?? .indifferent
        self.hasTrack = try container.decodeIfPresent(Bool.self, forKey: .hasTrack) ?? !self.title.isEmpty
    }
}

public enum PlaybackCommand: String, CaseIterable, Codable, Sendable {
    case playPause
    case play
    case pause
    case next
    case previous
    case like
    case dislike
    case toggleMute
    case volumeUp
    case volumeDown
    case seekForward
    case seekBackward
}

public struct WindowFrame: Codable, Equatable, Sendable {
    public var x: Double?
    public var y: Double?
    public var width: Double
    public var height: Double

    public init(x: Double? = nil, y: Double? = nil, width: Double, height: Double) {
        self.x = x
        self.y = y
        self.width = width
        self.height = height
    }
}

public struct AppSettings: Codable, Equatable, Sendable {
    public var keepPlayingInBackground: Bool
    public var notificationsEnabled: Bool
    public var showTrackInMenuBar: Bool
    public var launchAtLogin: Bool
    public var windowFrame: WindowFrame?

    public static let defaultSettings = AppSettings(
        keepPlayingInBackground: true,
        notificationsEnabled: true,
        showTrackInMenuBar: false,
        launchAtLogin: false,
        windowFrame: nil
    )

    public init(
        keepPlayingInBackground: Bool,
        notificationsEnabled: Bool,
        showTrackInMenuBar: Bool,
        launchAtLogin: Bool,
        windowFrame: WindowFrame?
    ) {
        self.keepPlayingInBackground = keepPlayingInBackground
        self.notificationsEnabled = notificationsEnabled
        self.showTrackInMenuBar = showTrackInMenuBar
        self.launchAtLogin = launchAtLogin
        self.windowFrame = windowFrame
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        self.keepPlayingInBackground =
            try container.decodeIfPresent(Bool.self, forKey: .keepPlayingInBackground) ?? true
        self.notificationsEnabled =
            try container.decodeIfPresent(Bool.self, forKey: .notificationsEnabled) ?? true
        self.showTrackInMenuBar =
            try container.decodeIfPresent(Bool.self, forKey: .showTrackInMenuBar) ?? false
        self.launchAtLogin =
            try container.decodeIfPresent(Bool.self, forKey: .launchAtLogin) ?? false
        self.windowFrame =
            try container.decodeIfPresent(WindowFrame.self, forKey: .windowFrame)
    }
}

public struct SelectorConfig: Codable, Equatable, Sendable {
    public var schemaVersion: Int
    public var playerBar: [String]
    public var title: [String]
    public var byline: [String]
    public var artwork: [String]
    public var playPauseButton: [String]
    public var nextButton: [String]
    public var previousButton: [String]
    public var likeRenderer: [String]
    public var likeButton: [String]
    public var dislikeButton: [String]
    public var volumeButton: [String]
    public var volumeSlider: [String]

    public var isValid: Bool {
        schemaVersion == 1 &&
        !playerBar.isEmpty &&
        !title.isEmpty &&
        !byline.isEmpty &&
        !artwork.isEmpty &&
        !playPauseButton.isEmpty &&
        !nextButton.isEmpty &&
        !previousButton.isEmpty &&
        !likeRenderer.isEmpty &&
        !likeButton.isEmpty &&
        !dislikeButton.isEmpty &&
        !volumeButton.isEmpty &&
        !volumeSlider.isEmpty
    }

    public static let defaultConfig = SelectorConfig(
        schemaVersion: 1,
        playerBar: ["ytmusic-player-bar"],
        title: [
            "ytmusic-player-bar yt-formatted-string.title",
            "ytmusic-player-bar .content-info-wrapper .title",
            "ytmusic-player-bar .title",
        ],
        byline: [
            "ytmusic-player-bar yt-formatted-string.byline",
            "ytmusic-player-bar .content-info-wrapper .byline",
            "ytmusic-player-bar .byline",
        ],
        artwork: [
            "ytmusic-player-bar img.image",
            "ytmusic-player-bar .thumbnail img",
        ],
        playPauseButton: [
            "ytmusic-player-bar #play-pause-button button",
            "ytmusic-player-bar #play-pause-button",
        ],
        nextButton: [
            "ytmusic-player-bar .next-button button",
            "ytmusic-player-bar .next-button",
            "ytmusic-player-bar [aria-label=\"Next\"]",
            "ytmusic-player-bar [aria-label=\"Next song\"]",
        ],
        previousButton: [
            "ytmusic-player-bar .previous-button button",
            "ytmusic-player-bar .previous-button",
            "ytmusic-player-bar [aria-label=\"Previous\"]",
            "ytmusic-player-bar [aria-label=\"Previous song\"]",
        ],
        likeRenderer: [
            "ytmusic-player-bar ytmusic-like-button-renderer",
        ],
        likeButton: [
            "ytmusic-player-bar ytmusic-like-button-renderer #button-shape-like button",
            "ytmusic-player-bar ytmusic-like-button-renderer #like button",
            "ytmusic-player-bar ytmusic-like-button-renderer .like button",
            "ytmusic-player-bar ytmusic-like-button-renderer tp-yt-paper-icon-button.like",
            "ytmusic-player-bar ytmusic-like-button-renderer [aria-label=\"Like\"]",
        ],
        dislikeButton: [
            "ytmusic-player-bar ytmusic-like-button-renderer #button-shape-dislike button",
            "ytmusic-player-bar ytmusic-like-button-renderer #dislike button",
            "ytmusic-player-bar ytmusic-like-button-renderer .dislike button",
            "ytmusic-player-bar ytmusic-like-button-renderer tp-yt-paper-icon-button.dislike",
            "ytmusic-player-bar ytmusic-like-button-renderer [aria-label=\"Dislike\"]",
        ],
        volumeButton: [
            "ytmusic-player-bar .volume button",
            "ytmusic-player-bar .volume",
        ],
        volumeSlider: [
            "ytmusic-player-bar #volume-slider",
        ]
    )

    public init(
        schemaVersion: Int,
        playerBar: [String],
        title: [String],
        byline: [String],
        artwork: [String],
        playPauseButton: [String],
        nextButton: [String],
        previousButton: [String],
        likeRenderer: [String],
        likeButton: [String],
        dislikeButton: [String],
        volumeButton: [String],
        volumeSlider: [String]
    ) {
        self.schemaVersion = schemaVersion
        self.playerBar = playerBar
        self.title = title
        self.byline = byline
        self.artwork = artwork
        self.playPauseButton = playPauseButton
        self.nextButton = nextButton
        self.previousButton = previousButton
        self.likeRenderer = likeRenderer
        self.likeButton = likeButton
        self.dislikeButton = dislikeButton
        self.volumeButton = volumeButton
        self.volumeSlider = volumeSlider
    }
}

public struct CompatibilityBundle: Equatable, Sendable {
    public enum Source: String, Equatable, Sendable {
        case bundled
        case override
        case fallback
    }

    public var selectors: SelectorConfig
    public var css: String
    public var bridgeJS: String
    public var source: Source

    public init(
        selectors: SelectorConfig,
        css: String,
        bridgeJS: String,
        source: Source
    ) {
        self.selectors = selectors
        self.css = css
        self.bridgeJS = bridgeJS
        self.source = source
    }
}

public enum AppConstants {
    public static let ytMusicHost = "music.youtube.com"
    public static let ytMusicURL = URL(string: "https://music.youtube.com")!
    public static let googleAccountChooserURL = URL(
        string: "https://accounts.google.com/AccountChooser?service=youtube&uilel=3&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Faction_handle_signin%3Dtrue%26app%3Ddesktop%26next%3Dhttps%253A%252F%252Fmusic.youtube.com%252F"
    )!
    public static let appName = "YouTube Music"
    public static let bundleIdentifier = "com.ardianaufal.ytmusic"
    public static let repoOwner = "ardianaufal"
    public static let repoName = "YTMusic"
    public static let repoURL = URL(string: "https://github.com/ardianaufal/YTMusic")!
    public static let issuesURL = URL(string: "https://github.com/ardianaufal/YTMusic/issues")!
    public static let rawResourcesBaseURL = URL(
        string: "https://raw.githubusercontent.com/ardianaufal/YTMusic/main/Resources/"
    )!
    public static let latestReleaseAPIURL = URL(
        string: "https://api.github.com/repos/ardianaufal/YTMusic/releases/latest"
    )!
    public static let minWindowWidth: Double = 800
    public static let minWindowHeight: Double = 560
    public static let defaultWindowWidth: Double = 1200
    public static let defaultWindowHeight: Double = 800
}
