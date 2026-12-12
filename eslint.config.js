import globals from 'globals';

export default [{
  files: ['src/**/*.js','tests/**/*.js','scripts/**/*.mjs','work/helm/helm.js','work/audio/*.js','work/orders/*.js','work/saves/check.js','work/patrol/patrol.js','work/routes/travel.js'],
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    globals: {...globals.browser,...globals.node,__VERSION__:'readonly'},
  },
  rules: {
    'no-undef':'error',
    'no-redeclare':'error',
    'no-dupe-keys':'error',
    'no-duplicate-case':'error',
    'no-fallthrough':'error',
    'no-unreachable':'error',
    'no-unused-vars':['error',{args:'none',caughtErrors:'none',varsIgnorePattern:'^_'}],
    'valid-typeof':'error',
  },
}];
