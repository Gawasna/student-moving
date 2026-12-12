import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

const splashEl = document.getElementById('app-splash');
if (splashEl) {
  window.requestAnimationFrame(() => {
    splashEl.classList.add('is-hidden');
    window.setTimeout(() => {
      splashEl.remove();
    }, 340);
  });
}
