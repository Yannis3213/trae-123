import Layout from "../../components/Layout.tsx";
import WarningQueue from "../../islands/WarningQueue.tsx";

export default function WarningPage() {
  return (
    <Layout active="warning">
      <WarningQueue />
    </Layout>
  );
}
