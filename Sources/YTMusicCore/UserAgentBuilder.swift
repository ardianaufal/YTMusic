import Foundation

public enum UserAgentBuilder {
    public static let defaultSafariPlistPath = "/Applications/Safari.app/Contents/Info.plist"
    public static let fallbackSafariVersion = "18.3"
    private static let safariWebKitToken = "Safari/605.1.15"

    public static func safariApplicationName(
        safariPlistPath: String = defaultSafariPlistPath
    ) -> String {
        let version: String
        if let data = try? Data(contentsOf: URL(fileURLWithPath: safariPlistPath)),
           let parsed = extractVersion(from: data) {
            version = parsed
        } else {
            version = fallbackSafariVersion
        }
        return "Version/\(version) \(safariWebKitToken)"
    }

    public static func safariUserAgent(
        safariPlistPath: String = defaultSafariPlistPath
    ) -> String {
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) \(safariApplicationName(safariPlistPath: safariPlistPath))"
    }

    public static func extractVersion(from plistData: Data) -> String? {
        guard let rawObject = try? PropertyListSerialization.propertyList(
            from: plistData,
            options: [],
            format: nil
        ),
        let dict = rawObject as? [String: Any],
        let version = dict["CFBundleShortVersionString"] as? String else {
            return nil
        }

        let trimmed = version.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty,
              trimmed.allSatisfy({ $0.isNumber || $0 == "." }) else {
            return nil
        }
        return trimmed
    }
}
