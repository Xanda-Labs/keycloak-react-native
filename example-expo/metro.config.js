// The package is linked from the folder above (file:..). Let Metro see it, and resolve
// its imports (react, expo-*) from this app's node_modules: one React for app and package.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, '..')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = config;
