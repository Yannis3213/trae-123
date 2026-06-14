import { useEffect } from "preact/hooks";

export default function HomePage() {
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      window.location.href = "/revisions";
    } else {
      window.location.href = "/login";
    }
  }, []);

  return (
    <div style="padding: 40px; text-align: center;">
      <p>正在跳转...</p>
    </div>
  );
}
