import Foundation

public struct SemanticVersion: Comparable, Equatable, Sendable, CustomStringConvertible {
    public let major: Int
    public let minor: Int
    public let patch: Int

    public var description: String {
        "\(major).\(minor).\(patch)"
    }

    public init(major: Int, minor: Int, patch: Int) {
        self.major = major
        self.minor = minor
        self.patch = patch
    }

    public init?(_ rawString: String) {
        var cleaned = rawString.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("v") || cleaned.hasPrefix("V") {
            cleaned.removeFirst()
        }
        if let dashIndex = cleaned.firstIndex(of: "-") {
            cleaned = String(cleaned[..<dashIndex])
        }
        if let plusIndex = cleaned.firstIndex(of: "+") {
            cleaned = String(cleaned[..<plusIndex])
        }

        let parts = cleaned.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 2 || parts.count == 3 else {
            return nil
        }

        guard let major = Int(parts[0]),
              let minor = Int(parts[1]),
              let patch = parts.count == 3 ? Int(parts[2]) : 0,
              major >= 0, minor >= 0, patch >= 0 else {
            return nil
        }

        self.major = major
        self.minor = minor
        self.patch = patch
    }

    public static func < (lhs: SemanticVersion, rhs: SemanticVersion) -> Bool {
        if lhs.major != rhs.major { return lhs.major < rhs.major }
        if lhs.minor != rhs.minor { return lhs.minor < rhs.minor }
        return lhs.patch < rhs.patch
    }
}

public enum UpdateCheckResult: Equatable, Sendable {
    case upToDate(current: SemanticVersion)
    case updateAvailable(version: SemanticVersion, releaseURL: URL, notes: String)
    case noReleasesYet
}

public enum UpdateCheckError: Error, LocalizedError, Equatable {
    case invalidCurrentVersion
    case invalidResponse(statusCode: Int)
    case invalidReleasePayload

    public var errorDescription: String? {
        switch self {
        case .invalidCurrentVersion:
            return "Current application version is not a valid semantic version."
        case let .invalidResponse(statusCode):
            return "GitHub Releases returned HTTP \(statusCode)."
        case .invalidReleasePayload:
            return "Could not parse latest GitHub Release details."
        }
    }
}

private struct GitHubLatestRelease: Decodable {
    let tagName: String
    let htmlUrl: String
    let body: String?
    let draft: Bool?
    let prerelease: Bool?

    enum CodingKeys: String, CodingKey {
        case tagName = "tag_name"
        case htmlUrl = "html_url"
        case body
        case draft
        case prerelease
    }
}

public enum AppUpdateChecker {
    public static func checkLatestRelease(
        currentVersion: String,
        apiURL: URL = AppConstants.latestReleaseAPIURL,
        session: URLSession = .shared
    ) async throws -> UpdateCheckResult {
        guard let current = SemanticVersion(currentVersion) else {
            throw UpdateCheckError.invalidCurrentVersion
        }

        var request = URLRequest(
            url: apiURL,
            cachePolicy: .reloadIgnoringLocalCacheData,
            timeoutInterval: 15
        )
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        request.setValue("YouTubeMusic-macOS", forHTTPHeaderField: "User-Agent")

        let (data, response) = try await session.data(for: request)
        if let http = response as? HTTPURLResponse {
            if http.statusCode == 404 {
                return .noReleasesYet
            }
            guard (200...299).contains(http.statusCode) else {
                throw UpdateCheckError.invalidResponse(statusCode: http.statusCode)
            }
        }

        return try parseReleaseResponse(data: data, current: current)
    }

    public static func parseReleaseResponse(
        data: Data,
        current: SemanticVersion
    ) throws -> UpdateCheckResult {
        guard let release = try? JSONDecoder().decode(GitHubLatestRelease.self, from: data),
              let latest = SemanticVersion(release.tagName),
              let releaseURL = URL(string: release.htmlUrl) else {
            throw UpdateCheckError.invalidReleasePayload
        }

        if release.draft == true || release.prerelease == true {
            return .upToDate(current: current)
        }

        if latest > current {
            return .updateAvailable(
                version: latest,
                releaseURL: releaseURL,
                notes: release.body ?? ""
            )
        }
        return .upToDate(current: current)
    }
}
