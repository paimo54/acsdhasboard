import express from 'express';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import midtransClient from 'midtrans-client';
import { waGateway } from './whatsapp.js';
import { mtService } from './mikrotik.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const router = express.Router();

// Helper: promisify db methods
const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
    });
});
const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
});
const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
});

// Initialize Midtrans
const getMidtransSnap = async () => {
    const rows = await dbAll('SELECT key, value FROM settings WHERE key IN (?, ?)', ['midtransServerKey', 'midtransIsProduction']);
    const config = {};
    rows?.forEach(r => config[r.key] = r.value);
    const serverKey = config.midtransServerKey || process.env.MIDTRANS_SERVER_KEY;
    const isProd = config.midtransIsProduction === 'true' || process.env.MIDTRANS_IS_PRODUCTION === 'true';
    if (!serverKey) return null;
    return new midtransClient.Snap({ isProduction: isProd, serverKey });
};

// =====================================================
//  PACKAGES
// =====================================================

router.get('/packages', async (req, res) => {
    try {
        const rows = await dbAll('SELECT * FROM packages ORDER BY price ASC');
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/packages', async (req, res) => {
    const { name, speed, price, description, normal_profile, isolir_profile } = req.body;
    if (!name || !speed || !price) return res.status(400).json({ error: 'name, speed, price required' });
    try {
        const result = await dbRun(
            'INSERT INTO packages (name, speed, price, description, normal_profile, isolir_profile) VALUES (?, ?, ?, ?, ?, ?)',
            [name, speed, price, description, normal_profile || 'default', isolir_profile || 'terisolir']
        );
        res.json({ id: result.lastID, message: 'Package created' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/packages/:id', async (req, res) => {
    const { name, speed, price, description, normal_profile, isolir_profile } = req.body;
    try {
        await dbRun(
            'UPDATE packages SET name=?, speed=?, price=?, description=?, normal_profile=?, isolir_profile=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
            [name, speed, price, description, normal_profile || 'default', isolir_profile || 'terisolir', req.params.id]
        );
        res.json({ message: 'Package updated' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/packages/:id', async (req, res) => {
    try {
        const cust = await dbGet('SELECT COUNT(*) as count FROM customers WHERE package_id = ?', [req.params.id]);
        if (cust.count > 0) return res.status(400).json({ error: `Paket masih digunakan oleh ${cust.count} pelanggan` });
        await dbRun('DELETE FROM packages WHERE id = ?', [req.params.id]);
        res.json({ message: 'Package deleted' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// =====================================================
//  CUSTOMERS
// =====================================================

router.get('/customers', async (req, res) => {
    try {
        const { search, status, package_id } = req.query;
        let query = `SELECT c.*, p.name as package_name, p.price as package_price, m.name as mikrotik_name 
                      FROM customers c
                      LEFT JOIN packages p ON c.package_id = p.id
                      LEFT JOIN mikrotiks m ON c.mikrotik_id = m.id WHERE 1=1`;
        const params = [];
        if (search) { query += ` AND (c.name LIKE ? OR c.username_ppp LIKE ? OR c.phone LIKE ?)`; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
        if (status) { query += ` AND c.status = ?`; params.push(status); }
        if (package_id) { query += ` AND c.package_id = ?`; params.push(package_id); }
        query += ' ORDER BY c.created_at DESC';
        const rows = await dbAll(query, params);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/customers/:id', async (req, res) => {
    try {
        const customer = await dbGet(`SELECT c.*, p.name as package_name, p.price as package_price, p.speed as package_speed, m.name as mikrotik_name 
            FROM customers c LEFT JOIN packages p ON c.package_id = p.id LEFT JOIN mikrotiks m ON c.mikrotik_id = m.id WHERE c.id = ?`, [req.params.id]);
        if (!customer) return res.status(404).json({ error: 'Customer not found' });
        const invoices = await dbAll('SELECT * FROM invoices WHERE customer_id = ? ORDER BY created_at DESC', [req.params.id]);
        res.json({ ...customer, invoices });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/customers', async (req, res) => {
    const { name, address, phone, username_ppp, password_ppp, package_id, mikrotik_id } = req.body;
    if (!name || !username_ppp || !package_id || !mikrotik_id) return res.status(400).json({ error: 'name, username_ppp, package_id, mikrotik_id required' });
    try {
        const existing = await dbGet('SELECT id FROM customers WHERE username_ppp = ?', [username_ppp]);
        if (existing) return res.status(400).json({ error: 'Username PPPoE sudah digunakan' });
        const result = await dbRun('INSERT INTO customers (name, address, phone, username_ppp, password_ppp, package_id, mikrotik_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [name, address, phone, username_ppp, password_ppp, package_id, mikrotik_id]);
        res.json({ id: result.lastID, message: 'Customer created' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/customers/:id', async (req, res) => {
    const { name, address, phone, username_ppp, password_ppp, package_id, mikrotik_id } = req.body;
    try {
        await dbRun('UPDATE customers SET name=?, address=?, phone=?, username_ppp=?, password_ppp=?, package_id=?, mikrotik_id=? WHERE id=?',
            [name, address, phone, username_ppp, password_ppp, package_id, mikrotik_id, req.params.id]);
        res.json({ message: 'Customer updated' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/customers/:id', async (req, res) => {
    try {
        const inv = await dbGet('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ?', [req.params.id]);
        if (inv.count > 0) return res.status(400).json({ error: `Pelanggan memiliki ${inv.count} tagihan. Hapus tagihan terlebih dahulu.` });
        await dbRun('DELETE FROM customers WHERE id = ?', [req.params.id]);
        res.json({ message: 'Customer deleted' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Isolir / Unisolir Manual ──
router.post('/customers/:id/isolate', async (req, res) => {
    try {
        const customer = await dbGet('SELECT c.*, m.id as mt_id FROM customers c LEFT JOIN mikrotiks m ON c.mikrotik_id = m.id WHERE c.id = ?', [req.params.id]);
        if (!customer) return res.status(404).json({ error: 'Customer not found' });
        if (customer.status === 'isolated') return res.status(400).json({ error: 'Pelanggan sudah diisolir' });

        // Set MikroTik profile to isolated
        if (customer.mt_id && customer.username_ppp) {
            await mtService.setProfile(customer.mt_id, customer.username_ppp, 'terisolir');
        }
        await dbRun('UPDATE customers SET status = "isolated" WHERE id = ?', [req.params.id]);

        // Notify via WA
        if (customer.phone) {
            waGateway.sendMessage(customer.phone, `⚠️ Yth. ${customer.name}, layanan internet Anda telah diisolir. Silakan hubungi admin atau lakukan pembayaran tagihan Anda.`);
        }
        res.json({ message: 'Customer isolated' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/customers/:id/unisolate', async (req, res) => {
    try {
        const customer = await dbGet('SELECT c.*, m.id as mt_id FROM customers c LEFT JOIN mikrotiks m ON c.mikrotik_id = m.id WHERE c.id = ?', [req.params.id]);
        if (!customer) return res.status(404).json({ error: 'Customer not found' });
        if (customer.status === 'active') return res.status(400).json({ error: 'Pelanggan sudah aktif' });

        // Set MikroTik profile back to default
        if (customer.mt_id && customer.username_ppp) {
            await mtService.setProfile(customer.mt_id, customer.username_ppp, 'default');
        }
        await dbRun('UPDATE customers SET status = "active" WHERE id = ?', [req.params.id]);

        if (customer.phone) {
            waGateway.sendMessage(customer.phone, `✅ Yth. ${customer.name}, layanan internet Anda telah diaktifkan kembali. Terima kasih.`);
        }
        res.json({ message: 'Customer unisolated' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Send WA Reminder per Customer ──
router.post('/customers/:id/remind', async (req, res) => {
    try {
        const customer = await dbGet('SELECT c.*, p.name as package_name FROM customers c LEFT JOIN packages p ON c.package_id = p.id WHERE c.id = ?', [req.params.id]);
        if (!customer) return res.status(404).json({ error: 'Customer not found' });
        if (!customer.phone) return res.status(400).json({ error: 'Pelanggan tidak memiliki nomor telepon' });

        const unpaid = await dbAll('SELECT * FROM invoices WHERE customer_id = ? AND status = "unpaid" ORDER BY due_date ASC', [req.params.id]);
        if (unpaid.length === 0) return res.status(400).json({ error: 'Tidak ada tagihan yang belum dibayar' });

        const total = unpaid.reduce((s, i) => s + i.amount, 0);
        const msg = `📋 *Reminder Tagihan*\n\nYth. ${customer.name},\nAnda memiliki ${unpaid.length} tagihan belum dibayar:\n\nTotal: Rp ${total.toLocaleString('id-ID')}\nJatuh Tempo: ${unpaid[0].due_date}\n\nSilakan segera lakukan pembayaran. Terima kasih.\n\n_${customer.package_name || 'ISP'} Management_`;
        const success = await waGateway.sendMessage(customer.phone, msg);
        res.json({ message: success ? 'Reminder sent' : 'Failed to send', success });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// =====================================================
//  INVOICES
// =====================================================

router.get('/invoices', async (req, res) => {
    try {
        const { status, month } = req.query;
        let query = `SELECT i.*, c.name as customer_name, c.phone as customer_phone FROM invoices i JOIN customers c ON i.customer_id = c.id WHERE 1=1`;
        const params = [];
        if (status) { query += ` AND i.status = ?`; params.push(status); }
        if (month) { query += ` AND strftime('%Y-%m', i.due_date) = ?`; params.push(month); }
        query += ' ORDER BY i.created_at DESC';
        const rows = await dbAll(query, params);
        res.json(rows);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/invoices', async (req, res) => {
    const { customer_id, amount, due_date, description } = req.body;
    if (!customer_id || !amount || !due_date) return res.status(400).json({ error: 'customer_id, amount, due_date required' });
    try {
        const result = await dbRun('INSERT INTO invoices (customer_id, amount, due_date, description) VALUES (?, ?, ?, ?)',
            [customer_id, amount, due_date, description || 'Tagihan Bulanan']);
        res.json({ id: result.lastID, message: 'Invoice created' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/invoices/:id', async (req, res) => {
    try {
        const inv = await dbGet('SELECT * FROM invoices WHERE id = ?', [req.params.id]);
        if (!inv) return res.status(404).json({ error: 'Invoice not found' });
        if (inv.status === 'paid') return res.status(400).json({ error: 'Tidak bisa menghapus tagihan yang sudah lunas' });
        await dbRun('DELETE FROM invoices WHERE id = ?', [req.params.id]);
        res.json({ message: 'Invoice deleted' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Generate Bulk Monthly Invoices ──
router.post('/invoices/generate', async (req, res) => {
    const { due_date, description } = req.body;
    if (!due_date) return res.status(400).json({ error: 'due_date required' });
    try {
        const activeCustomers = await dbAll(`SELECT c.id, c.name, p.price FROM customers c JOIN packages p ON c.package_id = p.id WHERE c.status IN ('active', 'isolated')`);
        if (activeCustomers.length === 0) return res.status(400).json({ error: 'Tidak ada pelanggan aktif' });

        let created = 0;
        let skipped = 0;
        const monthKey = due_date.substring(0, 7); // YYYY-MM

        for (const cust of activeCustomers) {
            // Check if invoice already exists for this month
            const existing = await dbGet(`SELECT id FROM invoices WHERE customer_id = ? AND strftime('%Y-%m', due_date) = ?`, [cust.id, monthKey]);
            if (existing) { skipped++; continue; }
            await dbRun('INSERT INTO invoices (customer_id, amount, due_date, description) VALUES (?, ?, ?, ?)',
                [cust.id, cust.price, due_date, description || `Tagihan Bulanan ${monthKey}`]);
            created++;
        }
        res.json({ message: `Generated ${created} invoices, skipped ${skipped} (already exists)`, created, skipped });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Record Manual Payment (cash/transfer) ──
router.post('/invoices/:id/pay-manual', async (req, res) => {
    const { method } = req.body; // 'cash', 'transfer', 'other'
    try {
        const invoice = await dbGet(`SELECT i.*, c.name, c.phone, c.username_ppp, c.mikrotik_id FROM invoices i JOIN customers c ON i.customer_id = c.id WHERE i.id = ?`, [req.params.id]);
        if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
        if (invoice.status === 'paid') return res.status(400).json({ error: 'Tagihan sudah lunas' });

        await dbRun('UPDATE invoices SET status = "paid", paid_at = CURRENT_TIMESTAMP WHERE id = ?', [req.params.id]);

        // Check if customer was isolated, unisolate if all invoices paid
        const unpaid = await dbGet('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ? AND status = "unpaid"', [invoice.customer_id]);
        if (unpaid.count === 0 && invoice.mikrotik_id && invoice.username_ppp) {
            await mtService.setProfile(invoice.mikrotik_id, invoice.username_ppp, 'default');
            await dbRun('UPDATE customers SET status = "active" WHERE id = ?', [invoice.customer_id]);
        }

        // Notify via WA
        if (invoice.phone) {
            waGateway.sendMessage(invoice.phone, `✅ Pembayaran tagihan #${invoice.id} (Rp ${invoice.amount.toLocaleString('id-ID')}) telah dikonfirmasi via ${method || 'manual'}. Terima kasih, ${invoice.name}!`);
        }
        res.json({ message: 'Payment recorded' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Midtrans Payment Link ──
router.post('/invoices/:id/pay-midtrans', async (req, res) => {
    try {
        const invoice = await dbGet('SELECT i.*, c.name as customer_name, c.phone as customer_phone FROM invoices i JOIN customers c ON i.customer_id = c.id WHERE i.id = ?', [req.params.id]);
        if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
        if (invoice.status === 'paid') return res.status(400).json({ error: 'Tagihan sudah lunas' });

        const snap = await getMidtransSnap();
        if (!snap) return res.status(500).json({ error: 'Midtrans belum dikonfigurasi. Set midtransServerKey di Settings.' });

        const parameter = {
            transaction_details: { order_id: `INV-${invoice.id}-${Date.now()}`, gross_amount: invoice.amount },
            customer_details: { first_name: invoice.customer_name, phone: invoice.customer_phone }
        };
        const transaction = await snap.createTransaction(parameter);
        await dbRun('UPDATE invoices SET midtrans_id = ? WHERE id = ?', [parameter.transaction_details.order_id, invoice.id]);
        res.json(transaction);
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Broadcast WA Reminder to all unpaid ──
router.post('/invoices/broadcast-reminder', async (req, res) => {
    try {
        const unpaidCustomers = await dbAll(`
            SELECT c.id, c.name, c.phone, SUM(i.amount) as total, MIN(i.due_date) as earliest_due, COUNT(i.id) as invoice_count
            FROM invoices i JOIN customers c ON i.customer_id = c.id
            WHERE i.status = 'unpaid' AND c.phone IS NOT NULL AND c.phone != ''
            GROUP BY c.id
        `);
        let sent = 0, failed = 0;
        for (const cust of unpaidCustomers) {
            const msg = `📋 *Reminder Tagihan*\n\nYth. ${cust.name},\nAnda memiliki ${cust.invoice_count} tagihan belum dibayar.\nTotal: Rp ${cust.total.toLocaleString('id-ID')}\nJatuh Tempo: ${cust.earliest_due}\n\nSegera lakukan pembayaran. Terima kasih.`;
            const ok = await waGateway.sendMessage(cust.phone, msg);
            if (ok) sent++; else failed++;
            await new Promise(r => setTimeout(r, 1500)); // delay to avoid spam
        }
        res.json({ message: `Sent ${sent}, failed ${failed}`, sent, failed, total: unpaidCustomers.length });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// =====================================================
//  REPORTS
// =====================================================

router.get('/reports/summary', async (req, res) => {
    try {
        const totalCustomers = await dbGet('SELECT COUNT(*) as count FROM customers');
        const activeCustomers = await dbGet("SELECT COUNT(*) as count FROM customers WHERE status = 'active'");
        const isolatedCustomers = await dbGet("SELECT COUNT(*) as count FROM customers WHERE status = 'isolated'");

        const thisMonth = new Date().toISOString().slice(0, 7);
        const revenueThisMonth = await dbGet(`SELECT COALESCE(SUM(amount),0) as total FROM invoices WHERE status = 'paid' AND strftime('%Y-%m', paid_at) = ?`, [thisMonth]);
        const unpaidTotal = await dbGet(`SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as count FROM invoices WHERE status = 'unpaid'`);
        const overdueCount = await dbGet(`SELECT COUNT(*) as count FROM invoices WHERE status = 'unpaid' AND due_date < date('now')`);

        // Last 6 months revenue
        const monthlyRevenue = await dbAll(`
            SELECT strftime('%Y-%m', paid_at) as month, SUM(amount) as total 
            FROM invoices WHERE status = 'paid' AND paid_at >= date('now', '-6 months')
            GROUP BY month ORDER BY month ASC
        `);

        res.json({
            customers: { total: totalCustomers.count, active: activeCustomers.count, isolated: isolatedCustomers.count },
            revenue: { thisMonth: revenueThisMonth.total, monthlyTrend: monthlyRevenue },
            invoices: { unpaidTotal: unpaidTotal.total, unpaidCount: unpaidTotal.count, overdueCount: overdueCount.count }
        });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Midtrans Webhook (no auth needed) ──
router.post('/webhook/midtrans', async (req, res) => {
    const { order_id, transaction_status } = req.body;
    if (transaction_status === 'settlement' || transaction_status === 'capture') {
        try {
            const invoice = await dbGet('SELECT i.*, c.mikrotik_id, c.username_ppp, c.phone, c.name FROM invoices i JOIN customers c ON i.customer_id = c.id WHERE i.midtrans_id = ?', [order_id]);
            if (invoice) {
                await dbRun('UPDATE invoices SET status = "paid", paid_at = CURRENT_TIMESTAMP WHERE id = ?', [invoice.id]);
                const unpaid = await dbGet('SELECT COUNT(*) as count FROM invoices WHERE customer_id = ? AND status = "unpaid"', [invoice.customer_id]);
                if (unpaid.count === 0 && invoice.mikrotik_id && invoice.username_ppp) {
                    await mtService.setProfile(invoice.mikrotik_id, invoice.username_ppp, 'default');
                    await dbRun('UPDATE customers SET status = "active" WHERE id = ?', [invoice.customer_id]);
                }
                if (invoice.phone) {
                    waGateway.sendMessage(invoice.phone, `✅ Pembayaran tagihan #${invoice.id} telah diterima. Terima kasih, ${invoice.name}!`);
                }
            }
        } catch (e) { console.error('Midtrans webhook error:', e); }
    }
    res.status(200).send('OK');
});

export { router as billingRouter };
