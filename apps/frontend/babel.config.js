module.exports = function (api) {
  const localQa = api.cache.using(() => process.env.YJ_NEXO_LOCAL_QA === '1');
  const atlasRelease = api.cache.using(() => process.env.YJ_NEXO_ATLAS_QA_ANDROID_RELEASE === '1');
  const qaBaseUrl = atlasRelease ? 'https://yj-nexo-munierp-qa.onrender.com/api/v1' : '';
  const standaloneBaseUrl = api.cache.using(() => process.env.MUNIERP_STANDALONE_API_BASE_URL || '');
  const appVariant = api.cache.using(() => process.env.YJ_APP_VARIANT || 'yjnexo');
  if (!['yjnexo', 'munierp'].includes(appVariant)) {
    throw new Error('YJ_APP_VARIANT debe ser "yjnexo" o "munierp".');
  }
  // Una URL municipal en una compilación del ERP indica una mezcla de variantes: se rechaza.
  if (standaloneBaseUrl && appVariant !== 'munierp') {
    throw new Error('MUNIERP_STANDALONE_API_BASE_URL solo se admite con YJ_APP_VARIANT=munierp.');
  }
  return {
    presets: ['module:metro-react-native-babel-preset'],
    plugins: [({ types: t }) => ({
      visitor: {
        MemberExpression(path, state) {
          if (!/[\\/]src[\\/]constants[\\/]api-target\.js$/.test(state.filename || '')) return;
          if (path.matchesPattern('process.env.YJ_APP_VARIANT')) {
            path.replaceWith(t.stringLiteral(appVariant));
          }
          if (path.matchesPattern('process.env.MUNIERP_STANDALONE_API_BASE_URL')) {
            path.replaceWith(t.stringLiteral(standaloneBaseUrl));
          }
          if (path.matchesPattern('process.env.YJ_NEXO_LOCAL_QA')) {
            path.replaceWith(t.stringLiteral(localQa ? '1' : '0'));
          }
          if (path.matchesPattern('process.env.YJ_NEXO_BUNDLED_ANDROID_QA_URL')) {
            path.replaceWith(t.stringLiteral(qaBaseUrl));
          }
        },
      },
    })],
  };
};
