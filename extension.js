import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const NbfcIndicator = GObject.registerClass(
class NbfcIndicator extends PanelMenu.Button {
    _init(extension) {
        super._init(0.0, 'NBFC Monitor');

        this._ext = extension;
        this._settings = extension.getSettings();
        this._tempIconFile = Gio.icon_new_for_string(`${extension.path}/icons/temp-symbolic.svg`);
        this._fanIconFile = Gio.icon_new_for_string(`${extension.path}/icons/fan-symbolic.svg`);

        const box = new St.BoxLayout({
            style_class: 'panel-status-indicators-box nbfc-monitor-indicator',
        });

        this._tempIcon = new St.Icon({
            gicon: this._tempIconFile,
            icon_size: 14,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-temp-icon',
        });
        this._tempLabel = new St.Label({
            text: '--°C',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-temp-label',
        });

        this._fanIcon = new St.Icon({
            gicon: this._fanIconFile,
            icon_size: 14,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-icon',
        });
        this._fanReadoutBox = new St.BoxLayout({
            style_class: 'nbfc-monitor-fan-label',
        });
        this._cpuFanName = new St.Label({
            text: 'CPU:',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-name-cpu',
        });
        this._cpuFanReading = new St.Label({
            text: '--',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-reading',
        });
        this._fanSeparator = new St.Label({
            text: '|',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-separator',
        });
        this._gpuFanName = new St.Label({
            text: 'GPU:',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-name-gpu',
        });
        this._gpuFanReading = new St.Label({
            text: '--',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-reading',
        });
        this._fanStatusLabel = new St.Label({
            text: 'NBFC off',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-status',
        });
        this._fanStatusLabel.visible = false;

        this._fanReadoutBox.add_child(this._cpuFanName);
        this._fanReadoutBox.add_child(this._cpuFanReading);
        this._fanReadoutBox.add_child(this._fanSeparator);
        this._fanReadoutBox.add_child(this._gpuFanName);
        this._fanReadoutBox.add_child(this._gpuFanReading);

        box.add_child(this._tempIcon);
        box.add_child(this._tempLabel);
        box.add_child(this._fanIcon);
        box.add_child(this._fanReadoutBox);
        box.add_child(this._fanStatusLabel);
        this.add_child(box);

        this._tempItem = new PopupMenu.PopupBaseMenuItem({reactive: false});
        this._styleMenuItem(this._tempItem, 'nbfc-monitor-menu-status');
        this._tempItem.add_child(new St.Icon({
            gicon: this._tempIconFile,
            icon_size: 16,
            style_class: 'popup-menu-icon',
        }));
        this._tempMenuLabel = new St.Label({
            text: 'Temperature: --°C',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-temperature-reading',
        });
        this._tempItem.add_child(this._tempMenuLabel);
        this.menu.addMenuItem(this._tempItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._fanSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._fanSection);

        this._controlsSep = new PopupMenu.PopupSeparatorMenuItem();
        this.menu.addMenuItem(this._controlsSep);

        this._controlsSection = new PopupMenu.PopupMenuSection();
        const modeItem = new PopupMenu.PopupBaseMenuItem({reactive: false});
        this._styleMenuItem(modeItem, 'nbfc-monitor-mode-row');
        modeItem.add_child(new St.Label({
            text: 'Fan mode',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-mode-label',
        }));
        modeItem.add_child(new St.Widget({x_expand: true}));

        const modeToggle = new St.BoxLayout({
            style_class: 'nbfc-monitor-mode-toggle',
        });
        this._fanModeAutoButton = new St.Button({
            label: 'Auto',
            toggle_mode: true,
            style_class: 'nbfc-monitor-mode-button nbfc-monitor-mode-auto',
        });
        this._fanModeAutoButton.connect('clicked', () => {
            this._fanModeAutoButton.checked = true;
            this._fanModeMaxButton.checked = false;
            this._setFanSpeed(['nbfc', 'set', '-a']);
        });

        this._fanModeMaxButton = new St.Button({
            label: 'Max (100%)',
            toggle_mode: true,
            style_class: 'nbfc-monitor-mode-button nbfc-monitor-mode-max',
        });
        this._fanModeMaxButton.connect('clicked', () => {
            this._fanModeAutoButton.checked = false;
            this._fanModeMaxButton.checked = true;
            this._setFanSpeed(['nbfc', 'set', '-s', '100']);
        });
        modeToggle.add_child(this._fanModeAutoButton);
        modeToggle.add_child(this._fanModeMaxButton);
        modeItem.add_child(modeToggle);
        this._controlsSection.addMenuItem(modeItem);
        this.menu.addMenuItem(this._controlsSection);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const refreshItem = new PopupMenu.PopupMenuItem('Refresh Now');
        refreshItem.connect('activate', () => this._updateStats());
        this._styleMenuItem(refreshItem, 'nbfc-monitor-menu-action');
        this.menu.addMenuItem(refreshItem);

        const prefsItem = new PopupMenu.PopupMenuItem('Settings…');
        prefsItem.connect('activate', () => this._ext.openPreferences());
        this._styleMenuItem(prefsItem, 'nbfc-monitor-menu-action');
        this.menu.addMenuItem(prefsItem);

        if (this.menu.actor)
            this.menu.actor.add_style_class_name('nbfc-monitor-menu');
        if (this.menu.box)
            this.menu.box.add_style_class_name('nbfc-monitor-menu-box');

        this._settingsChangedId = this._settings.connect('changed', () => {
            this._applyVisibility();
            this._restartTimer();
            this._updateStats();
        });

        this._timerId = null;
        this._applyVisibility();
        this._updateStats();
        this._startTimer();
    }

    _styleMenuItem(item, styleClass) {
        const actor = item.actor ?? item;
        if (actor?.add_style_class_name)
            actor.add_style_class_name(styleClass);
    }

    _applyVisibility() {
        const showTemp = this._settings.get_boolean('show-temp');
        const showFan0 = this._settings.get_boolean('show-fan-0');
        const showFan1 = this._settings.get_boolean('show-fan-1');
        const showControls = this._settings.get_boolean('show-controls');

        this._tempIcon.visible = showTemp;
        this._tempLabel.visible = showTemp;

        const showAnyFan = showFan0 || showFan1;
        this._fanIcon.visible = showAnyFan;
        this._fanReadoutBox.visible = showAnyFan && !this._fanStatusLabel.visible;
        this._fanStatusLabel.visible = showAnyFan && this._fanStatusLabel.visible;
        this._cpuFanName.visible = showFan0;
        this._cpuFanReading.visible = showFan0;
        this._fanSeparator.visible = showFan0 && showFan1;
        this._gpuFanName.visible = showFan1;
        this._gpuFanReading.visible = showFan1;

        this._controlsSep.actor.visible = showControls;
        this._controlsSection.actor.visible = showControls;
    }

    _startTimer() {
        const interval = Math.max(1, this._settings.get_int('poll-interval'));
        this._timerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT,
            interval,
            () => {
                this._updateStats();
                return GLib.SOURCE_CONTINUE;
            }
        );
    }

    _restartTimer() {
        if (this._timerId) {
            GLib.Source.remove(this._timerId);
            this._timerId = null;
        }
        this._startTimer();
    }

    _runCommand(argv) {
        return new Promise((resolve) => {
            try {
                const proc = Gio.Subprocess.new(
                    argv,
                    Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
                );
                proc.communicate_utf8_async(null, null, (p, res) => {
                    try {
                        const [, out] = p.communicate_utf8_finish(res);
                        resolve(p.get_successful() ? (out ?? '') : '');
                    } catch {
                        resolve('');
                    }
                });
            } catch {
                resolve('');
            }
        });
    }

    async _setFanSpeed(argv) {
        await this._runCommand(argv);
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => {
            this._updateStats();
            return GLib.SOURCE_REMOVE;
        });
    }

    _getMaxRpmForFan(fanName, index) {
        const lower = fanName.toLowerCase();
        if (lower.includes('gpu'))
            return this._settings.get_int('max-rpm-gpu');
        if (lower.includes('cpu'))
            return this._settings.get_int('max-rpm-cpu');
        return index === 1
            ? this._settings.get_int('max-rpm-gpu')
            : this._settings.get_int('max-rpm-cpu');
    }

    _getShortLabel(fanName, index) {
        const lower = fanName.toLowerCase();
        if (lower.includes('gpu'))
            return 'GPU';
        if (lower.includes('cpu'))
            return 'CPU';
        return index === 1 ? 'GPU' : 'CPU';
    }

    _formatFanReading(fan, showRpm, showPct) {
        const parts = [];
        if (showRpm && fan.rpm !== null)
            parts.push(`${fan.rpm} RPM`);
        if (showPct && fan.pct !== null)
            parts.push(`${fan.pct.toFixed(0)}%`);
        return parts.length > 0 ? parts.join(' ') : '--';
    }

    async _updateStats() {
        const output = await this._runCommand(['nbfc', 'status', '-a']);
        if (!output) {
            this._setFanModeSelection([]);
            this._tempLabel.text = 'N/A';
            this._fanReadoutBox.visible = false;
            this._fanStatusLabel.text = 'NBFC off';
            this._fanStatusLabel.visible =
                this._settings.get_boolean('show-fan-0') ||
                this._settings.get_boolean('show-fan-1');
            this._tempMenuLabel.text = 'Error: nbfc_service not running';
            return;
        }

        const lines = output.split('\n');
        let temp = null;
        const fans = [];
        let currentFan = null;

        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (line.startsWith('Temperature')) {
                const match = line.match(/:\s*([\d.]+)/);
                if (match)
                    temp = parseFloat(match[1]).toFixed(1);
            } else if (line.startsWith('Fan Display Name')) {
                const match = line.match(/:\s*(.+)/);
                if (currentFan)
                    fans.push(currentFan);
                currentFan = {
                    name: match ? match[1].trim() : `Fan ${fans.length + 1}`,
                    pct: null,
                    rpm: null,
                    auto: '--',
                };
            } else if (line.startsWith('Current Fan Speed') && currentFan) {
                const match = line.match(/:\s*([\d.]+)/);
                if (match)
                    currentFan.pct = parseFloat(match[1]);
            } else if (line.startsWith('Auto Control Enabled') && currentFan) {
                const match = line.match(/:\s*(\w+)/);
                if (match)
                    currentFan.auto = match[1];
            }
        }
        if (currentFan)
            fans.push(currentFan);

        fans.forEach((fan, idx) => {
            if (fan.pct !== null) {
                const maxRpm = this._getMaxRpmForFan(fan.name, idx);
                fan.rpm = Math.round((fan.pct / 100) * maxRpm);
            }
        });
        this._setFanModeSelection(fans);

        const showFan0 = this._settings.get_boolean('show-fan-0');
        const showFan1 = this._settings.get_boolean('show-fan-1');
        const showRpm = this._settings.get_boolean('show-rpm');
        const showPct = this._settings.get_boolean('show-percent');

        const tempText = temp ? `${temp}°C` : '--°C';
        this._tempLabel.text = tempText;

        this._fanStatusLabel.visible = false;
        this._fanReadoutBox.visible = showFan0 || showFan1;
        this._cpuFanReading.text = showFan0 && fans[0]
            ? this._formatFanReading(fans[0], showRpm, showPct)
            : '--';
        this._gpuFanReading.text = showFan1 && fans[1]
            ? this._formatFanReading(fans[1], showRpm, showPct)
            : '--';

        this._tempMenuLabel.text = `Temperature: ${tempText}`;
        this._fanSection.removeAll();

        if (fans.length === 0) {
            const noFansItem = new PopupMenu.PopupBaseMenuItem({reactive: false});
            this._styleMenuItem(noFansItem, 'nbfc-monitor-menu-status');
            noFansItem.add_child(new St.Label({
                text: 'No fans reported by NBFC',
                y_align: Clutter.ActorAlign.CENTER,
            }));
            this._fanSection.addMenuItem(noFansItem);
        } else {
            fans.forEach((fan, idx) => {
                const pctStr = fan.pct !== null ? `${fan.pct.toFixed(0)}%` : '--%';
                const rpmStr = fan.rpm !== null ? `${fan.rpm} RPM` : '-- RPM';
                const item = new PopupMenu.PopupBaseMenuItem({reactive: false});
                this._styleMenuItem(item, 'nbfc-monitor-menu-status');
                item.add_child(new St.Icon({
                    gicon: this._fanIconFile,
                    icon_size: 16,
                    style_class: 'popup-menu-icon',
                }));
                const fanNameLabel = new St.Label({
                    text: fan.name,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'nbfc-monitor-fan-name',
                });
                fanNameLabel.add_style_class_name(
                    this._getShortLabel(fan.name, idx) === 'CPU'
                        ? 'nbfc-monitor-fan-name-cpu'
                        : 'nbfc-monitor-fan-name-gpu'
                );
                item.add_child(fanNameLabel);
                item.add_child(new St.Label({
                    text: `${rpmStr} (${pctStr})`,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'nbfc-monitor-fan-reading',
                }));
                item.add_child(new St.Widget({x_expand: true}));
                const autoBadge = new St.Label({
                    text: `Auto: ${fan.auto}`,
                    y_align: Clutter.ActorAlign.CENTER,
                    style_class: 'nbfc-monitor-auto-badge',
                });
                autoBadge.add_style_class_name(
                    fan.auto.toLowerCase() === 'true'
                        ? 'nbfc-monitor-auto-enabled'
                        : 'nbfc-monitor-auto-disabled'
                );
                item.add_child(autoBadge);
                this._fanSection.addMenuItem(item);
            });
        }
    }

    _setFanModeSelection(fans) {
        const allAuto = fans.length > 0 &&
            fans.every(fan => fan.auto.toLowerCase() === 'true');
        const allMax = fans.length > 0 &&
            fans.every(fan => fan.auto.toLowerCase() === 'false' &&
                fan.pct !== null && fan.pct >= 99);
        this._fanModeAutoButton.checked = allAuto;
        this._fanModeMaxButton.checked = allMax;
    }

    destroy() {
        if (this._timerId) {
            GLib.Source.remove(this._timerId);
            this._timerId = null;
        }
        if (this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = null;
        }
        super.destroy();
    }
});

export default class NbfcMonitorExtension extends Extension {
    enable() {
        this.loadStylesheet();
        this._indicator = new NbfcIndicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
        this.unloadStylesheet();
    }
}
