const fs = require('fs');
const path = require('path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('el APK standalone exige destino HTTPS QA y reconstruye bundle al cambiarlo', () => {
  const script = read('scripts/build-munierp-standalone-qa.ps1');
  const babel = read('babel.config.js');
  const gradle = read('android/app/build.gradle');
  expect(script).toContain("[Environment]::SetEnvironmentVariable('MUNIERP_STANDALONE_API_BASE_URL', $ApiBaseUrl)");
  expect(script).toContain('bundle.Contains($ApiBaseUrl)');
  expect(babel).toContain("process.env.MUNIERP_STANDALONE_API_BASE_URL");
  expect(gradle).toContain('munierpStandaloneApiBaseUrl');
  expect(script).toContain('yj-nexo-api.onrender.com/api/v1');
});

test('el campo de contraseña deja de anunciarse como búsqueda', () => {
  const input = read('src/components/common/Input.js');
  expect(input).not.toContain('accessibilityRole="search"');
  expect(input).toContain('accessibilityLabel={accessibilityLabel || label || placeholder}');
});

test('la marca aprobada no se rediseña', () => {
  expect(read('src/app/municipal/MunicipalStandaloneLogin.js')).toContain('munierp-horizontal-approved.png');
  expect(read('src/app/municipal/MunicipalStandaloneShell.js')).toContain('munierp-horizontal-approved.png');
});
