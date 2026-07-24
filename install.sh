#!/bin/bash

# GenieACS Panel - Quick Install Script untuk Ubuntu
# Jalankan dengan: sudo bash install.sh

set -e

echo "=========================================="
echo "GenieACS Panel - Ubuntu Installation"
echo "=========================================="

# Check if running as root
if [ "$EUID" -ne 0 ]; then
  echo "❌ Script ini harus dijalankan dengan sudo"
  echo "Gunakan: sudo bash install.sh"
  exit 1
fi

# Konfigurasi
APP_DIR="/opt/genieacs-panel"
SERVICE_NAME="genieacs-panel"
APP_USER="www-data"

echo ""
echo "📦 Step 1: Update sistem..."
apt update
apt upgrade -y

echo ""
echo "📦 Step 2: Install Node.js 20..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt install -y nodejs
else
    echo "✅ Node.js sudah terinstall: $(node --version)"
fi

echo ""
echo "📦 Step 3: Install dependencies sistem..."
apt install -y git nginx certbot python3-certbot-nginx ufw

echo ""
echo "📂 Step 4: Setup direktori aplikasi..."
mkdir -p $APP_DIR
cd $APP_DIR

# Copy files dari direktori saat ini ke APP_DIR
echo "📋 Menyalin file aplikasi..."
if [ -f "package.json" ]; then
    echo "✅ File aplikasi ditemukan di direktori saat ini"
else
    echo "❌ File aplikasi tidak ditemukan!"
    echo "Pastikan Anda menjalankan script ini dari direktori aplikasi"
    exit 1
fi

echo ""
echo "📦 Step 5: Install npm dependencies..."
npm install
npm rebuild sqlite3 || echo "⚠️  Warning: sqlite3 rebuild gagal, tapi mungkin tidak masalah"

echo ""
echo "⚙️  Step 6: Setup environment file..."
if [ ! -f ".env" ]; then
    cat > .env << EOF
JWT_SECRET=$(openssl rand -base64 32)
JWT_EXPIRES_IN=1h
REFRESH_TOKEN_EXPIRES_IN=7d
add_wan=yes
NODE_ENV=production
PORT=1997
EOF
    echo "✅ File .env dibuat dengan JWT_SECRET random"
else
    echo "✅ File .env sudah ada"
fi

echo ""
echo "🔧 Step 7: Setup systemd service..."
cat > /etc/systemd/system/$SERVICE_NAME.service << EOF
[Unit]
Description=GenieACS Panel API
After=network.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment="NODE_ENV=production"
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=10
StandardOutput=append:/var/log/$SERVICE_NAME.log
StandardError=append:/var/log/$SERVICE_NAME-error.log

[Install]
WantedBy=multi-user.target
EOF

echo ""
echo "🔧 Step 8: Set permissions..."
chown -R $APP_USER:$APP_USER $APP_DIR

echo ""
echo "🚀 Step 9: Enable dan start service..."
systemctl daemon-reload
systemctl enable $SERVICE_NAME
systemctl start $SERVICE_NAME

echo ""
echo "⏳ Menunggu service start..."
sleep 3

echo ""
echo "✅ Step 10: Verifikasi instalasi..."
if systemctl is-active --quiet $SERVICE_NAME; then
    echo "✅ Service $SERVICE_NAME berjalan dengan baik!"
else
    echo "❌ Service gagal start. Cek logs dengan: sudo journalctl -u $SERVICE_NAME -n 50"
    exit 1
fi

echo ""
echo "🔥 Step 11: Setup Firewall..."
ufw --force enable
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 1997/tcp

echo ""
echo "=========================================="
echo "✅ Instalasi Selesai!"
echo "=========================================="
echo ""
echo "📊 Status Service:"
systemctl status $SERVICE_NAME --no-pager -l
echo ""
echo "🌐 Akses Aplikasi:"
echo "   - Direct: http://$(hostname -I | awk '{print $1}'):1997"
echo "   - Health: http://$(hostname -I | awk '{print $1}'):1997/health"
echo ""
echo "🔐 Default Login:"
echo "   Username: admin"
echo "   Password: admin123"
echo "   ⚠️  SEGERA GANTI PASSWORD!"
echo ""
echo "📝 Useful Commands:"
echo "   - Cek status  : sudo systemctl status $SERVICE_NAME"
echo "   - Stop        : sudo systemctl stop $SERVICE_NAME"
echo "   - Start       : sudo systemctl start $SERVICE_NAME"
echo "   - Restart     : sudo systemctl restart $SERVICE_NAME"
echo "   - Lihat logs  : sudo journalctl -u $SERVICE_NAME -f"
echo ""
echo "📖 Dokumentasi lengkap: INSTALL_UBUNTU.md"
echo "=========================================="
