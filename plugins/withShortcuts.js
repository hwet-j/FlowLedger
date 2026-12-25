// 앱 아이콘을 길게 누르면 나오는 바로가기 (Android 정적 바로가기).
// https://developer.android.com/develop/ui/views/launch/shortcuts/creating-shortcuts
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const PATHS = {
  add: 'M19,13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  mic: 'M12,14c1.66,0 3,-1.34 3,-3V5c0,-1.66 -1.34,-3 -3,-3S9,3.34 9,5v6c0,1.66 1.34,3 3,3zM17,11c0,2.76 -2.24,5 -5,5s-5,-2.24 -5,-5H5c0,3.53 2.61,6.43 6,6.92V21h2v-3.08c3.39,-0.49 6,-3.39 6,-6.92h-2z',
  list: 'M3,13h2v-2H3v2zM3,17h2v-2H3v2zM3,9h2V7H3v2zM7,13h14v-2H7v2zM7,17h14v-2H7v2zM7,7v2h14V7H7z',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const icon = (name) => `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><shape android:shape="oval"><solid android:color="#EEF0F6"/><size android:width="48dp" android:height="48dp"/></shape></item>
  <item android:width="24dp" android:height="24dp" android:gravity="center">
    <vector android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
      <path android:fillColor="#3B3F8F" android:pathData="${PATHS[name]}"/>
    </vector>
  </item>
</layer-list>
`;

const shortcutsXml = (pkg, list) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${list.map((s) => `  <shortcut android:shortcutId="${s.id}" android:enabled="true" android:icon="@drawable/shortcut_${s.icon}" android:shortcutShortLabel="@string/shortcut_${s.id}">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${pkg}" android:targetClass="${pkg}.MainActivity" android:data="${esc(s.url)}"/>
  </shortcut>`).join('\n')}
</shortcuts>
`;

const stringsXml = (list) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
${list.map((s) => `  <string name="shortcut_${s.id}">${esc(s.label)}</string>`).join('\n')}
</resources>
`;

module.exports = (config, { shortcuts = [] } = {}) => {
  config = withAndroidManifest(config, (c) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    activity['meta-data'] = (activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
    activity['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } });
    return c;
  });
  return withDangerousMod(config, ['android', (c) => {
    const res = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res');
    const write = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(res, rel)), { recursive: true });
      fs.writeFileSync(path.join(res, rel), text);
    };
    write('xml/shortcuts.xml', shortcutsXml(c.android.package, shortcuts));
    write('values/shortcuts_strings.xml', stringsXml(shortcuts));
    for (const name of new Set(shortcuts.map((s) => s.icon))) write(`drawable/shortcut_${name}.xml`, icon(name));
    return c;
  }]);
};
