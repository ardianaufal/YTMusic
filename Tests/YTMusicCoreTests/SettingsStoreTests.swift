import XCTest
@testable import YTMusicCore

final class SettingsStoreTests: XCTestCase {
    private var tempDir: URL!

    override func setUpWithError() throws {
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("ytmusic-settings-\(UUID().uuidString)", isDirectory: true)
    }

    override func tearDownWithError() throws {
        if let tempDir {
            try? FileManager.default.removeItem(at: tempDir)
        }
    }

    func testDefaultsWhenFileMissing() {
        let store = SettingsStore(
            fileURL: tempDir.appendingPathComponent("nested/settings.json")
        )
        XCTAssertEqual(store.settings, .defaultSettings)
    }

    func testPersistsAndClampsWindowFrameAcrossReloads() {
        let fileURL = tempDir.appendingPathComponent("nested/settings.json")
        let store = SettingsStore(fileURL: fileURL)

        store.update { settings in
            settings.keepPlayingInBackground = false
            settings.showTrackInMenuBar = true
            settings.launchAtLogin = true
            settings.windowFrame = WindowFrame(x: 100, y: 80, width: 300, height: 200)
        }

        let reloaded = SettingsStore(fileURL: fileURL)
        XCTAssertFalse(reloaded.settings.keepPlayingInBackground)
        XCTAssertTrue(reloaded.settings.showTrackInMenuBar)
        XCTAssertTrue(reloaded.settings.launchAtLogin)
        XCTAssertEqual(
            reloaded.settings.windowFrame,
            WindowFrame(x: 100, y: 80, width: 800, height: 560)
        )
    }

    func testRecoversGracefullyFromCorruptedJSON() throws {
        let fileURL = tempDir.appendingPathComponent("settings.json")
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        try Data("{ bad json".utf8).write(to: fileURL)

        let store = SettingsStore(fileURL: fileURL)
        XCTAssertEqual(store.settings, .defaultSettings)
    }
}
