import XCTest
@testable import YTMusicCore

final class CompatibilityConfigManagerTests: XCTestCase {
    private var tempDir: URL!
    private var bundledDir: URL!
    private var overridesDir: URL!

    override func setUpWithError() throws {
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("ytmusic-compat-\(UUID().uuidString)", isDirectory: true)
        bundledDir = tempDir.appendingPathComponent("bundled", isDirectory: true)
        overridesDir = tempDir.appendingPathComponent("overrides", isDirectory: true)
        try FileManager.default.createDirectory(at: bundledDir, withIntermediateDirectories: true)

        let selectorsData = try JSONEncoder().encode(SelectorConfig.defaultConfig)
        try selectorsData.write(to: bundledDir.appendingPathComponent("selectors.json"))
        try Data("html { background: #030303; }".utf8)
            .write(to: bundledDir.appendingPathComponent("macos.css"))
        try Data("window.__ytMusicInitBridge = function() {};".utf8)
            .write(to: bundledDir.appendingPathComponent("bridge.js"))
    }

    override func tearDownWithError() throws {
        if let tempDir {
            try? FileManager.default.removeItem(at: tempDir)
        }
    }

    func testLoadsBundledThenOverridesAndResetsCleanly() throws {
        let manager = CompatibilityConfigManager(
            overridesDirectory: overridesDir,
            bundledResourceURL: { [bundledDir] name in
                bundledDir?.appendingPathComponent(name)
            }
        )

        let initial = manager.loadBundle()
        XCTAssertEqual(initial.source, .bundled)
        XCTAssertFalse(manager.hasOverrides)

        var customSelectors = SelectorConfig.defaultConfig
        customSelectors.title = [".custom-title"]
        let customSelectorsData = try JSONEncoder().encode(customSelectors)
        let customCSS = Data("body { background: #000000; }".utf8)
        let customJS = Data("window.__ytMusicInitBridge = function(cfg) { return cfg; };".utf8)

        let updated = try manager.applyDownloadedUpdate(
            selectorsData: customSelectorsData,
            cssData: customCSS,
            bridgeJSData: customJS
        )
        XCTAssertEqual(updated.source, .override)
        XCTAssertTrue(manager.hasOverrides)
        XCTAssertEqual(manager.loadBundle().selectors.title, [".custom-title"])

        try manager.resetOverrides()
        XCTAssertFalse(manager.hasOverrides)
        XCTAssertEqual(manager.loadBundle().source, .bundled)
    }

    func testRejectsInvalidUpdatesWithoutOverwritingExistingFiles() throws {
        let manager = CompatibilityConfigManager(
            overridesDirectory: overridesDir,
            bundledResourceURL: { [bundledDir] name in
                bundledDir?.appendingPathComponent(name)
            }
        )

        let validSelectors = try JSONEncoder().encode(SelectorConfig.defaultConfig)
        let validCSS = Data("html { background: #030303; }".utf8)
        let validJS = Data("window.__ytMusicInitBridge = function() {};".utf8)

        XCTAssertThrowsError(
            try manager.applyDownloadedUpdate(
                selectorsData: Data("{}".utf8),
                cssData: validCSS,
                bridgeJSData: validJS
            )
        ) { error in
            XCTAssertEqual(error as? CompatibilityError, .invalidSelectors)
        }

        XCTAssertThrowsError(
            try manager.applyDownloadedUpdate(
                selectorsData: validSelectors,
                cssData: Data("   ".utf8),
                bridgeJSData: validJS
            )
        ) { error in
            XCTAssertEqual(error as? CompatibilityError, .invalidStylesheet)
        }

        XCTAssertThrowsError(
            try manager.applyDownloadedUpdate(
                selectorsData: validSelectors,
                cssData: validCSS,
                bridgeJSData: Data("console.log('missing entry')".utf8)
            )
        ) { error in
            XCTAssertEqual(error as? CompatibilityError, .invalidBridgeScript)
        }

        XCTAssertFalse(manager.hasOverrides)
    }
}
