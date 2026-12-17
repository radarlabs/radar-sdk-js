const real = new URLSearchParams(window.location.search).get('real') === '1';

const device = document.getElementById('device');
const scenario = document.getElementById('scenario');
const layout = document.getElementById('layout');
const run = document.getElementById('run');
const hide = document.getElementById('hide');
const result = document.getElementById('result');
const description = document.getElementById('description');

const userAgents = {
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',

  iosChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1',

  androidChrome: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',

  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0',

  androidSamsung:
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/131.0 Mobile Safari/537.36',

  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',

  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',

  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:131.0) Gecko/20100101 Firefox/131.0',

  macEdge: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0',

  winChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',

  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',

  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0',

  unknown: 'UnknownBrowser/1.0',
};

let restoreTimer;

function simulate(deviceName, permissionScenario) {
  clearTimeout(restoreTimer);

  const permission = new EventTarget();

  switch (permissionScenario) {
    case 'granted':
      permission.state = 'granted';
      break;

    case 'denied':
    case 'restore':
      permission.state = 'denied';
      break;

    default:
      permission.state = 'prompt';
  }

  function setPermission(state) {
    permission.state = state;
    permission.dispatchEvent(new Event('change'));
  }

  Object.defineProperties(navigator, {
    userAgent: {
      configurable: true,
      value: userAgents[deviceName],
    },

    maxTouchPoints: {
      configurable: true,
      value: deviceName.startsWith('ios') || deviceName.startsWith('android') ? 5 : 0,
    },

    permissions: {
      configurable: true,
      value: {
        query: async () => permission,
      },
    },

    geolocation: {
      configurable: true,
      value: {
        getCurrentPosition(success, error) {
          switch (permissionScenario) {
            case 'allow':
              setPermission('granted');

              success({
                coords: {
                  latitude: 40.7342422,
                  longitude: -73.9910959,
                  accuracy: 10,
                },
              });
              break;

            case 'error':
              error({
                code: 2,
                message: 'Location unavailable',
              });
              break;

            default:
              setPermission('denied');

              error({
                code: 1,
                message: 'Location permission denied',
              });
          }
        },
      },
    },
  });

  if (permissionScenario === 'restore') {
    restoreTimer = setTimeout(() => {
      setPermission('granted');
    }, 3000);
  }
}

function setRunning(running) {
  run.disabled = running;
  device.disabled = running;
  scenario.disabled = running;
  layout.disabled = running;
  hide.hidden = !running;
}

async function requestPermissions() {
  setRunning(true);
  result.textContent = 'Checking permissions…';

  try {
    if (!real) {
      simulate(device.value, scenario.value);
    }

    const initialStatus = await Radar.getLocationPermissionsStatus();

    result.textContent = `Initial status: ${initialStatus}\nRequest pending…`;

    const options = layout.value === 'embedded' ? { container: 'host' } : {};

    const granted = await Radar.ui.requestLocationPermissions(options);
    const finalStatus = await Radar.getLocationPermissionsStatus();

    result.textContent = [
      `Initial status: ${initialStatus}`,
      `Final status: ${finalStatus}`,
      `Result: ${granted ? 'Granted' : 'Dismissed'}`,
    ].join('\n');
  } catch (error) {
    result.textContent = [`Error: ${error.status || error.name}`, error.message].join('\n');
  } finally {
    clearTimeout(restoreTimer);
    setRunning(false);
  }
}

if (real) {
  document.getElementById('device-control').hidden = true;
  document.getElementById('scenario-control').hidden = true;

  description.textContent = 'Using your actual browser permissions. This may trigger a native location prompt.';
} else {
  description.textContent = 'Simulated browser and permission states. Your actual location is never requested.';
}

run.addEventListener('click', requestPermissions);

hide.addEventListener('click', () => {
  Radar.ui.hideLocationPermissions();
});
