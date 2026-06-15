import { useEffect } from 'preact/hooks';
import useStore from '../store';
import Header from '../components/Header';
import AlertBar from '../components/AlertBar';
import ApplicationList from '../components/ApplicationList';
import EvidenceSidebar from '../components/EvidenceSidebar';
import BatchResultModal from '../components/BatchResultModal';
import CreateApplicationModal from '../components/CreateApplicationModal';
import LoginForm from '../components/LoginForm';

export default function HomePage() {
  const { currentUser, batchResults, fetchApplications, fetchAlerts, fetchStats } = useStore();

  useEffect(() => {
    if (currentUser) {
      fetchApplications();
      fetchAlerts();
      fetchStats();
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      const interval = setInterval(() => {
        fetchApplications();
        fetchAlerts();
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  if (!currentUser) {
    return <LoginForm />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f7fafc]">
      <Header />
      <AlertBar />
      <main className="flex-1 p-4 flex gap-4 overflow-hidden">
        <div className="flex-[7] min-w-0">
          <ApplicationList />
        </div>
        <div className="flex-[3] min-w-0">
          <EvidenceSidebar />
        </div>
      </main>
      {batchResults && <BatchResultModal />}
      <CreateApplicationModal />
    </div>
  );
}
