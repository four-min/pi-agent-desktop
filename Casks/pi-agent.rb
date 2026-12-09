cask "pi-agent" do
  arch arm: "aarch64", intel: "x64"

  version "1.0.3"
  sha256 arm:   "7a8823962287cb3ab4216480052551e6360ee913f4eeeb70dc23cf1aeb3801fa",
         intel: "22fb202fb5ff5a981d368af3b2a0bad1b4dd1eb1e7c68144e8ec55f9c505bdce"

  url "https://github.com/four-min/pi-agent-desktop/releases/download/v#{version}/Pi.Harness_#{version}_macOS_#{arch}.dmg"
  name "Pi Harness"
  desc "Local AI agent desktop app built on pi"
  homepage "https://github.com/four-min/pi-agent-desktop"

  livecheck do
    url :url
    strategy :github_latest
  end

  # The app upgrades itself from Settings with signed updater builds.
  auto_updates true
  # The app builds against macOS 11 (Tauri `minimumSystemVersion`), which is also
  # Homebrew's own floor, so a bare `depends_on :macos` is the whole requirement.
  depends_on :macos

  app "Pi Harness.app"

  # Sessions, models and credentials live in ~/.pi and are shared with the pi
  # CLI, so they are deliberately not part of zap.
  zap trash: [
    "~/Library/Application Support/com.fourmin.pi-harness",
    "~/Library/Caches/com.fourmin.pi-harness",
    "~/Library/Preferences/com.fourmin.pi-harness.plist",
    "~/Library/Saved Application State/com.fourmin.pi-harness.savedState",
    "~/Library/WebKit/com.fourmin.pi-harness",
  ]
end
