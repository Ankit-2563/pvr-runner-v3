import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyANVtW90ZByephxr8UkpmL2-wd0_Yi5i68',
  authDomain: 'pvr-runner.firebaseapp.com',
  projectId: 'pvr-runner',
  storageBucket: 'pvr-runner.firebasestorage.app',
  messagingSenderId: '945297995310',
  appId: '1:945297995310:web:966de12c935b48791891bf',
  measurementId: 'G-EQNXV97LT0',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const isConfigured = Boolean(firebaseConfig.projectId);
