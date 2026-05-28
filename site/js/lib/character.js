const STORAGE_KEY = 'pvr-runner-character';

export function getCharacterChoice() {
  return sessionStorage.getItem(STORAGE_KEY) === 'girl' ? 'girl' : 'boy';
}

export function saveCharacterChoice(choice) {
  sessionStorage.setItem(STORAGE_KEY, choice === 'girl' ? 'girl' : 'boy');
}
