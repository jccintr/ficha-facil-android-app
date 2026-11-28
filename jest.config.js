module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/test/**/*.test.js'],
  globalSetup: '<rootDir>/test/global-setup.js',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*|@noble/.*)',
  ],
  // regras de negócio, impressão, banco local e sincronização (as telas ficam de fora)
  collectCoverageFrom: ['src/domain/**/*.js', 'src/print/**/*.js', 'src/data/**/*.js', 'src/sync/**/*.js', '!src/data/sqlite.js'],
  coverageThreshold: { global: { branches: 100, functions: 100, lines: 100, statements: 100 } },
};
