import XCTest
@testable import YTMusicCore

final class AppUpdateCheckerTests: XCTestCase {
    func testSemanticVersionParsingAndComparison() {
        XCTAssertEqual(SemanticVersion("1.0.0"), SemanticVersion(major: 1, minor: 0, patch: 0))
        XCTAssertEqual(SemanticVersion("v2.3.4"), SemanticVersion(major: 2, minor: 3, patch: 4))
        XCTAssertEqual(SemanticVersion("v1.2-beta.1"), SemanticVersion(major: 1, minor: 2, patch: 0))
        XCTAssertNil(SemanticVersion("invalid"))

        XCTAssertLessThan(SemanticVersion("1.0.0")!, SemanticVersion("1.0.1")!)
        XCTAssertLessThan(SemanticVersion("1.0.9")!, SemanticVersion("1.1.0")!)
        XCTAssertLessThan(SemanticVersion("1.9.9")!, SemanticVersion("2.0.0")!)
    }

    func testParsesNewerAndCurrentReleaseResponses() throws {
        let current = SemanticVersion("1.0.0")!

        let newerPayload = Data("""
        {
          "tag_name": "v1.1.0",
          "html_url": "https://github.com/ardianaufal/YTMusic/releases/tag/v1.1.0",
          "body": "Selector compatibility update",
          "draft": false,
          "prerelease": false
        }
        """.utf8)

        let newerResult = try AppUpdateChecker.parseReleaseResponse(
            data: newerPayload,
            current: current
        )
        XCTAssertEqual(
            newerResult,
            .updateAvailable(
                version: SemanticVersion(major: 1, minor: 1, patch: 0),
                releaseURL: URL(string: "https://github.com/ardianaufal/YTMusic/releases/tag/v1.1.0")!,
                notes: "Selector compatibility update"
            )
        )

        let samePayload = Data("""
        {
          "tag_name": "v1.0.0",
          "html_url": "https://github.com/ardianaufal/YTMusic/releases/tag/v1.0.0",
          "body": "Initial release",
          "draft": false,
          "prerelease": false
        }
        """.utf8)

        let sameResult = try AppUpdateChecker.parseReleaseResponse(
            data: samePayload,
            current: current
        )
        XCTAssertEqual(sameResult, .upToDate(current: current))
    }
}
