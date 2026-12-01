const { getDefaultConfig } = require("expo/metro-config")

const config = getDefaultConfig(__dirname)

// Finished builds leave out everyday logging, which only helps while developing. Warnings and errors stay.
config.transformer.minifierConfig = {
  ...config.transformer.minifierConfig,
  compress: {
    ...config.transformer.minifierConfig?.compress,
    pure_funcs: ["console.log", "console.info", "console.debug"],
  },
}

module.exports = config
