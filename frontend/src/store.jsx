import { createSignal, createContext, useContext } from 'solid-js';

const AppContext = createContext();

export function AppProvider(props) {
  const [user, setUser] = createSignal(null);
  const [currentView, setCurrentView] = createSignal('list');
  const [selectedId, setSelectedId] = createSignal(null);
  const [filterStage, setFilterStage] = createSignal('registration');
  const [filters, setFilters] = createSignal({});
  const [refreshKey, setRefreshKey] = createSignal(0);

  const triggerRefresh = () => setRefreshKey(prev => prev + 1);

  const store = {
    user, setUser,
    currentView, setCurrentView,
    selectedId, setSelectedId,
    filterStage, setFilterStage,
    filters, setFilters,
    refreshKey, triggerRefresh,
  };

  return (
    <AppContext.Provider value={store}>
      {props.children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
