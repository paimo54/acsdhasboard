# Upload ke Docker Hub - rizanetworksolusion/rizanetwork

## Persiapan Selesai ✅
- ✅ File `.dockerignore` sudah dibuat
- ✅ Endpoint `/health` sudah ditambahkan ke server.js
- ✅ Dockerfile sudah siap

## Langkah Upload

### 1. Install Docker Desktop (jika belum)
Download dari: https://www.docker.com/products/docker-desktop/
- Install dan restart komputer
- Buka Docker Desktop dan tunggu sampai running

### 2. Login ke Docker Hub
```bash
docker login
```
Masukkan username: `rizanetworksolusion` dan password Anda

### 3. Build Image

**Option A: Build untuk AMD64 saja (lebih cepat)**
```bash
docker build --platform linux/amd64 -t rizanetworksolusion/rizanetwork:latest -t rizanetworksolusion/rizanetwork:v1.0.0 .
```

**Option B: Build multi-arch (AMD64 + ARM64)**
```bash
# Setup buildx (sekali saja)
docker buildx create --name multiarch --use
docker buildx inspect --bootstrap

# Build multi-arch
docker buildx build --platform linux/amd64,linux/arm64 \
  -t rizanetworksolusion/rizanetwork:latest \
  -t rizanetworksolusion/rizanetwork:v1.0.0 \
  --push .
```

### 4. Push ke Docker Hub (jika pakai Option A)
```bash
docker push rizanetworksolusion/rizanetwork:latest
docker push rizanetworksolusion/rizanetwork:v1.0.0
```

### 5. Verifikasi
Cek di: https://hub.docker.com/r/rizanetworksolusion/rizanetwork

## Menjalankan Container

```bash
# Pull dan run
docker run -d -p 1997:1997 \
  -e JWT_SECRET=your_secret_key \
  -e NODE_ENV=production \
  --name genieacs-panel \
  rizanetworksolusion/rizanetwork:latest

# Cek logs
docker logs -f genieacs-panel

# Cek health
curl http://localhost:1997/health
```

## Update Image (untuk versi baru)

Ubah tag version sesuai kebutuhan, contoh:
```bash
docker buildx build --platform linux/amd64,linux/arm64 \
  -t rizanetworksolusion/rizanetwork:latest \
  -t rizanetworksolusion/rizanetwork:v1.1.0 \
  --push .
```

## Troubleshooting

**Error: Cannot connect to Docker daemon**
- Pastikan Docker Desktop sudah running
- Restart Docker Desktop

**Error: denied: requested access to the resource is denied**
- Pastikan sudah login: `docker login`
- Periksa username/password

**Build lambat**
- Gunakan Option A (single platform) untuk development
- Multi-arch hanya untuk production release
