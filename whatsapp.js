import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const authPath = path.join(__dirname, 'whatsapp_auth');

// Router for WhatsApp API
const router = express.Router();

class WhatsAppGateway {
    constructor() {
        this.sock = null;
        this.qrCode = null;
        this.status = 'disconnected'; // disconnected, connecting, qr, connected
        this.connectionAttempts = 0;
    }

    async initialize() {
        if (!fs.existsSync(authPath)) {
            fs.mkdirSync(authPath, { recursive: true });
        }

        const { state, saveCreds } = await useMultiFileAuthState(authPath);

        this.sock = makeWASocket({
            auth: state,
            printQRInTerminal: false, // We will serve QR via API
            browser: ['GenieACS Panel', 'Chrome', '1.0.0']
        });

        this.sock.ev.on('creds.update', saveCreds);

        this.sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                this.status = 'qr';
                this.qrCode = await qrcode.toDataURL(qr);
                console.log('✅ WhatsApp QR Code generated');
            }

            if (connection === 'close') {
                this.status = 'disconnected';
                this.qrCode = null;
                const shouldReconnect = (lastDisconnect?.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
                console.log('❌ WhatsApp Connection closed. Reconnecting:', shouldReconnect);
                
                if (shouldReconnect) {
                    this.initialize();
                } else {
                    // Logged out, clear auth folder
                    console.log('🔓 WhatsApp Logged out. Clearing auth...');
                    if (fs.existsSync(authPath)) {
                        fs.rmSync(authPath, { recursive: true, force: true });
                    }
                    this.initialize();
                }
            } else if (connection === 'open') {
                this.status = 'connected';
                this.qrCode = null;
                console.log('✅ WhatsApp Connected successfully');
            }
        });

        this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
            // handle incoming messages if needed
        });
    }

    async sendMessage(to, text) {
        if (this.status !== 'connected' || !this.sock) {
            console.error('❌ WhatsApp not connected. Cannot send message.');
            return false;
        }

        try {
            // Format number to JID
            const jid = to.includes('@s.whatsapp.net') ? to : `${to.replace(/\D/g, '')}@s.whatsapp.net`;
            await this.sock.sendMessage(jid, { text });
            return true;
        } catch (err) {
            console.error('❌ Error sending WhatsApp message:', err);
            return false;
        }
    }

    getStatus() {
        return {
            status: this.status,
            qrCode: this.qrCode
        };
    }

    async logout() {
        if (this.sock) {
            await this.sock.logout();
            if (fs.existsSync(authPath)) {
                fs.rmSync(authPath, { recursive: true, force: true });
            }
            this.status = 'disconnected';
            this.qrCode = null;
            this.initialize();
        }
    }
}

const waGateway = new WhatsAppGateway();
waGateway.initialize();

// API Endpoints
router.get('/status', (req, res) => {
    res.json(waGateway.getStatus());
});

router.post('/logout', async (req, res) => {
    await waGateway.logout();
    res.json({ message: 'Logged out and session cleared' });
});

router.post('/send', async (req, res) => {
    const { to, message } = req.body;
    if (!to || !message) {
        return res.status(400).json({ error: 'Recipient and message are required' });
    }
    const success = await waGateway.sendMessage(to, message);
    if (success) {
        res.json({ message: 'Message sent successfully' });
    } else {
        res.status(500).json({ error: 'Failed to send message' });
    }
});

export { router as whatsappRouter, waGateway };
