# GenieACS Panel - Cara Membuat ZIP untuk Ubuntu

## Cara 1: Menggunakan Windows Explorer (Paling Mudah)

1. **Buka folder aplikasi** di Windows Explorer:
   ```
   D:\billing\APP-JS\app
   ```

2. **Pilih semua file KECUALI:**
   - `node_modules` (folder besar, akan di-install ulang di Ubuntu)
   - `database.sqlite` (akan dibuat otomatis)
   - `whatsapp_auth` (akan dibuat otomatis)
   - `logs` (jika ada)

3. **Klik kanan pada file yang sudah dipilih** → **Send to** → **Compressed (zipped) folder**

4. **Rename ZIP** menjadi: `genieacs-panel.zip`

## Cara 2: Menggunakan PowerShell

Buka PowerShell dan jalankan:

```powershell
# Pindah ke direktori aplikasi
cd "D:\billing\APP-JS\app"

# Hapus ZIP lama jika ada
Remove-Item -Path "genieacs-panel.zip" -ErrorAction SilentlyContinue

# Buat ZIP dengan exclude folder besar
$exclude = @('node_modules', 'logs', 'whatsapp_auth', '*.zip')
$files = Get-ChildItem -Path . -Recurse -File | Where-Object {
    $file = $_
    $shouldExclude = $false
    foreach ($pattern in $exclude) {
        if ($file.FullName -like "*$pattern*") {
            $shouldExclude = $true
            break
        }
    }
    -not $shouldExclude
}

# Compress
Compress-Archive -Path $files -DestinationPath "genieacs-panel.zip" -CompressionLevel Optimal

Write-Host "✅ ZIP berhasil dibuat: genieacs-panel.zip"
```

## Cara 3: Menggunakan 7-Zip (Jika terinstall)

```cmd
cd /d "D:\billing\APP-JS\app"
"C:\Program Files\7-Zip\7z.exe" a -tzip genieacs-panel.zip * -xr!node_modules -xr!logs -xr!whatsapp_auth -xr!*.sqlite
```

## Upload ke Ubuntu

### Via SCP (dari Windows PowerShell/CMD):
```powershell
scp genieacs-panel.zip user@ip-ubuntu:/home/user/
```

### Via SFTP (menggunakan FileZilla/WinSCP):
1. Install FileZilla Client atau WinSCP
2. Connect ke server Ubuntu
3. Upload file `genieacs-panel.zip`

### Via Cloud (Google Drive/Dropbox):
1. Upload `genieacs-panel.zip` ke Google Drive/Dropbox
2. Di Ubuntu, download dengan `wget` atau `curl`

## Instalasi di Ubuntu

Setelah file ZIP sudah di Ubuntu:

```bash
# Pindah ke folder home
cd ~

# Ekstrak ZIP
unzip genieacs-panel.zip -d genieacs-panel

# Pindah ke folder aplikasi
cd genieacs-panel

# Jalankan installer otomatis
sudo bash install.sh
```

## File yang Perlu Di-ZIP

✅ **Harus ada:**
- `*.js` (semua file JavaScript)
- `package.json`
- `package-lock.json`
- `.env` (atau akan dibuat otomatis)
- `.dockerignore`
- `Dockerfile`
- `install.sh` ⭐ (installer otomatis)
- `INSTALL_UBUNTU.md` ⭐ (panduan manual)
- `public/` (folder frontend)
- `bot/` (folder bot telegram)

❌ **Tidak perlu:**
- `node_modules/` (akan di-install ulang)
- `logs/` (akan dibuat otomatis)
- `database.sqlite` (akan dibuat otomatis)
- `whatsapp_auth/` (akan dibuat otomatis)
- `.git/` (jika ada)

## Ukuran ZIP

- Tanpa `node_modules`: ±5-20 MB
- Dengan `node_modules`: ±150-300 MB (TIDAK DISARANKAN)

## Troubleshooting

**ZIP terlalu besar (>100MB)?**
- Pastikan `node_modules` tidak ikut ter-zip
- Hapus folder `logs` jika ada

**Error saat unzip di Ubuntu?**
```bash
# Install unzip jika belum ada
sudo apt install unzip

# Unzip dengan verbose
unzip -v genieacs-panel.zip
```
