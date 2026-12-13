const FIREBASE_PLUGINS = new Set([
  '@react-native-firebase/app',
  '@react-native-firebase/crashlytics',
  '@react-native-firebase/analytics',
]);

function isIosTarget() {
  if (process.env.EAS_BUILD_PLATFORM) {
    return process.env.EAS_BUILD_PLATFORM === 'ios';
  }

  const args = process.argv.slice(2);
  const platformIdx = args.findIndex((arg) => arg === '--platform' || arg === '-p');
  if (platformIdx !== -1 && args[platformIdx + 1] === 'ios') {
    return true;
  }

  return args.some(
    (arg) => arg === '--platform=ios' || arg === '-p=ios' || arg === 'run:ios'
  );
}

/**
 * Wraps app.json so Firebase config plugins run for Android builds only,
 * keeping iOS builds free of Firebase without altering Android setup.
 */
module.exports = ({ config }) => {
  const plugins = Array.isArray(config.plugins) ? config.plugins : [];

  return {
    ...config,
    plugins: isIosTarget()
      ? plugins.filter((entry) => {
          const name = Array.isArray(entry) ? entry[0] : entry;
          return !FIREBASE_PLUGINS.has(name);
        })
      : plugins,
  };
};
