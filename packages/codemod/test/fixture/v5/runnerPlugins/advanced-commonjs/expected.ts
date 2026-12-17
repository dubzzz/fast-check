const fc = require('fast-check');
fc.configureGlobal({
  noDefaultPlugins: true
});
fc.installGlobalPlugin(fc.timeout(25));

fc.installGlobalPlugin((): import('fast-check').PluginInstance<unknown> => ({
  onAllRunsComplete: (details) => console.log(details.failed)
}));
