cask "pi-agent" do
  arch arm: "aarch64", intel: "x64"

  version "1.0.6"
  sha256 arm:   "d86aba94f8dba6fc90a494552ca2df0873c71cde4f36a28a805b0ef0743fa5c2",
         intel: "3134f257d75dc2356122bc808a2348a5c4cc3c7416b1b141faa4ac2aa7ea1f2f"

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
