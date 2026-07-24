/* ==========================================================
   ISP Billing – Frontend Logic (Full Features)
   ========================================================== */

const AUTH_TOKEN = sessionStorage.getItem('auth_token') || '';
const API = { headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${AUTH_TOKEN}` } };

async function apiFetch(url, opts = {}) {
  try {
    const res = await fetch(url, { ...API, ...opts });
    if (res.status === 401 || res.status === 403) { showToast('Akses ditolak. Login ulang.', 'error'); return null; }
    return res;
  } catch (e) { showToast('Koneksi gagal: ' + e.message, 'error'); return null; }
}

// ── State ─────────────────────────────────────────────
let customers = [], packages = [], invoices = [], routers = [], summary = {};

// ── Navigation ────────────────────────────────────────
const tabTitles = { dashboard:'Dashboard', customers:'Pelanggan', packages:'Paket Internet', invoices:'Tagihan', mikrotik:'MikroTik', 'pppoe-monitor':'PPPoE Monitor', 'pppoe-profiles':'PPPoE Profile', whatsapp:'WhatsApp Gateway' };

function switchTab(tabId) {
  document.querySelectorAll('.nav-item[data-tab]').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.querySelector(`.nav-item[data-tab="${tabId}"]`)?.classList.add('active');
  document.getElementById(`tab-${tabId}`)?.classList.add('active');
  document.getElementById('pageTitle').textContent = tabTitles[tabId] || tabId;
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('show');
}

document.querySelectorAll('.nav-item[data-tab]').forEach(tab => {
  tab.addEventListener('click', e => { e.preventDefault(); switchTab(tab.dataset.tab); });
});
document.getElementById('mobileMenuBtn').addEventListener('click', () => { document.getElementById('sidebar').classList.add('open'); document.getElementById('sidebarOverlay').classList.add('show'); });
document.getElementById('sidebarOverlay').addEventListener('click', () => { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebarOverlay').classList.remove('show'); });

// ── Toast ──────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

// ── Modals ─────────────────────────────────────────────
function openModal(id) {
  document.getElementById(id).classList.add('show');
  if (id === 'customerModal') { populateSelect('custPackageSelect', packages, 'name'); populateSelect('custRouterSelect', routers, 'name'); }
  if (id === 'invoiceModal') { populateSelect('invCustomerSelect', customers, 'name'); }
  if (id === 'editCustomerModal') { populateSelect('editCustPackageSelect', packages, 'name'); populateSelect('editCustRouterSelect', routers, 'name'); }
}
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

function populateSelect(selId, items, labelKey) {
  const s = document.getElementById(selId);
  if (!s) return;
  const v = s.value;
  s.innerHTML = '<option value="">Pilih...</option>';
  items.forEach(i => { const o = document.createElement('option'); o.value = i.id; o.textContent = i[labelKey]; s.appendChild(o); });
  if (v) s.value = v;
}

// ── Helpers ────────────────────────────────────────────
const formatRp = n => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
const formatDate = d => d ? new Date(d).toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' }) : '-';
function statusBadge(status) {
  const m = { active:'badge-active', isolated:'badge-isolated', inactive:'badge-inactive', paid:'badge-paid', unpaid:'badge-unpaid', overdue:'badge-overdue' };
  const l = { active:'Aktif', isolated:'Terisolir', inactive:'Non-Aktif', paid:'Lunas', unpaid:'Belum Bayar', overdue:'Jatuh Tempo' };
  return `<span class="badge ${m[status]||'badge-active'}">${l[status]||status}</span>`;
}

// ═══════════════════════════════════════════════════════
//  DATA LOADING
// ═══════════════════════════════════════════════════════

async function loadAll() {
  await Promise.all([loadSummary(), loadCustomers(), loadPackages(), loadInvoices(), loadRouters()]);
  checkWAStatus();
}

async function loadSummary() {
  const res = await apiFetch('/api/billing/reports/summary');
  if (!res) return;
  summary = await res.json();
  renderDashboard();
}

async function loadCustomers() {
  const search = document.getElementById('custSearch')?.value || '';
  const status = document.getElementById('custStatusFilter')?.value || '';
  let url = '/api/billing/customers?';
  if (search) url += `search=${encodeURIComponent(search)}&`;
  if (status) url += `status=${status}&`;
  const res = await apiFetch(url);
  if (!res) return;
  customers = await res.json();
  renderCustomers();
}

async function loadPackages() {
  const res = await apiFetch('/api/billing/packages');
  if (!res) return;
  packages = await res.json();
  renderPackages();
}

async function loadInvoices() {
  const status = document.getElementById('invStatusFilter')?.value || '';
  const month = document.getElementById('invMonthFilter')?.value || '';
  let url = '/api/billing/invoices?';
  if (status) url += `status=${status}&`;
  if (month) url += `month=${month}&`;
  const res = await apiFetch(url);
  if (!res) return;
  invoices = await res.json();
  renderInvoices();
}

async function loadRouters() {
  const res = await apiFetch('/api/mikrotik');
  if (!res) return;
  routers = await res.json();
  renderRouters();
  // Populate router selects for PPPoE pages
  populateRouterSelects();
}

// ═══════════════════════════════════════════════════════
//  RENDER
// ═══════════════════════════════════════════════════════

function renderDashboard() {
  const s = summary;
  document.getElementById('statCustomers').textContent = s.customers?.total || 0;
  document.getElementById('statActive').textContent = s.customers?.active || 0;
  document.getElementById('statIsolated').textContent = s.customers?.isolated || 0;
  document.getElementById('statRevenue').textContent = formatRp(s.revenue?.thisMonth);
  document.getElementById('statUnpaid').textContent = formatRp(s.invoices?.unpaidTotal);
  document.getElementById('statOverdue').textContent = s.invoices?.overdueCount || 0;

  // Connection badge
  const dot = document.querySelector('.badge-dot');
  if (dot) { dot.classList.add('online'); document.getElementById('connectionText').textContent = 'Terhubung'; }

  // Recent invoices
  const riEl = document.getElementById('recentInvoices');
  const latest = invoices.slice(0, 6);
  riEl.innerHTML = latest.length === 0 ? '<div class="empty-state">Belum ada tagihan</div>'
    : `<ul class="mini-list">${latest.map(i => `<li><div><span class="mini-list-name">${i.customer_name||'Pelanggan'}</span><br><span class="mini-list-sub">${formatDate(i.due_date)}</span></div><div style="text-align:right">${formatRp(i.amount)}<br>${statusBadge(i.status)}</div></li>`).join('')}</ul>`;

  // Recent customers
  const rcEl = document.getElementById('recentCustomers');
  const latestC = customers.slice(0, 6);
  rcEl.innerHTML = latestC.length === 0 ? '<div class="empty-state">Belum ada pelanggan</div>'
    : `<ul class="mini-list">${latestC.map(c => `<li><div><span class="mini-list-name">${c.name}</span><br><span class="mini-list-sub">${c.package_name||'-'} • ${c.username_ppp}</span></div>${statusBadge(c.status)}</li>`).join('')}</ul>`;

  // Revenue trend
  renderRevenueTrend(s.revenue?.monthlyTrend || []);
}

function renderRevenueTrend(data) {
  const el = document.getElementById('revenueTrend');
  if (!el || data.length === 0) { if (el) el.innerHTML = '<div class="empty-state">Belum ada data</div>'; return; }
  const max = Math.max(...data.map(d => d.total));
  el.innerHTML = `<div class="chart-bars">${data.map(d => {
    const pct = max > 0 ? (d.total / max * 100) : 0;
    return `<div class="chart-bar-col"><div class="chart-bar" style="height:${pct}%"><span class="chart-bar-tip">${formatRp(d.total)}</span></div><span class="chart-bar-label">${d.month.slice(5)}</span></div>`;
  }).join('')}</div>`;
}

function renderCustomers() {
  const body = document.getElementById('customersBody');
  if (customers.length === 0) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada data</td></tr>'; return; }
  body.innerHTML = customers.map(c => `<tr>
    <td><strong>${c.name}</strong><br><span class="text-muted">${c.address||'-'}</span></td>
    <td><code class="code-tag">${c.username_ppp}</code></td>
    <td>${c.package_name||'-'}<br><span class="text-muted">${formatRp(c.package_price)}/bln</span></td>
    <td>${c.mikrotik_name||'-'}</td>
    <td>${c.phone||'-'}</td>
    <td>${statusBadge(c.status)}</td>
    <td><div class="action-group">
      <button class="btn btn-xs btn-outline" onclick="viewCustomer(${c.id})" title="Detail">📋</button>
      <button class="btn btn-xs btn-outline" onclick="editCustomer(${c.id})" title="Edit">✏️</button>
      ${c.status==='active' ? `<button class="btn btn-xs btn-amber" onclick="isolateCustomer(${c.id})" title="Isolir">🔒</button>` : ''}
      ${c.status==='isolated' ? `<button class="btn btn-xs btn-green-sm" onclick="unisolateCustomer(${c.id})" title="Buka Isolir">🔓</button>` : ''}
      <button class="btn btn-xs btn-outline" onclick="remindCustomer(${c.id})" title="Kirim Reminder WA">💬</button>
      <button class="btn btn-xs btn-danger" onclick="deleteCustomer(${c.id})" title="Hapus">🗑</button>
    </div></td>
  </tr>`).join('');
}

function renderPackages() {
  const body = document.getElementById('packagesBody');
  if (packages.length === 0) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Belum ada paket. Klik "Tambah Paket" untuk membuat.</td></tr>'; return; }
  body.innerHTML = packages.map(p => `<tr>
    <td><strong>${p.name}</strong></td>
    <td><code class="code-tag">${p.speed}</code></td>
    <td class="font-bold">${formatRp(p.price)}<span class="text-muted"> /bln</span></td>
    <td><span class="badge badge-active">${p.normal_profile || 'default'}</span></td>
    <td><span class="badge badge-isolated">${p.isolir_profile || 'terisolir'}</span></td>
    <td>${p.description || '-'}</td>
    <td><div class="action-group">
      <button class="btn btn-xs btn-outline" onclick="editPackage(${p.id})" title="Edit">✏️</button>
      <button class="btn btn-xs btn-danger" onclick="deletePackage(${p.id})" title="Hapus">🗑</button>
    </div></td>
  </tr>`).join('');
}

function renderInvoices() {
  const body = document.getElementById('invoicesBody');
  if (invoices.length === 0) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada tagihan</td></tr>'; return; }
  body.innerHTML = invoices.map(i => {
    const overdue = i.status === 'unpaid' && new Date(i.due_date) < new Date();
    const displayStatus = overdue ? 'overdue' : i.status;
    return `<tr class="${overdue?'row-overdue':''}">
      <td>#${i.id}</td>
      <td><strong>${i.customer_name||'-'}</strong></td>
      <td class="font-bold">${formatRp(i.amount)}</td>
      <td>${formatDate(i.due_date)}</td>
      <td>${i.paid_at ? formatDate(i.paid_at) : '-'}</td>
      <td>${statusBadge(displayStatus)}</td>
      <td><div class="action-group">
        ${i.status==='unpaid' ? `<button class="btn btn-xs btn-green-sm" onclick="payManual(${i.id})" title="Bayar Manual">💵</button>` : ''}
        ${i.status==='unpaid' ? `<button class="btn btn-xs btn-outline" onclick="payMidtrans(${i.id})" title="Bayar via Midtrans">💳</button>` : ''}
        ${i.status==='unpaid' ? `<button class="btn btn-xs btn-danger" onclick="deleteInvoice(${i.id})" title="Hapus">🗑</button>` : ''}
      </div></td>
    </tr>`;
  }).join('');
}

function renderRouters() {
  const grid = document.getElementById('routersGrid');
  if (routers.length === 0) { grid.innerHTML = '<div class="empty-state">Belum ada router.</div>'; return; }
  grid.innerHTML = routers.map(r => `<div class="router-card">
    <div class="router-name">${r.name}</div>
    <div class="router-info"><span><strong>Host</strong> ${r.host}</span><span><strong>Port</strong> ${r.port}</span><span><strong>User</strong> ${r.username}</span></div>
    <div class="router-actions">
      <button class="btn btn-sm btn-outline" onclick="testRouter(${r.id})">🔌 Test</button>
      <button class="btn btn-sm btn-danger" onclick="deleteRouter(${r.id})">🗑 Hapus</button>
    </div>
  </div>`).join('');
}

// ═══════════════════════════════════════════════════════
//  CUSTOMER ACTIONS
// ═══════════════════════════════════════════════════════

async function submitCustomer(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await apiFetch('/api/billing/customers', { method:'POST', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Pelanggan ditambahkan','success'); closeModal('customerModal'); e.target.reset(); loadCustomers(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function editCustomer(id) {
  const c = customers.find(x => x.id === id);
  if (!c) return;
  openModal('editCustomerModal');
  document.getElementById('editCustId').value = c.id;
  document.getElementById('editCustName').value = c.name;
  document.getElementById('editCustPhone').value = c.phone || '';
  document.getElementById('editCustAddress').value = c.address || '';
  document.getElementById('editCustUsername').value = c.username_ppp;
  document.getElementById('editCustPassword').value = c.password_ppp || '';
  setTimeout(() => {
    document.getElementById('editCustPackageSelect').value = c.package_id || '';
    document.getElementById('editCustRouterSelect').value = c.mikrotik_id || '';
  }, 100);
}

async function submitEditCustomer(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const id = data.id; delete data.id;
  const res = await apiFetch(`/api/billing/customers/${id}`, { method:'PUT', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Pelanggan diupdate','success'); closeModal('editCustomerModal'); loadCustomers(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function deleteCustomer(id) {
  if (!confirm('Yakin hapus pelanggan ini?')) return;
  const res = await apiFetch(`/api/billing/customers/${id}`, { method:'DELETE' });
  if (res?.ok) { showToast('Pelanggan dihapus','success'); loadCustomers(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function isolateCustomer(id) {
  if (!confirm('Isolir pelanggan ini? Koneksi internet akan dihentikan.')) return;
  const res = await apiFetch(`/api/billing/customers/${id}/isolate`, { method:'POST' });
  if (res?.ok) { showToast('Pelanggan diisolir','success'); loadCustomers(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function unisolateCustomer(id) {
  if (!confirm('Buka isolir pelanggan ini?')) return;
  const res = await apiFetch(`/api/billing/customers/${id}/unisolate`, { method:'POST' });
  if (res?.ok) { showToast('Isolir dibuka','success'); loadCustomers(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function remindCustomer(id) {
  if (!confirm('Kirim reminder tagihan via WhatsApp?')) return;
  const res = await apiFetch(`/api/billing/customers/${id}/remind`, { method:'POST' });
  if (res?.ok) { showToast('Reminder terkirim','success'); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function viewCustomer(id) {
  const res = await apiFetch(`/api/billing/customers/${id}`);
  if (!res) return;
  const c = await res.json();
  const el = document.getElementById('customerDetailBody');
  el.innerHTML = `
    <div class="detail-grid">
      <div class="detail-info">
        <h3>${c.name}</h3>
        <div class="detail-rows">
          <div><strong>Username PPPoE:</strong> <code class="code-tag">${c.username_ppp}</code></div>
          <div><strong>Paket:</strong> ${c.package_name||'-'} (${c.package_speed||'-'})</div>
          <div><strong>Harga:</strong> ${formatRp(c.package_price)}/bulan</div>
          <div><strong>Router:</strong> ${c.mikrotik_name||'-'}</div>
          <div><strong>Telepon:</strong> ${c.phone||'-'}</div>
          <div><strong>Alamat:</strong> ${c.address||'-'}</div>
          <div><strong>Status:</strong> ${statusBadge(c.status)}</div>
          <div><strong>Terdaftar:</strong> ${formatDate(c.created_at)}</div>
        </div>
      </div>
    </div>
    <h4 style="margin:16px 0 8px">Riwayat Tagihan (${c.invoices?.length||0})</h4>
    ${c.invoices?.length ? `<table class="data-table"><thead><tr><th>#</th><th>Jumlah</th><th>Jatuh Tempo</th><th>Dibayar</th><th>Status</th></tr></thead><tbody>
      ${c.invoices.map(i => `<tr><td>#${i.id}</td><td>${formatRp(i.amount)}</td><td>${formatDate(i.due_date)}</td><td>${i.paid_at?formatDate(i.paid_at):'-'}</td><td>${statusBadge(i.status)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty-state">Belum ada tagihan</div>'}`;
  openModal('customerDetailModal');
}

// ═══════════════════════════════════════════════════════
//  PACKAGE ACTIONS
// ═══════════════════════════════════════════════════════

async function submitPackage(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await apiFetch('/api/billing/packages', { method:'POST', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Paket ditambahkan','success'); closeModal('packageModal'); e.target.reset(); loadPackages(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function editPackage(id) {
  const p = packages.find(x => x.id === id);
  if (!p) return;
  openModal('editPackageModal');
  document.getElementById('editPkgId').value = p.id;
  document.getElementById('editPkgName').value = p.name;
  document.getElementById('editPkgSpeed').value = p.speed;
  document.getElementById('editPkgPrice').value = p.price;
  document.getElementById('editPkgDesc').value = p.description || '';
  document.getElementById('editPkgNormal').value = p.normal_profile || 'default';
  document.getElementById('editPkgIsolir').value = p.isolir_profile || 'terisolir';
}

async function submitEditPackage(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const id = data.id; delete data.id;
  const res = await apiFetch(`/api/billing/packages/${id}`, { method:'PUT', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Paket diupdate','success'); closeModal('editPackageModal'); loadPackages(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function deletePackage(id) {
  if (!confirm('Hapus paket ini?')) return;
  const res = await apiFetch(`/api/billing/packages/${id}`, { method:'DELETE' });
  if (res?.ok) { showToast('Paket dihapus','success'); loadPackages(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

// ═══════════════════════════════════════════════════════
//  INVOICE ACTIONS
// ═══════════════════════════════════════════════════════

async function submitInvoice(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await apiFetch('/api/billing/invoices', { method:'POST', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Tagihan dibuat','success'); closeModal('invoiceModal'); e.target.reset(); loadInvoices(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function generateBulkInvoices() {
  const dueDate = document.getElementById('bulkDueDate').value;
  if (!dueDate) { showToast('Pilih tanggal jatuh tempo','error'); return; }
  if (!confirm(`Generate tagihan untuk SEMUA pelanggan aktif dengan jatuh tempo ${dueDate}?`)) return;
  const res = await apiFetch('/api/billing/invoices/generate', { method:'POST', body:JSON.stringify({ due_date: dueDate }) });
  if (res?.ok) { const data = await res.json(); showToast(`${data.created} tagihan dibuat, ${data.skipped} dilewati`,'success'); closeModal('bulkInvoiceModal'); loadInvoices(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function payManual(id) {
  const method = prompt('Metode pembayaran:\n1. cash\n2. transfer\n3. other\n\nKetik metode:', 'cash');
  if (!method) return;
  const res = await apiFetch(`/api/billing/invoices/${id}/pay-manual`, { method:'POST', body:JSON.stringify({ method }) });
  if (res?.ok) { showToast('Pembayaran dicatat & notifikasi terkirim','success'); loadInvoices(); loadSummary(); loadCustomers(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function payMidtrans(id) {
  const res = await apiFetch(`/api/billing/invoices/${id}/pay-midtrans`, { method:'POST' });
  if (res?.ok) { const data = await res.json(); if (data.redirect_url) { window.open(data.redirect_url,'_blank'); showToast('Halaman Midtrans dibuka','info'); } else { showToast('Token: '+(data.token||'OK'),'info'); } }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function deleteInvoice(id) {
  if (!confirm('Hapus tagihan ini?')) return;
  const res = await apiFetch(`/api/billing/invoices/${id}`, { method:'DELETE' });
  if (res?.ok) { showToast('Tagihan dihapus','success'); loadInvoices(); loadSummary(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

async function broadcastReminder() {
  if (!confirm('Kirim reminder WhatsApp ke SEMUA pelanggan yang memiliki tagihan belum dibayar?')) return;
  showToast('Mengirim broadcast...','info');
  const res = await apiFetch('/api/billing/invoices/broadcast-reminder', { method:'POST' });
  if (res?.ok) { const data = await res.json(); showToast(`Terkirim: ${data.sent}, Gagal: ${data.failed}`,'success'); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

// ═══════════════════════════════════════════════════════
//  MIKROTIK ACTIONS
// ═══════════════════════════════════════════════════════

async function submitMikrotik(e) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await apiFetch('/api/mikrotik', { method:'POST', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Router ditambahkan','success'); closeModal('mikrotikModal'); e.target.reset(); loadRouters(); }
  else { showToast('Gagal','error'); }
}

async function testRouter(id) {
  showToast('Testing...','info');
  const res = await apiFetch(`/api/mikrotik/test/${id}`, { method:'POST' });
  if (res?.ok) { const d = await res.json(); showToast(d.success ? `Berhasil! Identity: ${d.data?.name||'✓'}` : `Gagal: ${d.error}`, d.success?'success':'error'); }
  else showToast('Gagal test','error');
}

async function deleteRouter(id) {
  if (!confirm('Hapus router?')) return;
  const res = await apiFetch(`/api/mikrotik/${id}`, { method:'DELETE' });
  if (res?.ok) { showToast('Router dihapus','success'); loadRouters(); }
  else showToast('Gagal','error');
}

// ═══════════════════════════════════════════════════════
//  WHATSAPP
// ═══════════════════════════════════════════════════════

async function checkWAStatus() {
  const area = document.getElementById('waStatusArea');
  try {
    const res = await apiFetch('/api/whatsapp/status');
    if (!res) return;
    const data = await res.json();
    if (data.status === 'connected') {
      area.innerHTML = `<div class="wa-connected"><div class="wa-connected-icon"><svg width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg></div><span class="wa-connected-text">WhatsApp Terhubung</span><button class="btn btn-sm btn-danger" onclick="logoutWA()">Logout</button></div>`;
    } else if (data.status === 'qr' && data.qrCode) {
      area.innerHTML = `<div class="wa-qr-container"><p style="color:var(--text-secondary)">Scan QR Code dengan WhatsApp:</p><img src="${data.qrCode}" alt="QR"/><button class="btn btn-sm btn-outline" onclick="checkWAStatus()">Refresh QR</button></div>`;
    } else {
      area.innerHTML = `<div class="wa-status-indicator"><div class="wa-spinner"></div><span>Menunggu koneksi...</span><button class="btn btn-sm btn-outline" onclick="checkWAStatus()" style="margin-top:8px">Refresh</button></div>`;
    }
  } catch { area.innerHTML = `<div class="wa-status-indicator"><span style="color:var(--red)">Gagal terhubung</span><button class="btn btn-sm btn-outline" onclick="checkWAStatus()" style="margin-top:8px">Coba Lagi</button></div>`; }
}

async function logoutWA() { if (!confirm('Logout WhatsApp?')) return; await apiFetch('/api/whatsapp/logout',{method:'POST'}); showToast('Logout OK','success'); checkWAStatus(); }

async function sendTestWA() {
  const to = document.getElementById('waTo').value.trim();
  const message = document.getElementById('waMessage').value.trim();
  if (!to||!message) { showToast('Isi nomor dan pesan','error'); return; }
  const res = await apiFetch('/api/whatsapp/send', { method:'POST', body:JSON.stringify({to,message}) });
  if (res?.ok) { showToast('Pesan terkirim','success'); document.getElementById('waMessage').value=''; }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal','error'); }
}

// Auto-refresh WA
setInterval(() => { if (document.getElementById('tab-whatsapp')?.classList.contains('active')) checkWAStatus(); }, 15000);

// Auto-refresh PPPoE monitor
setInterval(() => { if (document.getElementById('tab-pppoe-monitor')?.classList.contains('active')) loadPPPoEActive(); }, 10000);

// ═══════════════════════════════════════════════════════
//  PPPoE MONITOR
// ═══════════════════════════════════════════════════════

function populateRouterSelects() {
  ['pppoeRouterSelect', 'profileRouterSelect'].forEach(selId => {
    const s = document.getElementById(selId);
    if (!s) return;
    const v = s.value;
    s.innerHTML = '<option value="">Pilih Router...</option>';
    routers.forEach(r => { const o = document.createElement('option'); o.value = r.id; o.textContent = r.name; s.appendChild(o); });
    if (v) s.value = v;
  });
}

async function loadPPPoEActive() {
  const routerId = document.getElementById('pppoeRouterSelect')?.value;
  const body = document.getElementById('pppoeActiveBody');
  const statsEl = document.getElementById('pppoeStats');
  if (!routerId) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Pilih router untuk melihat koneksi aktif</td></tr>'; statsEl.innerHTML = ''; return; }

  body.innerHTML = '<tr><td colspan="7" class="empty-state">⏳ Memuat dari MikroTik...</td></tr>';
  const res = await apiFetch(`/api/mikrotik/pppoe/active/${routerId}`);
  if (!res) return;

  let data;
  if (res.ok) {
    data = await res.json();
  } else {
    const err = await res.json().catch(() => ({}));
    body.innerHTML = `<tr><td colspan="7" class="empty-state" style="color:var(--red)">❌ ${err.error || 'Gagal terhubung ke router'}</td></tr>`;
    statsEl.innerHTML = '';
    return;
  }

  // Stats bar
  statsEl.innerHTML = `<div class="pppoe-stats-bar">
    <div class="pppoe-stat-item stat-green"><span class="pppoe-stat-num">${data.length}</span><span class="pppoe-stat-label">Online</span></div>
  </div>`;

  if (data.length === 0) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada koneksi aktif</td></tr>'; return; }

  body.innerHTML = data.map(c => `<tr>
    <td><strong>${c.name || '-'}</strong></td>
    <td>${c.service || '-'}</td>
    <td><code class="code-tag">${c['caller-id'] || '-'}</code></td>
    <td>${c.address || '-'}</td>
    <td><span class="badge badge-active">${c.uptime || '-'}</span></td>
    <td>${c.encoding || '-'}</td>
    <td><button class="btn btn-xs btn-danger" onclick="kickPPPoE('${routerId}','${c['.id']}','${c.name}')" title="Disconnect">⛔</button></td>
  </tr>`).join('');
}

async function kickPPPoE(routerId, connId, username) {
  if (!confirm(`Disconnect user "${username}"?`)) return;
  const res = await apiFetch(`/api/mikrotik/pppoe/kick/${routerId}/${connId}`, { method:'POST' });
  if (res?.ok) { showToast(`${username} disconnected`, 'success'); loadPPPoEActive(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal', 'error'); }
}

// ═══════════════════════════════════════════════════════
//  PPPoE PROFILES
// ═══════════════════════════════════════════════════════

let pppoeProfiles = [];

async function loadPPPoEProfiles() {
  const routerId = document.getElementById('profileRouterSelect')?.value;
  const body = document.getElementById('pppoeProfilesBody');
  if (!routerId) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Pilih router untuk melihat PPPoE profiles</td></tr>'; return; }

  body.innerHTML = '<tr><td colspan="7" class="empty-state">⏳ Memuat dari MikroTik...</td></tr>';
  const res = await apiFetch(`/api/mikrotik/pppoe/profiles/${routerId}`);
  if (!res) return;

  if (res.ok) {
    pppoeProfiles = await res.json();
  } else {
    const err = await res.json().catch(() => ({}));
    body.innerHTML = `<tr><td colspan="7" class="empty-state" style="color:var(--red)">❌ ${err.error || 'Gagal'}</td></tr>`;
    return;
  }

  if (pppoeProfiles.length === 0) { body.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada profile</td></tr>'; return; }

  body.innerHTML = pppoeProfiles.map(p => `<tr>
    <td><strong>${p.name || '-'}</strong></td>
    <td>${p['local-address'] || '-'}</td>
    <td>${p['remote-address'] || '-'}</td>
    <td><code class="code-tag">${p['rate-limit'] || 'unlimited'}</code></td>
    <td>${p['parent-queue'] || 'none'}</td>
    <td>${p['dns-server'] || '-'}</td>
    <td><div class="action-group">
      <button class="btn btn-xs btn-outline" onclick="editPPPoEProfile('${p['.id']}')" title="Edit">✏️</button>
      ${p.name !== 'default' ? `<button class="btn btn-xs btn-danger" onclick="deletePPPoEProfile('${p['.id']}','${p.name}')" title="Hapus">🗑</button>` : ''}
    </div></td>
  </tr>`).join('');
}

async function submitPPPoEProfile(e) {
  e.preventDefault();
  const routerId = document.getElementById('profileRouterSelect')?.value;
  if (!routerId) { showToast('Pilih router terlebih dahulu', 'error'); return; }
  const data = Object.fromEntries(new FormData(e.target));
  // Remove empty values
  Object.keys(data).forEach(k => { if (!data[k]) delete data[k]; });
  const res = await apiFetch(`/api/mikrotik/pppoe/profiles/${routerId}`, { method:'POST', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Profile dibuat', 'success'); closeModal('pppoeProfileModal'); e.target.reset(); loadPPPoEProfiles(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal', 'error'); }
}

function editPPPoEProfile(profileId) {
  const p = pppoeProfiles.find(x => x['.id'] === profileId);
  if (!p) return;
  openModal('editPPPoEProfileModal');
  document.getElementById('editProfileId').value = p['.id'];
  document.getElementById('editProfileName').value = p.name || '';
  document.getElementById('editProfileLocal').value = p['local-address'] || '';
  document.getElementById('editProfileRemote').value = p['remote-address'] || '';
  document.getElementById('editProfileRate').value = p['rate-limit'] || '';
  document.getElementById('editProfileParent').value = p['parent-queue'] || '';
  document.getElementById('editProfileDNS').value = p['dns-server'] || '';
  document.getElementById('editProfileOnlyOne').value = p['only-one'] || 'default';
}

async function submitEditPPPoEProfile(e) {
  e.preventDefault();
  const routerId = document.getElementById('profileRouterSelect')?.value;
  if (!routerId) { showToast('Pilih router', 'error'); return; }
  const data = Object.fromEntries(new FormData(e.target));
  const profileId = data._id; delete data._id;
  Object.keys(data).forEach(k => { if (!data[k]) delete data[k]; });
  const res = await apiFetch(`/api/mikrotik/pppoe/profiles/${routerId}/${profileId}`, { method:'PATCH', body:JSON.stringify(data) });
  if (res?.ok) { showToast('Profile diupdate', 'success'); closeModal('editPPPoEProfileModal'); loadPPPoEProfiles(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal', 'error'); }
}

async function deletePPPoEProfile(profileId, name) {
  const routerId = document.getElementById('profileRouterSelect')?.value;
  if (!routerId) return;
  if (!confirm(`Hapus profile "${name}"?`)) return;
  const res = await apiFetch(`/api/mikrotik/pppoe/profiles/${routerId}/${profileId}`, { method:'DELETE' });
  if (res?.ok) { showToast('Profile dihapus', 'success'); loadPPPoEProfiles(); }
  else { const err = await res?.json().catch(()=>({})); showToast(err.error||'Gagal', 'error'); }
}

// ── Search/Filter debounce ────────────────────────────
let custSearchTimer;
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('custSearch')?.addEventListener('input', () => { clearTimeout(custSearchTimer); custSearchTimer = setTimeout(loadCustomers, 400); });
  document.getElementById('custStatusFilter')?.addEventListener('change', loadCustomers);
  document.getElementById('invStatusFilter')?.addEventListener('change', loadInvoices);
  document.getElementById('invMonthFilter')?.addEventListener('change', loadInvoices);
  loadAll();
});
