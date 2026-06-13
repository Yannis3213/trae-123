export default function Home() {
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      height: "100vh",
      color: "#6b7280",
    }}>
      正在跳转...
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              var token = localStorage.getItem("token");
              var user = localStorage.getItem("currentUser");
              var isLoggedIn = !!(token && user);
              window.location.href = isLoggedIn ? "/orders" : "/login";
            })();
          `,
        }}
      />
    </div>
  );
}
