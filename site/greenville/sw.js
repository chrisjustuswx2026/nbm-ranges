// SDR Weather Intelligence — service worker (v120)
// Does two things only: lets the page show real system notifications, and opens the dashboard when one is tapped.
// No caching: the dashboard is always the live page.
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim()); });

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const data = e.notification.data || {};
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const here = all.find(c => c.url.indexOf(self.registration.scope) === 0) || all[0];
    // v468 a push can carry a deep link (data.url): this site's pages open it; YouTube, Facebook and the like open directly
    if (data.url) { let url = self.registration.scope;
      try { const u = new URL(data.url, self.registration.scope);
        // v470 YouTube, Facebook and the like open straight from the tap (https and these hosts only)
        if (u.origin !== self.location.origin) { if (u.protocol === "https:" && /(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch|fb\.me|instagram\.com|x\.com|twitter\.com|tiktok\.com|sdrweather\.app|weather\.gov|chrisjustuswx2026\.github\.io)$/i.test(u.hostname)) { await self.clients.openWindow(u.href); return; } }
        else url = u.href; } catch (x) {}
      if (here) { try { await here.focus(); } catch (x) {} here.postMessage({ sdr: "open", url }); return; }
      await self.clients.openWindow(url); return; }
    if (here) { try { await here.focus(); } catch (x) {} here.postMessage({ sdr: "open", pane: data.pane || "overview", target: data.target || "" }); return; }
    // v331: carry "what to open" through a cold start (the page reads ?go= and opens that briefing or report)
    const go = /^#sdrgo-/.test(data.target || "") ? "?go=" + data.target.slice(7) : "";
    const url = self.registration.scope + go + (data.pane ? "#" + data.pane : "");
    await self.clients.openWindow(url);
  })());
});

// a future push service lands here; the page's own notifications don't need it
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "SDR Weather Intelligence", {
    body: d.body || "", icon: "./icons/icon-192.png", badge: "./icons/badge-96.png", tag: d.tag || "sdr", renotify: true, data: { pane: d.pane || "overview", url: d.url || "", title: d.title || "" }
  }));
});
