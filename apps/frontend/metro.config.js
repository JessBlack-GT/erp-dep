const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const moduleLocations = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

const realModuleLocations = [
  ...new Set(
    moduleLocations
      .filter((location) => fs.existsSync(location))
      .map((location) => fs.realpathSync.native(location))
  ),
];

const workspaceModules = fs.realpathSync.native(
  path.resolve(workspaceRoot, 'node_modules')
);

const config = {
  watchFolders: [
    ...new Set([workspaceRoot, ...realModuleLocations]),
  ],

  // F0: la caché depende de la variante y del destino de API para no servir un bundle de otra compilación.
  cacheVersion: [
    'yj-nexo',
    process.env.YJ_APP_VARIANT || 'yjnexo',
    process.env.YJ_NEXO_ATLAS_QA_ANDROID_RELEASE === '1' ? 'atlas-qa' : 'standard',
    process.env.YJ_NEXO_LOCAL_QA === '1' ? 'local-qa' : 'no-local-qa',
    crypto.createHash('sha256').update(process.env.MUNIERP_STANDALONE_API_BASE_URL || '').digest('hex').slice(0, 12),
    'real-modules-v2',
  ].join('-'),

  resolver: {
    nodeModulesPaths: realModuleLocations,

    extraNodeModules: {
      react: path.join(workspaceModules, 'react'),
      'react-native': path.join(workspaceModules, 'react-native'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(projectRoot), config);
