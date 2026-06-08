export function renderErrorPage() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Track Sales AI — Temporary issue</title>
    <style>
      body{margin:0;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a}
      main{min-height:100vh;display:grid;place-items:center;padding:24px}
      section{max-width:520px;width:100%;border:1px solid #e2e8f0;background:#fff;border-radius:16px;padding:28px;box-shadow:0 24px 80px rgba(15,23,42,.12)}
      img{width:44px;height:44px;object-fit:contain;border-radius:10px}
      h1{font-size:28px;line-height:1.15;margin:18px 0 10px}
      p{font-size:15px;line-height:1.6;color:#475569;margin:0 0 22px}
      div{display:flex;gap:12px;flex-wrap:wrap}
      a,button{appearance:none;border:0;border-radius:10px;padding:12px 16px;font-weight:700;font-size:14px;text-decoration:none;cursor:pointer}
      a{background:#2563eb;color:#fff}button{background:#e2e8f0;color:#0f172a}
    </style>
  </head>
  <body>
    <main>
      <section>
        <img src="/favicon.png" alt="Track Sales AI" />
        <h1>Track Sales AI is restarting</h1>
        <p>We hit a temporary server issue. Please refresh the page; if you were signed in, your work stays saved in the app database.</p>
        <div>
          <a href="/">Go home</a>
          <button onclick="location.reload()">Refresh</button>
        </div>
      </section>
    </main>
  </body>
</html>`;
}