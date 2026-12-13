import Foundation

public enum CompatibilityError: Error, LocalizedError, Equatable {
    case invalidSelectors
    case invalidStylesheet
    case invalidBridgeScript
    case payloadTooLarge
    case httpError(statusCode: Int, resource: String)

    public var errorDescription: String? {
        switch self {
        case .invalidSelectors:
            return "Downloaded selector configuration failed schema validation."
        case .invalidStylesheet:
            return "Downloaded stylesheet is empty or invalid UTF-8."
        case .invalidBridgeScript:
            return "Downloaded compatibility bridge script is invalid."
        case .payloadTooLarge:
            return "Downloaded compatibility resource exceeds size limit."
        case let .httpError(statusCode, resource):
            return "Failed to download \(resource) (HTTP \(statusCode))."
        }
    }
}

public final class CompatibilityConfigManager {
    public typealias ResourceURLProvider = (String) -> URL?

    public static let maxPayloadBytes = 256 * 1024
    private static let selectorsFilename = "selectors.json"
    private static let cssFilename = "macos.css"
    private static let bridgeJSFilename = "bridge.js"

    public let overridesDirectory: URL
    private let bundledResourceURL: ResourceURLProvider
    private let fileManager: FileManager

    public static func defaultOverridesDirectory(
        fileManager: FileManager = .default
    ) -> URL {
        let appSupport = fileManager.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        ).first ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support", isDirectory: true)

