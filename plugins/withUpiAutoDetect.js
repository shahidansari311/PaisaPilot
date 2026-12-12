const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Ensures SYSTEM_ALERT_WINDOW is present in the generated AndroidManifest.xml
 * for the optional floating UPI quick-log popup.
 */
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
