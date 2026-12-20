# Packages

A desktop package manager for Arch Linux. It uses only `pacman` and `yay`, follows your desktop theme, and works on Serpantinum as well as other Wayland setups (Hyprland, niri, Sway, GNOME, KDE Plasma and general Linux desktops).

## Install from the pacman repository

One command:

```bash
curl -fsSL https://github.com/Aero-cmd/serpantinum-packages/releases/latest/download/install.sh | sudo bash
```

Or add the repository by hand to `/etc/pacman.conf`:

```ini
[serpantinum]
SigLevel = Optional TrustAll
Server = https://github.com/Aero-cmd/serpantinum-packages/releases/latest/download
```

Then install:

```bash
sudo pacman -Syu serpantinum-packages
```

Start **Packages** from your app launcher.

## Theme support

- **Serpantinum:** reads its settings and colors files and keeps live sync.
- **Matugen:** reads Matugen JSON palettes from `~/.config/matugen`, `~/.local/share/matugen` and `~/.cache/matugen`.
- **Wallust and pywal:** reads `colors.json` from their config/cache folders.
- **KDE Plasma:** reads `kdeglobals` colors and font.
- **GTK desktops:** reads GTK settings or `gsettings` for theme mode and font.
- **Wallpaper:** reads Serpantinum cache, Omarchy, hyprpaper, hyprlock, niri, Sway and i3 configs.
- **Fallback:** without a supported theme source, the app uses its built-in palette and built-in presets.
- **Terminal handoff:** detects `$TERMINAL` first, then kitty, foot, alacritty, wezterm, konsole, GNOME Terminal, kgx, xfce4-terminal and xterm.

## Repository files for a GitHub release

Upload these files from `release/repo/github/` as release assets:

- `serpantinum.db`
- `serpantinum.files`
- `serpantinum-packages-0.1.0-1-x86_64.pkg.tar.zst`
- `install.sh`

## Build from source

```bash
npm install
npm run build
REBUILD=1 npm run pacman
```

The package and repository files are written to `release/`.