        return appSupport
            .appendingPathComponent(AppConstants.appName, isDirectory: true)
            .appendingPathComponent("CompatibilityOverrides", isDirectory: true)
    }

    public init(
        overridesDirectory: URL = CompatibilityConfigManager.defaultOverridesDirectory(),
        bundledResourceURL: @escaping ResourceURLProvider = { _ in nil },
        fileManager: FileManager = .default
    ) {
        self.overridesDirectory = overridesDirectory
        self.bundledResourceURL = bundledResourceURL
        self.fileManager = fileManager
    }

    public var hasOverrides: Bool {
        fileManager.fileExists(
            atPath: overridesDirectory.appendingPathComponent(Self.selectorsFilename).path
        ) &&
        fileManager.fileExists(
            atPath: overridesDirectory.appendingPathComponent(Self.cssFilename).path
        ) &&
        fileManager.fileExists(
            atPath: overridesDirectory.appendingPathComponent(Self.bridgeJSFilename).path
        )
    }

    public func loadBundle() -> CompatibilityBundle {
        if let overrideBundle = loadFromDirectory(
            selectorsURL: overridesDirectory.appendingPathComponent(Self.selectorsFilename),
            cssURL: overridesDirectory.appendingPathComponent(Self.cssFilename),
            bridgeURL: overridesDirectory.appendingPathComponent(Self.bridgeJSFilename),
            source: .override
        ) {
            return overrideBundle
        }

        if let selectorsURL = bundledResourceURL(Self.selectorsFilename),
           let cssURL = bundledResourceURL(Self.cssFilename),
           let bridgeURL = bundledResourceURL(Self.bridgeJSFilename),
           let bundled = loadFromDirectory(
               selectorsURL: selectorsURL,
               cssURL: cssURL,
               bridgeURL: bridgeURL,
               source: .bundled
           ) {
            return bundled
        }

        return CompatibilityBundle(
            selectors: .defaultConfig,
            css: "html, body { background-color: #030303 !important; }",
            bridgeJS: "",
            source: .fallback
        )
    }

    @discardableResult
    public func applyDownloadedUpdate(
        selectorsData: Data,
        cssData: Data,
        bridgeJSData: Data
    ) throws -> CompatibilityBundle {
        guard selectorsData.count <= Self.maxPayloadBytes,
              cssData.count <= Self.maxPayloadBytes,
              bridgeJSData.count <= Self.maxPayloadBytes else {
            throw CompatibilityError.payloadTooLarge
        }

        let selectors: SelectorConfig
        do {
            selectors = try JSONDecoder().decode(SelectorConfig.self, from: selectorsData)
        } catch {
            throw CompatibilityError.invalidSelectors
        }
        guard selectors.isValid else {
            throw CompatibilityError.invalidSelectors
        }

        guard let css = String(data: cssData, encoding: .utf8),
              !css.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            throw CompatibilityError.invalidStylesheet
        }

        guard let bridgeJS = String(data: bridgeJSData, encoding: .utf8),
              !bridgeJS.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              bridgeJS.contains("__ytMusicInitBridge") else {
            throw CompatibilityError.invalidBridgeScript
        }

        try fileManager.createDirectory(
            at: overridesDirectory,
            withIntermediateDirectories: true
        )

        try selectorsData.write(
            to: overridesDirectory.appendingPathComponent(Self.selectorsFilename),
            options: .atomic
        )
        try cssData.write(
            to: overridesDirectory.appendingPathComponent(Self.cssFilename),
            options: .atomic
        )
        try bridgeJSData.write(
            to: overridesDirectory.appendingPathComponent(Self.bridgeJSFilename),
            options: .atomic
        )

        return CompatibilityBundle(
            selectors: selectors,
            css: css,
            bridgeJS: bridgeJS,
            source: .override
        )
    }

    public func syncFromRemote(
        baseURL: URL = AppConstants.rawResourcesBaseURL,
        session: URLSession = .shared
    ) async throws -> CompatibilityBundle {
        async let selectorsData = downloadResource(
            named: Self.selectorsFilename,
            baseURL: baseURL,
            session: session
        )
        async let cssData = downloadResource(
            named: Self.cssFilename,
            baseURL: baseURL,
            session: session
        )
        async let bridgeData = downloadResource(
            named: Self.bridgeJSFilename,
            baseURL: baseURL,
            session: session
        )

        return try applyDownloadedUpdate(
            selectorsData: await selectorsData,
            cssData: await cssData,
            bridgeJSData: await bridgeData
        )
    }

    public func resetOverrides() throws {
        for filename in [Self.selectorsFilename, Self.cssFilename, Self.bridgeJSFilename] {
            let url = overridesDirectory.appendingPathComponent(filename)
            if fileManager.fileExists(atPath: url.path) {
                try fileManager.removeItem(at: url)
            }
        }
    }

    private func loadFromDirectory(
        selectorsURL: URL,
        cssURL: URL,
        bridgeURL: URL,
        source: CompatibilityBundle.Source
    ) -> CompatibilityBundle? {
        guard let selectorsData = try? Data(contentsOf: selectorsURL),
              let cssData = try? Data(contentsOf: cssURL),
              let bridgeData = try? Data(contentsOf: bridgeURL),
              selectorsData.count <= Self.maxPayloadBytes,
              cssData.count <= Self.maxPayloadBytes,
              bridgeData.count <= Self.maxPayloadBytes,
              let selectors = try? JSONDecoder().decode(SelectorConfig.self, from: selectorsData),
              selectors.isValid,
              let css = String(data: cssData, encoding: .utf8),
              !css.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let bridgeJS = String(data: bridgeData, encoding: .utf8),
              bridgeJS.contains("__ytMusicInitBridge") else {
            return nil
        }

        return CompatibilityBundle(
            selectors: selectors,
            css: css,
            bridgeJS: bridgeJS,
            source: source
        )
    }

    private func downloadResource(
        named filename: String,
        baseURL: URL,
        session: URLSession
    ) async throws -> Data {
        let url = baseURL.appendingPathComponent(filename, isDirectory: false)
        var request = URLRequest(
            url: url,
            cachePolicy: .reloadIgnoringLocalCacheData,
            timeoutInterval: 15
        )
        request.setValue("YouTubeMusic-macOS", forHTTPHeaderField: "User-Agent")

        let (data, response) = try await session.data(for: request)
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw CompatibilityError.httpError(statusCode: http.statusCode, resource: filename)
        }
        return data
    }
}
