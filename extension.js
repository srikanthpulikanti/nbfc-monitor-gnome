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
        this._fanLabel = new St.Label({
            text: 'CPU: -- | GPU: --',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'nbfc-monitor-fan-label',
        });

        box.add_child(this._tempIcon);
        box.add_child(this._tempLabel);
        box.add_child(this._fanIcon);
        box.add_child(this._fanLabel);
        this.add_child(box);

        this._tempItem = new PopupMenu.PopupImageMenuItem('Temperature: --°C', this._tempIconFile);
        this._tempItem.reactive = false;
        this._styleMenuItem(this._tempItem, 'nbfc-monitor-menu-status');
        this.menu.addMenuItem(this._tempItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        this._fanSection = new PopupMenu.PopupMenuSection();
        this.menu.addMenuItem(this._fanSection);

        this._controlsSep = new PopupMenu.PopupSeparatorMenuItem();
        this.menu.addMenuItem(this._controlsSep);

        this._controlsSection = new PopupMenu.PopupMenuSection();
        const autoItem = new PopupMenu.PopupMenuItem('Set Fan: Auto');
        autoItem.connect('activate', () => this._setFanSpeed(['nbfc', 'set', '-a']));
        this._styleMenuItem(autoItem, 'nbfc-monitor-menu-action');
        this._controlsSection.addMenuItem(autoItem);

        const maxItem = new PopupMenu.PopupMenuItem('Set Fan: Max (100%)');
        maxItem.connect('activate', () => this._setFanSpeed(['nbfc', 'set', '-s', '100']));
        this._styleMenuItem(maxItem, 'nbfc-monitor-menu-action');
        this._controlsSection.addMenuItem(maxItem);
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
        this._fanLabel.visible = showAnyFan;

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

    _formatFanReading(fan, index, showRpm, showPct) {
        const label = this._getShortLabel(fan.name, index);
        const parts = [];
        if (showRpm && fan.rpm !== null)
            parts.push(`${fan.rpm}`);
        if (showPct && fan.pct !== null)
            parts.push(`${fan.pct.toFixed(0)}%`);
        const value = parts.length > 0 ? parts.join(' ') : '--';
        return `${label}: ${value}`;
    }

    async _updateStats() {
        const output = await this._runCommand(['nbfc', 'status', '-a']);
        if (!output) {
            this._tempLabel.text = 'N/A';
            this._fanLabel.text = 'NBFC off';
            this._tempItem.label.text = 'Error: nbfc_service not running';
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

        const showFan0 = this._settings.get_boolean('show-fan-0');
        const showFan1 = this._settings.get_boolean('show-fan-1');
        const showRpm = this._settings.get_boolean('show-rpm');
        const showPct = this._settings.get_boolean('show-percent');

        const tempText = temp ? `${temp}°C` : '--°C';
        this._tempLabel.text = tempText;

        const fanTexts = [];
        if (showFan0 && fans[0])
            fanTexts.push(this._formatFanReading(fans[0], 0, showRpm, showPct));
        if (showFan1 && fans[1])
            fanTexts.push(this._formatFanReading(fans[1], 1, showRpm, showPct));

        if (fanTexts.length > 0) {
            const suffix = showRpm ? ' RPM' : '';
            this._fanLabel.text = `${fanTexts.join(' | ')}${suffix}`;
        } else {
            this._fanLabel.text = '--';
        }

        this._tempItem.label.text = `Temperature: ${tempText}`;
        this._fanSection.removeAll();

        if (fans.length === 0) {
            const noFansItem = new PopupMenu.PopupMenuItem(
                'No fans reported by NBFC',
                {reactive: false}
            );
            this._styleMenuItem(noFansItem, 'nbfc-monitor-menu-status');
            this._fanSection.addMenuItem(noFansItem);
        } else {
            fans.forEach((fan) => {
                const pctStr = fan.pct !== null ? `${fan.pct.toFixed(0)}%` : '--%';
                const rpmStr = fan.rpm !== null ? `${fan.rpm} RPM` : '-- RPM';
                const text = `${fan.name}: ${rpmStr} (${pctStr}) • Auto: ${fan.auto}`;
                const item = new PopupMenu.PopupImageMenuItem(text, this._fanIconFile);
                item.reactive = false;
                this._styleMenuItem(item, 'nbfc-monitor-menu-status');
                this._fanSection.addMenuItem(item);
            });
        }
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
        this._indicator = new NbfcIndicator(this);
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
