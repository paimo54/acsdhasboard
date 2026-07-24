# GenieACS Panel API

Backend API untuk manajemen GenieACS (sistem kontrol perangkat TR-069/CWMP seperti ONT/Router) dengan sistem billing terintegrasi.

## 🚀 Fitur Utama

### Device Management (GenieACS Integration)
- ✅ Monitoring perangkat ONT/Router
- ✅ Konfigurasi WiFi, WAN, security
- ✅ Reboot perangkat, delete device
- ✅ Dashboard dengan RX power monitoring
- ✅ Vendor management
- ✅ Tag management

### Billing System
- ✅ Manajemen Mikrotik (PPPoE)
- ✅ Manajemen paket internet
- ✅ Manajemen pelanggan
- ✅ Invoice & payment tracking
- ✅ Integrasi Midtrans
- ✅ Auto-isolir pelanggan telat bayar (cron job)

### Autentikasi & User Management
- ✅ JWT authentication dengan refresh token
- ✅ Role-based access control (Superadmin, Teknisi, Finance)
- ✅ Change password & username

### Notifikasi
- ✅ Telegram Bot (status monitoring)
- ✅ WhatsApp Bot (via Baileys)

## 📋 Teknologi

- **Runtime**: Node.js v20
- **Framework**: Express.js v5
- **Database**: SQLite
- **Authentication**: JWT
- **Payment**: Midtrans
- **Scheduler**: node-cron

## 🛠️ Instalasi

### Option 1: Docker (Recommended)

```bash
# Build image
docker build -t genieacs-panel .

# Run container
docker run -d -p 1997:1997 \
  -e JWT_SECRET=your_secret_key \
  --name genieacs-panel \
  genieacs-panel:latest
```

Lihat [DOCKER_UPLOAD.md](DOCKER_UPLOAD.md) untuk panduan lengkap.

### Option 2: Ubuntu Server

```bash
# Clone repository
git clone https://github.com/paimo54/acsdhasboard.git
cd acsdhasboard

# Jalankan installer otomatis
sudo bash install.sh
```

Lihat [INSTALL_UBUNTU.md](INSTALL_UBUNTU.md) untuk panduan lengkap.

### Option 3: Manual Installation

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env
# Edit .env sesuai kebutuhan

# Run application
npm start
```

## ⚙️ Konfigurasi

### Environment Variables

Buat file `.env`:

```env
JWT_SECRET=your_super_secret_key_change_this
JWT_EXPIRES_IN=1h
REFRESH_TOKEN_EXPIRES_IN=7d
NODE_ENV=production
PORT=1997
add_wan=yes
```

### Default Login

- **Username**: `admin`
- **Password**: `admin123`

⚠️ **PENTING**: Segera ganti password setelah login pertama kali!

## 📡 API Endpoints

### Authentication
```
POST   /api/auth/login              - Login user
POST   /api/auth/logout             - Logout user
POST   /api/auth/refresh            - Refresh token
GET    /api/auth/user               - Get current user
POST   /api/auth/change-password    - Change password
POST   /api/auth/change-username    - Change username
```

### Devices
```
GET    /api/getdevice               - List devices
GET    /api/getdetaildevice/:id     - Device detail
POST   /api/summon-device           - Summon device
POST   /api/reboot-device           - Reboot device
DELETE /api/delete-device           - Delete device
```

### Billing
```
GET    /api/billing/customers       - List customers
POST   /api/billing/customers       - Create customer
GET    /api/billing/packages        - List packages
POST   /api/billing/invoices        - Create invoice
```

### Mikrotik
```
GET    /api/mikrotik                - List Mikrotik routers
POST   /api/mikrotik                - Add Mikrotik
PUT    /api/mikrotik/:id            - Update Mikrotik
DELETE /api/mikrotik/:id            - Delete Mikrotik
```

### Health Check
```
GET    /health                      - Health check endpoint
```

## 🔒 Security

- JWT-based authentication
- Role-based access control (RBAC)
- Password hashing dengan bcrypt (cost 12)
- Environment-based secrets
- Input validation

## 🚀 Deployment

### Systemd Service (Ubuntu)

Service file sudah dibuat otomatis oleh `install.sh`:

```bash
# Check status
sudo systemctl status genieacs-panel

# Start/Stop/Restart
sudo systemctl start genieacs-panel
sudo systemctl stop genieacs-panel
sudo systemctl restart genieacs-panel

# View logs
sudo journalctl -u genieacs-panel -f
```

### Nginx Reverse Proxy

Konfigurasi Nginx untuk production:

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        proxy_pass http://localhost:1997;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## 📊 Database Schema

Database SQLite dengan tabel:
- `users` - User authentication
- `settings` - Application settings
- `mikrotiks` - Mikrotik routers
- `packages` - Internet packages
- `customers` - Customer data
- `invoices` - Billing invoices

## 🔧 Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run in production mode
npm start
```

## 📖 Dokumentasi

- [INSTALL_UBUNTU.md](INSTALL_UBUNTU.md) - Panduan instalasi Ubuntu lengkap
- [DOCKER_UPLOAD.md](DOCKER_UPLOAD.md) - Panduan Docker & Docker Hub
- [CARA_BUAT_ZIP.md](CARA_BUAT_ZIP.md) - Cara membuat deployment package
- [BUILD.md](BUILD.md) - Docker multi-arch build commands

## 🤝 Contributing

Pull requests are welcome! For major changes, please open an issue first.

## 📝 License

This project is licensed under the MIT License.

## 👤 Author

**Riza Network Solution**

## 🐛 Bug Reports

Jika menemukan bug, silakan buat issue di GitHub repository ini.

## ⭐ Support

Jika project ini bermanfaat, berikan ⭐ di GitHub!
