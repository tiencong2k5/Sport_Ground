/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/dist/test/**/*.spec.js'],
  clearMocks: true,
  maxWorkers: 1,
};
