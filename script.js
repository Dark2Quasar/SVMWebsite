// Common UI helpers: menu toggle and active link highlighting
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav');
  if (toggle) {
    // initialize aria state
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('show');
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }

  // Close menu when clicking outside
  document.addEventListener('click', (e) => {
    if (nav.classList.contains('show') && !nav.contains(e.target) && !toggle.contains(e.target)) {
      nav.classList.remove('show');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }
  });

  // Handle dropdown toggle on mobile
  const dropdownTriggers = document.querySelectorAll('.nav-dropdown > a');
  dropdownTriggers.forEach(trigger => {
    trigger.addEventListener('click', (e) => {
      // Only prevent default and toggle on mobile
      if (window.innerWidth <= 1024) {
        e.preventDefault();
        trigger.parentElement.classList.toggle('show');
      }
    });
  });

  // Close dropdown when a link is clicked
  const dropdownLinks = document.querySelectorAll('.dropdown-menu a');
  dropdownLinks.forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-dropdown').forEach(d => d.classList.remove('show'));
      nav.classList.remove('show');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    });
  });

  const links = document.querySelectorAll('.nav a:not(.nav-dropdown > a)');
  const path = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  links.forEach(a => {
    const href = (a.getAttribute('href') || '').split('/').pop().toLowerCase();
    if (href === path) a.classList.add('active');
  });
  links.forEach(a => a.setAttribute('aria-current', a.classList.contains('active') ? 'page' : 'false'));
});

// Small helper to show admin sidebar on admin pages (if present)
function activateAdminSidebar() {
  const main = document.querySelector('main.layout');
  if (!main) return;
  // only add 'has-sidebar' if there is an actual sidebar element on the page
  if (document.body.classList.contains('admin-page') && document.querySelector('.sidebar')) { main.classList.add('has-sidebar'); }
}
activateAdminSidebar();

/* Global loader helpers */
function _ensureGlobalLoader() {
  if (document.getElementById('globalLoader')) return document.getElementById('globalLoader');
  const g = document.createElement('div'); g.id = 'globalLoader'; g.setAttribute('aria-live', 'polite'); g.setAttribute('aria-hidden', 'true');
  const box = document.createElement('div'); box.className = 'loader-box';
  const s = document.createElement('span'); s.className = 'spinner';
  const msg = document.createElement('div'); msg.className = 'loader-msg'; msg.textContent = 'Loading'; box.appendChild(s); box.appendChild(msg); g.appendChild(box);
  document.body.appendChild(g);
  return g;
}

function showLoader(message = 'Loading', { timeout } = {}) {
  const g = _ensureGlobalLoader(); g.querySelector('.loader-msg').textContent = message || 'Loading'; g.classList.add('show'); g.setAttribute('aria-hidden', 'false');
  if (timeout && typeof timeout === 'number') {
    setTimeout(() => { try { g.classList.remove('show'); g.setAttribute('aria-hidden', 'true'); } catch (e) { } }, timeout);
  }
}

function hideLoader() { const g = document.getElementById('globalLoader'); if (!g) return; g.classList.remove('show'); g.setAttribute('aria-hidden', 'true'); }

function insertInlineSpinner(container) { if (!container) return null; const sp = document.createElement('span'); sp.className = 'inline-spinner'; container.appendChild(sp); return sp; }

function removeInlineSpinner(sp) { try { sp && sp.parentNode && sp.parentNode.removeChild(sp); } catch (e) { } }

/* File viewer (images, pdfs, text) - single global instance */
function _ensureFileViewer() {
  if (document.getElementById('fileViewerOverlay')) return document.getElementById('fileViewerOverlay');
  const o = document.createElement('div'); o.id = 'fileViewerOverlay'; o.className = 'file-viewer-overlay'; o.setAttribute('aria-hidden', 'true');
  const vw = document.createElement('div'); vw.className = 'file-viewer';
  const header = document.createElement('div'); header.className = 'fv-header';
  const title = document.createElement('div'); title.className = 'fv-title'; title.textContent = '';
  const actions = document.createElement('div'); actions.className = 'fv-actions';
  const btnClose = document.createElement('button'); btnClose.className = 'btn small ghost'; btnClose.textContent = 'Close'; btnClose.addEventListener('click', hideFileViewer);
  const btnDownload = document.createElement('a'); btnDownload.className = 'btn small'; btnDownload.textContent = 'Download'; btnDownload.setAttribute('download', ''); btnDownload.target = '_blank';
  actions.appendChild(btnDownload); actions.appendChild(btnClose);
  header.appendChild(title); header.appendChild(actions);
  const body = document.createElement('div'); body.className = 'fv-body';
  vw.appendChild(header); vw.appendChild(body); o.appendChild(vw); document.body.appendChild(o);
  // keyboard close
  o.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') hideFileViewer(); });
  return o;
}

