/** Status page, so a browser pointed at the server shows that it is up. */
export default function Home() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "48px auto", padding: "0 16px", lineHeight: 1.6 }}>
      <h1 style={{ fontSize: 22 }}>Health score service</h1>
      <p>This server hosts the mobile app's score engine and model calls. Every request needs a Firebase session token.</p>
      <ul>
        <li>
          <code>POST /api/meal-estimate</code>: meal photo → foods and their values
        </li>
        <li>
          <code>POST /api/log-parse</code>: daily text → cigarettes, sleep, steps, water, alcohol
        </li>
        <li>
          <code>GET /api/health</code>: status
        </li>
      </ul>
    </main>
  );
}
