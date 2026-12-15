import { state, loadLookups, loadUser, emit } from './store.js';
import { route, render } from './router.js';
import { renderHeader, renderFooter, startPolling } from './chrome.js';
import { toast } from './ui.js';
import home from './pages/home.js';
import browse from './pages/browse.js';
import details from './pages/details.js';
import { login, register } from './pages/auth.js';
import verify from './pages/verify.js';
import sell from './pages/sell.js';
import { myAds, myOffers } from './pages/mine.js';
import { myBookings } from './pages/bookings.js';
import wishlist from './pages/wishlist.js';
import forYou from './pages/foryou.js';
import admin from './pages/admin.js';
import compare from './pages/compare.js';
import { loadSaved } from './cardActions.js';

route(/^\/$/, home, 'Verified cars and bikes');
route(/^\/browse$/, browse, 'Browse vehicles');
route(/^\/vehicle\/(\d+)$/, details, 'Vehicle details');
route(/^\/login$/, login, 'Log in');
route(/^\/register$/, register, 'Create account');
route(/^\/verify$/, verify, 'Verify your CNIC');
route(/^\/sell$/, sell, 'Sell a vehicle');
route(/^\/sell\/edit\/(\d+)$/, sell, 'Edit ad');
route(/^\/my-ads$/, myAds, 'My ads');
route(/^\/my-offers$/, myOffers, 'My offers');
route(/^\/my-bookings$/, myBookings, 'My bookings');
route(/^\/wishlist$/, wishlist, 'Saved vehicles');
route(/^\/for-you$/, forYou, 'Recommended for you');
route(/^\/compare$/, compare, 'Compare vehicles');
route(/^\/admin$/, admin, 'Admin dashboard');

async function start() {
  renderFooter();
  try { await Promise.all([loadLookups(), loadUser()]); }
  catch { toast('The server is not reachable. Start the backend and refresh.', 'bad'); }
  renderHeader();
  startPolling();
  loadSaved();
  window.addEventListener('hashchange', () => { renderHeader(); render(); const v = document.getElementById('view'); v.focus({ preventScroll: true }); });
  window.addEventListener('auth:expired', () => { toast('Your session expired. Please log in again.', 'info'); emit(); location.hash = '#/login'; });
  await render();
}
start();