function showFileViewer(url, fileType, name) {
  const overlay = _ensureFileViewer(); const box = overlay.querySelector('.file-viewer'); const title = overlay.querySelector('.fv-title'); const actions = overlay.querySelector('.fv-actions'); const body = overlay.querySelector('.fv-body');
  title.textContent = name || url.split('/').pop(); const dl = actions.querySelector('a'); dl.href = url; dl.setAttribute('download', '');
  body.innerHTML = '';
  overlay.classList.add('show'); overlay.setAttribute('aria-hidden', 'false');
  // choose viewer based on extension
  const ext = (fileType || (url.split('.').pop() || '')).toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
    const img = document.createElement('img'); img.src = url; img.alt = name || 'image';
    img.addEventListener('load', () => { }); body.appendChild(img); return;
  }
  if (ext === 'pdf') {
    showLoader('Loading document...');
    const iframe = document.createElement('iframe'); iframe.src = url; iframe.onload = () => { hideLoader(); };
    body.appendChild(iframe); return;
  }
  // DOCX preview via server-side conversion (mammoth)
  if (ext === 'docx' || ext === 'doc') {
    showLoader('Preparing document preview...');
    fetch('/api/preview?file=' + encodeURIComponent(url)).then(r => { if (!r.ok) throw new Error('Preview failed'); return r.json(); })
      .then(data => {
        hideLoader();
        if (data.type === 'html') {
          const wrap = document.createElement('div'); wrap.className = 'docx-preview'; wrap.innerHTML = data.html || '<p>No preview available</p>';
          body.appendChild(wrap);
        } else if (data.type === 'text') {
          const pre = document.createElement('pre'); pre.textContent = data.content || '';
          body.appendChild(pre);
        } else {
          const p = document.createElement('p'); p.textContent = 'Cannot preview this file. Use download to open it.'; body.appendChild(p);
        }
      }).catch(e => { hideLoader(); const p = document.createElement('p'); p.textContent = 'Cannot preview this file. Use download to open it.'; body.appendChild(p); });
    return;
  }
  // fallback: try to fetch text and show in pre
  showLoader('Loading...'); fetch(url).then(r => { if (!r.ok) throw new Error('Fetch failed'); return r.text(); }).then(txt => { hideLoader(); const pre = document.createElement('pre'); pre.textContent = txt; body.appendChild(pre); }).catch(e => { hideLoader(); const p = document.createElement('p'); p.textContent = 'Cannot preview this file. Use download to open it.'; body.appendChild(p); });
}

function hideFileViewer() { const o = document.getElementById('fileViewerOverlay'); if (!o) return; o.classList.remove('show'); o.setAttribute('aria-hidden', 'true'); const body = o.querySelector('.fv-body'); if (body) body.innerHTML = ''; }

// expose globally
window.showFileViewer = window.showFileViewer || showFileViewer;
window.hideFileViewer = window.hideFileViewer || hideFileViewer;

// admin-nav active link by hash
document.addEventListener('DOMContentLoaded', () => {
  if (!document.body.classList.contains('admin-page')) return;
  const adminLinks = document.querySelectorAll('.admin-nav a, .admin-toolbar a');
  function setActiveHash() {
    const h = location.hash || '#upload';
    adminLinks.forEach(a => {
      const isActive = a.getAttribute('href') === h;
      a.classList.toggle('active', isActive);
      a.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
  }
  adminLinks.forEach(a => a.addEventListener('click', () => setTimeout(setActiveHash, 50)));
  setActiveHash();
});

// Hostel Admission Form Handler
document.addEventListener('DOMContentLoaded', () => {
  const hostelForm = document.getElementById('hostelForm');
  if (!hostelForm) return;

  hostelForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(hostelForm);
    const data = Object.fromEntries(formData);

    try {
      showLoader('Submitting your application...');

      const response = await fetch('/api/hostel-admission', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data)
      });

      hideLoader();

      const messageDiv = document.getElementById('formMessage');

      if (response.ok) {
        messageDiv.className = 'form-message success';
        messageDiv.textContent = '✓ Application submitted successfully! We will contact you soon.';
        messageDiv.style.display = 'block';
        hostelForm.reset();
        window.scrollTo({ top: messageDiv.offsetTop - 100, behavior: 'smooth' });
      } else {
        const error = await response.json();
        messageDiv.className = 'form-message error';
        messageDiv.textContent = '✕ Error: ' + (error.message || 'Failed to submit application');
        messageDiv.style.display = 'block';
      }
    } catch (error) {
      hideLoader();
      const messageDiv = document.getElementById('formMessage');
      messageDiv.className = 'form-message error';
      messageDiv.textContent = '✕ Error: ' + error.message;
      messageDiv.style.display = 'block';
      console.error('Form submission error:', error);
    }
  });

  // Phone number validation
  const phoneInputs = hostelForm.querySelectorAll('input[type="tel"]');
  phoneInputs.forEach(input => {
    input.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
    });
  });

  // Pincode validation
  const pincodeInput = hostelForm.querySelector('input[name="pincode"]');
  if (pincodeInput) {
    pincodeInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
    });
  }
});
