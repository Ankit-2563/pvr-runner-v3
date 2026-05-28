import { bindScreenNav, bootScreen, showScreen } from './lib/screens.js';

bindScreenNav();

const boot = sessionStorage.getItem('pvr-runner-screen');
if (boot) {
  sessionStorage.removeItem('pvr-runner-screen');
  void bootScreen(boot);
} else {
  showScreen('intro');
}

import './pages/registration.js';
import './pages/how-to-play.js';
