import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class NbfcPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'NBFC Monitor',
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        const visGroup = new Adw.PreferencesGroup({
            title: 'Top Bar Display',
            description: 'Choose which metrics appear in the GNOME top bar.',
        });
        page.add(visGroup);

        const addSwitch = (group, key, title, subtitle) => {
            const row = new Adw.SwitchRow({title, subtitle});
            row.set_active(settings.get_boolean(key));
            row.connect('notify::active', () => settings.set_boolean(key, row.get_active()));
            group.add(row);
        };

        addSwitch(visGroup, 'show-temp', 'Show Temperature', 'Display CPU/system temperature');
        addSwitch(visGroup, 'show-fan-0', 'Show Fan 1 (CPU)', 'Display primary fan speed');
        addSwitch(visGroup, 'show-fan-1', 'Show Fan 2 (GPU)', 'Display secondary fan speed');
        addSwitch(visGroup, 'show-rpm', 'Show Calculated RPM', 'Convert percentage to RPM using max RPM');
        addSwitch(visGroup, 'show-percent', 'Show Percentage (%)', 'Append raw fan percentage in the top bar');

        const menuGroup = new Adw.PreferencesGroup({
            title: 'Dropdown Menu',
        });
        page.add(menuGroup);
        addSwitch(menuGroup, 'show-controls', 'Show Fan Controls', 'Show Auto and Max (100%) buttons');

        const calGroup = new Adw.PreferencesGroup({
            title: 'Fan RPM Calibration & Polling',
            description: "Set your laptop's maximum fan RPM for accurate calculation.",
        });
        page.add(calGroup);

        const addSpin = (group, key, title, lower, upper, step) => {
            const row = new Adw.SpinRow({
                title,
                adjustment: new Gtk.Adjustment({
                    lower,
                    upper,
                    step_increment: step,
                    value: settings.get_int(key),
                }),
            });
            row.connect('notify::value', () => settings.set_int(key, Math.round(row.get_value())));
            group.add(row);
        };

        addSpin(calGroup, 'max-rpm-cpu', 'Max RPM — Fan 1 (CPU)', 1000, 12000, 100);
        addSpin(calGroup, 'max-rpm-gpu', 'Max RPM — Fan 2 (GPU)', 1000, 12000, 100);
        addSpin(calGroup, 'poll-interval', 'Refresh Interval (seconds)', 1, 30, 1);
    }
}
