import XCTest
@testable import YTMusicCore

final class UserAgentBuilderTests: XCTestCase {
    func testExtractsSafariShortVersionFromPlistData() throws {
        let plist: [String: Any] = [
            "CFBundleIdentifier": "com.apple.Safari",
            "CFBundleShortVersionString": "18.4",
        ]
        let data = try PropertyListSerialization.data(
            fromPropertyList: plist,
            format: .xml,
            options: 0
        )

        XCTAssertEqual(UserAgentBuilder.extractVersion(from: data), "18.4")
    }

    func testBuildsApplicationNameFromCustomPlistFile() throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("ytmusic-ua-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let plistURL = tempDir.appendingPathComponent("Info.plist")
        let plist: [String: Any] = ["CFBundleShortVersionString": "19.1.2"]
        let data = try PropertyListSerialization.data(
            fromPropertyList: plist,
            format: .xml,
            options: 0
        )
        try data.write(to: plistURL)

        XCTAssertEqual(
            UserAgentBuilder.safariApplicationName(safariPlistPath: plistURL.path),
            "Version/19.1.2 Safari/605.1.15"
        )
        XCTAssertEqual(
            UserAgentBuilder.safariUserAgent(safariPlistPath: plistURL.path),
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1.2 Safari/605.1.15"
        )
    }

    func testFallsBackCleanlyWhenPlistMissingOrInvalid() {
        XCTAssertEqual(
            UserAgentBuilder.safariApplicationName(safariPlistPath: "/nonexistent/Info.plist"),
            "Version/\(UserAgentBuilder.fallbackSafariVersion) Safari/605.1.15"
        )
        XCTAssertEqual(
            UserAgentBuilder.safariUserAgent(safariPlistPath: "/nonexistent/Info.plist"),
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/\(UserAgentBuilder.fallbackSafariVersion) Safari/605.1.15"
        )

        XCTAssertNil(UserAgentBuilder.extractVersion(from: Data("not a plist".utf8)))
    }

    func testPasskeyFallbackScriptTargetsGoogleAuth() {
        let script = AuthScripts.passkeyFallbackScript
        XCTAssertTrue(script.contains("accounts\\.google\\."))
        XCTAssertTrue(script.contains("PublicKeyCredential"))
        XCTAssertTrue(script.contains("NotAllowedError"))
    }
}
