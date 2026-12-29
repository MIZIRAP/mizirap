// Tanımsız değişken ve kopya bildirim denetimi. Çalıştırma: npm run lint
import globals from "globals";
export default [{
    files: ['*.js', 'screens/*.js'],
    ignores: ['tailwind.config.js', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.serviceworker, Sortable: 'readonly', Chart: 'readonly' } },
    rules: { 'no-undef': 'error', 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }] }
}];
