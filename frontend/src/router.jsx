import { createSignal } from 'solid-js';

import Dashboard from './routes/Dashboard.jsx';
import PlanOrders from './routes/PlanOrders.jsx';
import PlanOrderDetail from './routes/PlanOrderDetail.jsx';
import MonthlyQueue from './routes/MonthlyQueue.jsx';
import BatchResults from './routes/BatchResults.jsx';
import AuditTrails from './routes/AuditTrails.jsx';
import BusinessAd from './routes/BusinessAd.jsx';
import BusinessBudget from './routes/BusinessBudget.jsx';
import BusinessRegister from './routes/BusinessRegister.jsx';

export const [path, setPath] = createSignal(window.location.pathname);

export function navigate(to) {
  window.history.pushState({}, "", to);
  setPath(to);
}

window.addEventListener("popstate", () => setPath(window.location.pathname));

let currentParams = {};

export function matchRoute(p) {
  if (p === '/dashboard') return { comp: Dashboard, params: {} };
  if (p === '/orders') return { comp: PlanOrders, params: {} };
  if (p === '/monthly-queue') return { comp: MonthlyQueue, params: {} };
  if (p === '/batch-results') return { comp: BatchResults, params: {} };
  if (p === '/audit-trails') return { comp: AuditTrails, params: {} };
  if (p === '/business/ad') return { comp: BusinessAd, params: {} };
  if (p === '/business/budget') return { comp: BusinessBudget, params: {} };
  if (p === '/business/register') return { comp: BusinessRegister, params: {} };
  const detailMatch = p.match(/^\/orders\/(\d+)$/);
  if (detailMatch) {
    currentParams = { id: detailMatch[1] };
    return { comp: PlanOrderDetail, params: currentParams };
  }
  return { comp: Dashboard, params: {} };
}

export function useNavigate() {
  return navigate;
}

export function useParams() {
  return currentParams;
}
