import AppKit
import Foundation
import YTMusicCore

enum AppResources {
    static func resourceURL(named filename: String) -> URL? {
        var candidates: [URL] = []

        if let mainResources = Bundle.main.resourceURL {
            candidates.append(mainResources.appendingPathComponent(filename, isDirectory: false))
            candidates.append(
                mainResources
                    .appendingPathComponent("Resources", isDirectory: true)
                    .appendingPathComponent(filename, isDirectory: false)
            )
        }

        let cwd = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
        candidates.append(
            cwd.appendingPathComponent("Resources", isDirectory: true)
                .appendingPathComponent(filename, isDirectory: false)
        )
        candidates.append(
            cwd.appendingPathComponent("assets", isDirectory: true)
                .appendingPathComponent(filename, isDirectory: false)
        )

        return candidates.first { FileManager.default.fileExists(atPath: $0.path) }
    }

    static func trayTemplateImage() -> NSImage? {
        if let url1x = resourceURL(named: "trayTemplate.png"),
           let image = NSImage(contentsOf: url1x) {
            if let url2x = resourceURL(named: "trayTemplate@2x.png"),
               let rep2x = NSImageRep(contentsOf: url2x) {
                rep2x.size = NSSize(width: 18, height: 18)
                image.addRepresentation(rep2x)
            }
            image.size = NSSize(width: 18, height: 18)
            image.isTemplate = true
            return image
        }

        if let symbol = NSImage(
            systemSymbolName: "play.circle",
            accessibilityDescription: AppConstants.appName
        ) {
            symbol.isTemplate = true
            return symbol
        }

        return nil
    }

    static func appIconImage() -> NSImage? {
        if let icnsURL = resourceURL(named: "AppIcon.icns"),
           let image = NSImage(contentsOf: icnsURL) {
            return image
        }
        if let pngURL = resourceURL(named: "icon.png"),
           let image = NSImage(contentsOf: pngURL) {
            return image
        }
        return nil
    }
}
