const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');
const express = require('express');
const { engine } = require('express-handlebars');

const sdk_version = require('../package.json').version;
const maps_version = require('../packages/maps/package.json').version;
const autocomplete_version = require('../packages/autocomplete/package.json').version;

const fraudPkgPath = path.join(__dirname, '../../radar-sdk-js-fraud/package.json');
const fraud_version = fs.existsSync(fraudPkgPath) ? require(fraudPkgPath).version : sdk_version;

const app = express();
const PORT = 9001;

// rebuild packages if any source files change
fs.watch(path.join(__dirname, '../src'), { recursive: true }, (event, filename) => {
  console.log(event, 'detected in', filename, '..rebuilding');
  const build = spawn('npm', ['run', 'build']);
  build.stdout.on('data', (data) => console.log(data.toString()));
  build.stderr.on('data', (data) => console.error(data.toString()));
  build.on('exit', () => console.log('Done.'));
});

const permissionsHtml = fs.readFileSync(path.join(__dirname, 'permissions.html'), 'utf8');
app.get('/location-permissions', (req, res) => {
  res.send(permissionsHtml);
});

// setup handlebars engine
app.engine('.hbs', engine({ extname: '.hbs', defaultLayout: 'main' }));
app.set('view engine', '.hbs');
app.set('views', path.join(__dirname, 'views'));

// dont cache anything
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-cache');
  next();
});

// serve static files
app.use('/static', express.static(path.join(__dirname, 'static')));
app.use('/cdn', express.static('./cdn'));
app.use('/cdn/plugins', express.static('./packages/maps/cdn'));
app.use('/cdn/plugins', express.static('./packages/autocomplete/cdn'));
app.use('/cdn/plugins', express.static('./packages/permissions/cdn'));

// NOTE(jasonl): fraud plugin lives in separate repo — serve if locally built
const fraudCdnPath = path.join(__dirname, '../../radar-sdk-js-fraud/cdn');
if (fs.existsSync(fraudCdnPath)) {
  app.use('/cdn/plugins', express.static(fraudCdnPath));
}

// create a route for each handelbars view
const views = fs.readdirSync(path.join(__dirname, 'views'));
views.forEach((view) => {
  const name = path.basename(view).split('.hbs')[0];
  const title = name.replace(/-/g, ' ');

  app.get(`/${name}`, (req, res) => {
    res.render(name, {
      name,
      title,
      sdk_version,
      maps_version,
      autocomplete_version,
      fraud_version,
      js_file: '/cdn/radar.js',
      localDemo: true,
    });
  });
});

// default to "create-a-map"
app.get('/', (req, res) => {
  res.redirect('/display-a-map');
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);

  const url = `http://localhost:${PORT}`;

  switch (process.platform) {
    // Windows
    case 'win32':
      exec(`start ${url}`);
      break;
    // macOS
    case 'darwin':
      exec(`open ${url}`);
      break;
    // Linux
    case 'linux':
      exec(`xdg-open ${url}`);
      break;
    default:
      break;
  }
});
