# NBFC Fan & Temp Monitor (GNOME Shell Extension)

A lightweight GNOME Shell extension (45–51) for Fedora and other Linux distributions using **NBFC-Linux** (`nbfc`). Displays CPU/GPU fan speeds (calculated RPM & %) and temperature in the top bar with a clean dropdown menu and live preferences.

## Features
- **Top bar readout:** Temperature and labeled `CPU` / `GPU` fan speeds
- **Dropdown menu:** Per-fan RPM, percentage, auto status, and quick **Auto / Max (100%)** controls
- **Preferences window:** Show/hide temperature, individual fans, RPM, percentage, and fan controls
- **Calibration:** Configurable max RPM for CPU & GPU fans and polling interval
- **Bundled SVG icons:** Works cleanly on default Fedora Adwaita themes

## Preview
![NBFC Monitor GNOME Shell extension preview](docs/nbfc-monitor-preview.png)

*Illustrative preview with sample readings; actual styling may vary by GNOME Shell theme.*

## Prerequisites
- GNOME Shell 45–51
- [NBFC-Linux](https://github.com/nbfc-linux/nbfc-linux) installed and configured with a profile for your laptop
- The `nbfc` command available to your GNOME session and the `nbfc_service` service running:
  ```bash
  sudo systemctl enable --now nbfc_service
  ```
- For manual installation, the `gnome-extensions` and `glib-compile-schemas` commands

## Installation
```bash
gnome-extensions install --force nbfc-monitor@local.zip
glib-compile-schemas ~/.local/share/gnome-shell/extensions/nbfc-monitor@local/schemas/
gnome-extensions enable nbfc-monitor@local
```

*(On Wayland, log out and log back in once so GNOME Shell detects the extension.)*

## AI Disclosure
This extension is AI-generated using Google Gemini and GitHub Copilot.

## Website
https://srikanthpulikanti.github.io/nbfc-monitor-gnome/

## License
MIT
