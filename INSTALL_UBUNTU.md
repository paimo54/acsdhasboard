# Panduan Instalasi di Ubuntu Server

## Prasyarat
- Ubuntu 20.04 / 22.04 / 24.04
- Akses root atau sudo
- Koneksi internet

## Langkah 1: Upload File ke Ubuntu

### Option A: Menggunakan ZIP
1. **Di Windows**, buat ZIP dari folder aplikasi (kecuali `node_modules`):
   - Klik kanan folder `app` → Send to → Compressed (zipped) folder
   
2. **Upload ke Ubuntu menggunakan SCP/SFTP**:
   ```bash
   # Di Windows (PowerShell atau CMD)
   scp app.zip user@ip-server:/home/user/
   ```

3. **Di Ubuntu**, ekstrak ZIP:
   ```bash
   cd /home/user
   unzip app.zip
   cd app
   ```

### Option B: Menggunakan Git (Recommended)
```bash
# Di Ubuntu
cd /opt
sudo git clone https://github.com/your-repo/genieacs-panel.git
cd genieacs-panel
```

## Langkah 2: Install Node.js 20

```bash
# Update system
sudo apt update
sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verifikasi instalasi
node --version  # harus v20.x.x
npm --version
```

## Langkah 3: Install Dependencies

```bash
# Masuk ke direktori aplikasi
cd /opt/app  # atau sesuai lokasi Anda

# Install dependencies
npm install

# Jika ada error dengan sqlite3, rebuild:
npm rebuild sqlite3
```

## Langkah 4: Konfigurasi Environment

```bash
# Copy dan edit file .env
nano .env
```

Isi file `.env`:
```env
JWT_SECRET=ganti_dengan_secret_key_yang_aman
JWT_EXPIRES_IN=1h
REFRESH_TOKEN_EXPIRES_IN=7d
add_wan=yes
NODE_ENV=production
PORT=1997
```

## Langkah 5: Setup Systemd Service (Auto Start)

Buat service file:
```bash
sudo nano /etc/systemd/system/genieacs-panel.service
```

Isi dengan:
```ini
[Unit]
Description=GenieACS Panel API
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/app
Environment="NODE_ENV=production"
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=10
StandardOutput=append:/var/log/genieacs-panel.log
StandardError=append:/var/log/genieacs-panel-error.log

[Install]
WantedBy=multi-user.target
```

Aktifkan service:
```bash
# Reload systemd
sudo systemctl daemon-reload

# Enable service (auto start saat boot)
sudo systemctl enable genieacs-panel

# Start service
sudo systemctl start genieacs-panel

# Cek status
sudo systemctl status genieacs-panel

# Lihat logs
sudo journalctl -u genieacs-panel -f
```

## Langkah 6: Setup Nginx sebagai Reverse Proxy (Optional tapi Recommended)

```bash
# Install Nginx
sudo apt install -y nginx

# Buat konfigurasi
sudo nano /etc/nginx/sites-available/genieacs-panel
```

Isi konfigurasi:
```nginx
server {
    listen 80;
    server_name your-domain.com;  # ganti dengan domain Anda

    client_max_body_size 50M;

    location / {
        proxy_pass http://localhost:1997;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Aktifkan konfigurasi:
```bash
# Buat symbolic link
sudo ln -s /etc/nginx/sites-available/genieacs-panel /etc/nginx/sites-enabled/

# Test konfigurasi
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

## Langkah 7: Setup SSL dengan Let's Encrypt (Optional)

```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Dapatkan SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto renewal sudah diatur otomatis
```

## Langkah 8: Setup Firewall

```bash
# Allow SSH, HTTP, HTTPS
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 1997/tcp  # jika ingin akses langsung tanpa Nginx

# Enable firewall
sudo ufw enable
sudo ufw status
```

## Verifikasi Instalasi

```bash
# Cek service running
sudo systemctl status genieacs-panel

# Test health endpoint
curl http://localhost:1997/health

# Test API
curl http://localhost:1997/api/public/info
```

## Maintenance Commands

```bash
# Start service
sudo systemctl start genieacs-panel

# Stop service
sudo systemctl stop genieacs-panel

# Restart service
sudo systemctl restart genieacs-panel

# Lihat logs
sudo journalctl -u genieacs-panel -f
sudo tail -f /var/log/genieacs-panel.log

# Update aplikasi
cd /opt/app
git pull  # jika pakai git
npm install
sudo systemctl restart genieacs-panel
```

## Troubleshooting

### Service tidak start
```bash
# Cek logs detail
sudo journalctl -u genieacs-panel -n 100

# Cek permission
ls -la /opt/app
sudo chown -R www-data:www-data /opt/app
```

### Port sudah digunakan
```bash
# Cek aplikasi yang menggunakan port 1997
sudo netstat -tulpn | grep 1997
sudo lsof -i :1997

# Kill process
sudo kill -9 <PID>
```

### Database error
```bash
# Pastikan file database ada dan bisa diakses
ls -la /opt/app/database.sqlite
sudo chown www-data:www-data /opt/app/database.sqlite
```

## Backup & Restore

### Backup
```bash
# Backup database dan konfigurasi
sudo tar -czf backup-$(date +%Y%m%d).tar.gz \
  /opt/app/database.sqlite \
  /opt/app/.env \
  /opt/app/whatsapp_auth
```

### Restore
```bash
# Ekstrak backup
sudo tar -xzf backup-20260725.tar.gz -C /
sudo systemctl restart genieacs-panel
```

## Default Login
- Username: `admin`
- Password: `admin123`

**⚠️ PENTING:** Segera ganti password default setelah login pertama kali!
