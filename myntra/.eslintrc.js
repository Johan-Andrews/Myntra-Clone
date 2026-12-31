module.exports = {
  extends: ["expo"],
  ignorePatterns: ["/dist/*", "/web-build/*", "/node_modules/*", "/public/*", "/eslint-plugin-local-theme/*"],
  rules: {
    "no-color-literals": "error",
  },
  overrides: [
    {
      files: ["theme/**/*", "__tests__/**/*", "eslint-rules/**/*"],
      rules: {
        "no-color-literals": "off",
      },
    },
  ],
};
