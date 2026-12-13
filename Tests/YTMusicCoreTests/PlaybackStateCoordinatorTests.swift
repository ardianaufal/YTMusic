import XCTest
@testable import YTMusicCore

final class PlaybackStateCoordinatorTests: XCTestCase {
    private func makeTrack(
        title: String = "Midnight City",
        artist: String = "M83",
        isPlaying: Bool = true,
        hasTrack: Bool = true
    ) -> TrackInfo {
        TrackInfo(
            title: title,
            artist: artist,
            album: "Hurry Up, We're Dreaming",
            artworkUrl: "https://lh3.googleusercontent.com/art=w512-h512-l90-rj",
            url: "https://music.youtube.com/watch?v=123",
            durationSeconds: 243,
            currentTimeSeconds: 10,
            isPlaying: isPlaying,
            isMuted: false,
            likeStatus: .indifferent,
            hasTrack: hasTrack
        )
    }

    func testWindowAndMenuBarTitleFormatting() {
        XCTAssertEqual(
            PlaybackStateCoordinator.windowTitle(for: .empty),
            "YouTube Music"
        )
        XCTAssertEqual(
            PlaybackStateCoordinator.windowTitle(for: makeTrack()),
            "Midnight City — M83 · YouTube Music"
        )
        XCTAssertEqual(
            PlaybackStateCoordinator.windowTitle(for: makeTrack(artist: "")),
            "Midnight City · YouTube Music"
        )

        XCTAssertEqual(
            PlaybackStateCoordinator.menuBarTitle(for: makeTrack(), showTrack: false),
            ""
        )
        XCTAssertEqual(
            PlaybackStateCoordinator.menuBarTitle(
                for: makeTrack(isPlaying: false),
                showTrack: true
            ),
            ""
        )
        XCTAssertEqual(
            PlaybackStateCoordinator.menuBarTitle(for: makeTrack(), showTrack: true),
            "Midnight City — M83"
        )
        XCTAssertEqual(
            PlaybackStateCoordinator.menuBarTitle(
                for: makeTrack(title: String(repeating: "A", count: 40), artist: ""),
                showTrack: true,
                maxLength: 10
            ),
            "AAAAAAAAA…"
        )
    }

    func testDeduplicatesPauseResumeAndNotifiesOnNewTrack() {
        let coordinator = PlaybackStateCoordinator()

        XCTAssertTrue(coordinator.update(with: makeTrack()))
        XCTAssertFalse(coordinator.update(with: makeTrack(isPlaying: false)))
        XCTAssertFalse(coordinator.update(with: makeTrack(isPlaying: true)))
        XCTAssertTrue(coordinator.update(with: makeTrack(title: "Genesis", artist: "Justice")))
    }

    func testWaitsUntilPlayingAndResetsWhenCleared() {
        let coordinator = PlaybackStateCoordinator()

        XCTAssertFalse(coordinator.update(with: makeTrack(isPlaying: false)))
        XCTAssertTrue(coordinator.update(with: makeTrack(isPlaying: true)))

        XCTAssertFalse(coordinator.update(with: .empty))
        XCTAssertTrue(coordinator.update(with: makeTrack(isPlaying: true)))
    }
}
