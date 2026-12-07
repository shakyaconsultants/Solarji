/**
 * Universal print helper that works reliably on Desktop browsers,
 * Mobile browsers (Android Chrome / iOS Safari), and PWA standalone mode
 * without triggering popup blockers.
 */
export function printHtmlDocument(html) {
  if (!html) return;

  // Remove any previously created print iframe
  const existing = document.getElementById('solarji-print-iframe');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'solarji-print-iframe';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  // Strip inline auto-print scripts from HTML so we trigger print once cleanly from parent
  const sanitizedHtml = html.replace(
    /<script>[\s\S]*?window\.print\(\)[\s\S]*?<\/script>/gi,
    ''
  );

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      const win = iframe.contentWindow;
      if (!win) return;
      win.focus();
      win.print();
    } catch (err) {
      console.error('Print failed:', err);
    }
  };

  iframe.onload = () => {
    setTimeout(triggerPrint, 250);
  };

  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(sanitizedHtml);
    doc.close();
  }

  // Fallback in case onload doesn't fire on some mobile WebViews
  setTimeout(triggerPrint, 600);

  // Clean up well after print dialog closes
  setTimeout(() => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }, 60000);
}
