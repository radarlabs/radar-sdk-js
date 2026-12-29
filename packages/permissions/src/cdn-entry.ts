import Radar from 'radar-sdk-js';

import { createPermissionsPlugin } from './index';

Radar.registerPlugin(createPermissionsPlugin());
