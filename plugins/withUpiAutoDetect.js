const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withUpiAutoDetect(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    const permName = 'android.permission.SYSTEM_ALERT_WINDOW';
    const exists = manifest['uses-permission'].some(
      (item) => item?.$?.['android:name'] === permName
    );
    if (!exists) {
      manifest['uses-permission'].push({
        $: { 'android:name': permName },
      });
    }
    return cfg;
  });
};
