const fc = require('fast-check');
fc.configureGlobal({ timeout: 25, reporter: (details) => console.log(details.failed) });
