import Foundation

public final class SettingsStore {
    public let fileURL: URL
    private var currentSettings: AppSettings

    public static func defaultFileURL(fileManager: FileManager = .default) -> URL {
        let appSupport = fileManager.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        ).first ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support", isDirectory: true)

        return appSupport
            .appendingPathComponent(AppConstants.appName, isDirectory: true)
            .appendingPathComponent("settings.json", isDirectory: false)
    }

    public init(fileURL: URL = SettingsStore.defaultFileURL()) {
        self.fileURL = fileURL
        self.currentSettings = Self.load(from: fileURL)
    }

    public var settings: AppSettings {
        currentSettings
    }

    public func update(_ transform: (inout AppSettings) -> Void) {
        var next = currentSettings
        transform(&next)
        next = Self.sanitize(next)
        currentSettings = next
        persist(next)
    }

    public func updateWindowFrame(_ frame: WindowFrame) {
        update { settings in
            settings.windowFrame = frame
        }
    }

    private static func load(from url: URL) -> AppSettings {
        guard let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode(AppSettings.self, from: data) else {
            return .defaultSettings
        }
        return sanitize(decoded)
    }

    private static func sanitize(_ settings: AppSettings) -> AppSettings {
        var copy = settings
        if let frame = copy.windowFrame {
            let clampedWidth = frame.width.isFinite
                ? max(AppConstants.minWindowWidth, frame.width)
                : AppConstants.defaultWindowWidth
            let clampedHeight = frame.height.isFinite
                ? max(AppConstants.minWindowHeight, frame.height)
                : AppConstants.defaultWindowHeight
            let cleanX = (frame.x?.isFinite == true) ? frame.x : nil
            let cleanY = (frame.y?.isFinite == true) ? frame.y : nil
            copy.windowFrame = WindowFrame(
                x: cleanX,
                y: cleanY,
                width: clampedWidth,
                height: clampedHeight
            )
        }
        return copy
    }

    private func persist(_ settings: AppSettings) {
        let dir = fileURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(
            at: dir,
            withIntermediateDirectories: true
        )
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? encoder.encode(settings) {
            try? data.write(to: fileURL, options: .atomic)
        }
    }
}
