import XCTest
@testable import YTMusicCore

final class NavigationPolicyTests: XCTestCase {
    func testYouTubeMusicURLs() {
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://music.youtube.com")!),
            .ytmusic
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://music.youtube.com/watch?v=abc123")!),
            .ytmusic
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://MUSIC.YOUTUBE.COM/library")!),
            .ytmusic
        )
    }

    func testGlobalAndRegionalGoogleAuthHosts() {
        let authURLs = [
            "https://accounts.google.com/v3/signin/identifier?continue=https%3A%2F%2Fmusic.youtube.com",
            "https://accounts.youtube.com/accounts/SetSID",
            "https://myaccount.google.com/",
            "https://consent.google.com/",
            "https://consent.youtube.com/m",
            "https://gds.google.com/",
            "https://signin.google.com/",
            "https://ogs.google.com/",
            "https://accounts.google.co.id/ServiceLogin",
            "https://accounts.google.co.jp/",
            "https://accounts.google.de/",
            "https://consent.google.co.uk/",
            "https://www.youtube.com/signin?app=desktop",
            "https://www.youtube.com/logout",
            "https://www.youtube.com/channel_switcher",
            "https://www.youtube.com/oops",
            "https://m.youtube.com/select_site",
            "https://youtube.com/account",
        ]

        for raw in authURLs {
            let url = URL(string: raw)!
            XCTAssertEqual(NavigationPolicy.classify(url), .auth, "Expected .auth for \(raw)")
        }
    }

    func testExternalAndBlockedURLs() {
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://www.youtube.com/watch?v=dQw4w9WgXcQ")!),
            .external
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://github.com/ardianaufal/YTMusic")!),
            .external
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "https://accounts.google.com.evil.example/")!),
            .external
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "javascript:alert(1)")!),
            .blocked
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "file:///etc/passwd")!),
            .blocked
        )
        XCTAssertEqual(
            NavigationPolicy.classify(URL(string: "data:text/html,hello")!),
            .blocked
        )
    }
}
