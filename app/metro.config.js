const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Firebase uses .cjs files
config.resolver.sourceExts.push('cjs');

// Disable package exports resolution — Metro picks the wrong Firebase bundle otherwise
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
