import { playerHashFor, savePlayer } from '../lib/player.js';
import { prefetchGame } from '../lib/prefetch.js';
import { goTo } from '../lib/screens.js';

const form = document.querySelector('.registration-screen__layer');
const submitBtn = document.querySelector('.registration-screen__submit');
const ALPHA_ONLY = /[^a-zA-Z\s]/g;

if (form && submitBtn) {
  const syncSubmit = () => {
    const ok = form.checkValidity();
    submitBtn.disabled = !ok;
    submitBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
  };

  form.addEventListener('input', (event) => {
    const field = event.target;
    if (field.name === 'name' || field.name === 'city') {
      field.value = field.value.replace(ALPHA_ONLY, '');
    } else if (field.name === 'mobile') {
      field.value = field.value.replace(/\D/g, '').slice(0, 10);
    }
    syncSubmit();
  });
  form.addEventListener('change', syncSubmit);
  syncSubmit();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.checkValidity()) return;

    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const city = String(data.get('city') || '').trim();
    const mobile = String(data.get('mobile') || '').trim();
    if (
      !name ||
      name.length > 20 ||
      !/^[a-zA-Z\s]+$/.test(name) ||
      !city ||
      city.length > 25 ||
      !/^[a-zA-Z\s]+$/.test(city) ||
      !/^\d{10}$/.test(mobile)
    ) {
      return;
    }

    const playerHash = await playerHashFor(mobile);
    savePlayer({ name, city, mobile, playerHash });
    prefetchGame();
    goTo('instructions');
  });
}
