# GenieACS Panel API Multi-Arch Build Commands

## Setup Cross-Platform Build (Sekali saja)
```bash
docker run --privileged --rm tonistiigi/binfmt --install all
```

## Build AMD64
```bash
docker build --platform linux/amd64 -t solusidigitalnet/genieacspanelapi:latest -t solusidigitalnet/genieacspanelapi:v1.8.0 .
```

## Build ARM64  
```bash
docker build --platform linux/arm64 -t solusidigitalnet/genieacspanelapi:latest -t solusidigitalnet/genieacspanelapi:V1.8.0 .
```

## Push ke Docker Hub
```bash
# Login dulu
docker login

# Build + Push multi-arch dengan 2 tag sekaligus
docker buildx build --platform linux/amd64,linux/arm64 \
  -t solusidigitalnet/genieacspanelapi:latest \
  -t solusidigitalnet/genieacspanelapi:V1.9.0 \
  --push .
```

## Pull & Run
```bash
# Menggunakan tag latest
docker run -d -p 1997:1997 --name genieacspanelapi solusidigitalnet/genieacspanelapi:latest

# Atau menggunakan tag v1.8.0
docker run -d -p 1997:1997 --name genieacspanelapi solusidigitalnet/genieacspanelapi:v1.8.0
```

## Cleanup Buildx Container
```bash
# Remove buildx builder
docker buildx rm multiarch

# Stop dan remove container buildkit
docker stop buildx_buildkit_multiarch0
docker rm buildx_buildkit_multiarch0
```