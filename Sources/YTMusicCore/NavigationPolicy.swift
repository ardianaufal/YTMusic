import Foundation

public enum NavigationDisposition: Equatable, Sendable {
    case ytmusic
    case auth
    case external
    case blocked
}

public enum NavigationPolicy {
    private static let exactAuthHosts: Set<String> = [
        "accounts.google.com",
        "accounts.youtube.com",
        "myaccount.google.com",
        "consent.google.com",
        "consent.youtube.com",
        "gds.google.com",
        "signin.google.com",
        "ogs.google.com",
    ]

    private static let youtubeHosts: Set<String> = [
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
    ]

    private static let youtubeAuthPathPrefixes: [String] = [
        "/signin",
        "/logout",
        "/channel_switcher",
        "/oops",
        "/select_site",
        "/account",
        "/signup",
        "/create_channel",
    ]

    private static let regionalGoogleAuthRegex = try! NSRegularExpression(
        pattern: #"^(accounts|consent)\.google\.[a-z]{2,3}(\.[a-z]{2})?$"#,
        options: [.caseInsensitive]
    )

    public static func classify(_ url: URL) -> NavigationDisposition {
        guard let scheme = url.scheme?.lowercased(),
              scheme == "https" || scheme == "http" else {
            return .blocked
        }

        guard let host = url.host?.lowercased(), !host.isEmpty else {
            return .blocked
        }

        if host == AppConstants.ytMusicHost {
            return .ytmusic
        }

        if exactAuthHosts.contains(host) || isRegionalGoogleAuthHost(host) {
            return .auth
        }

        if youtubeHosts.contains(host) {
            let path = url.path.lowercased()
            if youtubeAuthPathPrefixes.contains(where: { prefix in
                path == prefix || path.hasPrefix("\(prefix)/")
            }) {
                return .auth
            }
        }

        return .external
    }

    private static func isRegionalGoogleAuthHost(_ host: String) -> Bool {
        let range = NSRange(location: 0, length: host.utf16.count)
        return regionalGoogleAuthRegex.firstMatch(in: host, options: [], range: range) != nil
    }
}
