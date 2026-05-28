export function initResults(screenName) {
  const screen = document.querySelector(`[data-screen="${screenName}"]`);
  if (!screen) return;
  const scoreEl = screen.querySelector('[data-result-score]');
  const collectedEl = screen.querySelector('[data-result-collected]');
  const totalEl = screen.querySelector('[data-result-total]');
  if (scoreEl) scoreEl.textContent = sessionStorage.getItem('pvr-runner-score') || '0';
  if (collectedEl) collectedEl.textContent = sessionStorage.getItem('pvr-runner-tickets') || '0';
  if (totalEl) totalEl.textContent = sessionStorage.getItem('pvr-runner-tickets-total') || '10';
}
