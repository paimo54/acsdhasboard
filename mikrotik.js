import express from 'express';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import axios from 'axios';
import https from 'https';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const router = express.Router();

// Helper to interact with MikroTik REST API (RouterOS v7)
class MikroTikService {
    async getClient(routerId) {
        return new Promise((resolve, reject) => {
            db.get('SELECT * FROM mikrotiks WHERE id = ?', [routerId], (err, row) => {
                if (err || !row) return reject(new Error('Router not found'));
                resolve(row);
            });
        });
    }

    async testConnection(config) {
        try {
            const url = `https://${config.host}:${config.port || 443}/rest/system/identity`;
            const response = await axios.get(url, {
                auth: {
                    username: config.username,
                    password: config.password
                },
                httpsAgent: new https.Agent({ rejectUnauthorized: false }),
                timeout: 5000
            });
            return { success: true, data: response.data };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async setProfile(routerId, pppoeUser, profileName) {
        const config = await this.getClient(routerId);
        try {
            const url = `https://${config.host}:${config.port || 443}/rest/ppp/secret`;
            const findRes = await axios.get(`${url}?name=${pppoeUser}`, {
                auth: { username: config.username, password: config.password },
                httpsAgent: new https.Agent({ rejectUnauthorized: false })
            });
            if (findRes.data && findRes.data.length > 0) {
                const userId = findRes.data[0]['.id'];
                await axios.patch(`${url}/${userId}`, { profile: profileName }, {
                    auth: { username: config.username, password: config.password },
                    httpsAgent: new https.Agent({ rejectUnauthorized: false })
                });
                return true;
            }
            return false;
        } catch (err) {
            console.error('❌ MikroTik setProfile error:', err.message);
            return false;
        }
    }

    // Helper: generic REST call to a router
    async restCall(routerId, method, endpoint, data = null) {
        const config = await this.getClient(routerId);
        const url = `https://${config.host}:${config.port || 443}/rest${endpoint}`;
        const opts = {
            method,
            url,
            auth: { username: config.username, password: config.password },
            httpsAgent: new https.Agent({ rejectUnauthorized: false }),
            timeout: 10000
        };
        if (data) opts.data = data;
        const res = await axios(opts);
        return res.data;
    }

    // ── PPPoE Active Connections ──
    async getActiveConnections(routerId) {
        return this.restCall(routerId, 'GET', '/ppp/active');
    }

    async kickConnection(routerId, connectionId) {
        return this.restCall(routerId, 'DELETE', `/ppp/active/${connectionId}`);
    }

    // ── PPPoE Profiles ──
    async getProfiles(routerId) {
        return this.restCall(routerId, 'GET', '/ppp/profile');
    }

    async createProfile(routerId, profileData) {
        return this.restCall(routerId, 'PUT', '/ppp/profile', profileData);
    }

    async updateProfile(routerId, profileId, profileData) {
        return this.restCall(routerId, 'PATCH', `/ppp/profile/${profileId}`, profileData);
    }

    async deleteProfile(routerId, profileId) {
        return this.restCall(routerId, 'DELETE', `/ppp/profile/${profileId}`);
    }

    // ── PPPoE Secrets ──
    async getSecrets(routerId) {
        return this.restCall(routerId, 'GET', '/ppp/secret');
    }
}

const mtService = new MikroTikService();

// =====================================================
//  ROUTER CRUD
// =====================================================

router.get('/', (req, res) => {
    db.all('SELECT id, name, host, port, username, status, created_at FROM mikrotiks', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.post('/', (req, res) => {
    const { name, host, port, username, password } = req.body;
    db.run('INSERT INTO mikrotiks (name, host, port, username, password) VALUES (?, ?, ?, ?, ?)',
        [name, host, port, username, password],
        function(err) { if (err) return res.status(500).json({ error: err.message }); res.json({ id: this.lastID, message: 'Router added' }); }
    );
});

router.post('/test/:id', async (req, res) => {
    try {
        const config = await mtService.getClient(req.params.id);
        const result = await mtService.testConnection(config);
        res.json(result);
    } catch (err) { res.status(404).json({ error: err.message }); }
});

router.delete('/:id', (req, res) => {
    db.run('DELETE FROM mikrotiks WHERE id = ?', [req.params.id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Router deleted' });
    });
});

// =====================================================
//  PPPoE MONITOR (Active Connections)
// =====================================================

router.get('/pppoe/active/:routerId', async (req, res) => {
    try {
        const data = await mtService.getActiveConnections(req.params.routerId);
        res.json(data);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/pppoe/kick/:routerId/:connId', async (req, res) => {
    try {
        await mtService.kickConnection(req.params.routerId, req.params.connId);
        res.json({ message: 'Connection terminated' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// =====================================================
//  PPPoE PROFILES
// =====================================================

router.get('/pppoe/profiles/:routerId', async (req, res) => {
    try {
        const data = await mtService.getProfiles(req.params.routerId);
        res.json(data);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/pppoe/profiles/:routerId', async (req, res) => {
    try {
        const data = await mtService.createProfile(req.params.routerId, req.body);
        res.json({ message: 'Profile created', data });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch('/pppoe/profiles/:routerId/:profileId', async (req, res) => {
    try {
        await mtService.updateProfile(req.params.routerId, req.params.profileId, req.body);
        res.json({ message: 'Profile updated' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/pppoe/profiles/:routerId/:profileId', async (req, res) => {
    try {
        await mtService.deleteProfile(req.params.routerId, req.params.profileId);
        res.json({ message: 'Profile deleted' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// =====================================================
//  PPPoE SECRETS (read-only from billing UI)
// =====================================================

router.get('/pppoe/secrets/:routerId', async (req, res) => {
    try {
        const data = await mtService.getSecrets(req.params.routerId);
        res.json(data);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

export { router as mikrotikRouter, mtService };
