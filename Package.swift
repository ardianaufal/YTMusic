// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "YouTubeMusic",
    platforms: [
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "YTMusicCore",
            targets: ["YTMusicCore"]
        ),
        .executable(
            name: "YouTubeMusic",
            targets: ["YouTubeMusic"]
        ),
    ],
    targets: [
        .target(
            name: "YTMusicCore",
            path: "Sources/YTMusicCore"
        ),
        .executableTarget(
            name: "YouTubeMusic",
            dependencies: ["YTMusicCore"],
            path: "Sources/YouTubeMusic",
            linkerSettings: [
                .linkedFramework("AppKit"),
                .linkedFramework("WebKit"),
                .linkedFramework("UserNotifications"),
                .linkedFramework("ServiceManagement"),
            ]
        ),
        .testTarget(
            name: "YTMusicCoreTests",
            dependencies: ["YTMusicCore"],
            path: "Tests/YTMusicCoreTests"
        ),
    ]
)
