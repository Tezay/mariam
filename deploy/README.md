# Production deployment

## Structure

```
deploy/
├── compose.yaml          # The whole stack, from published images
├── .env.example          # Environment template
├── backup/               # Backup image: dump, check, encrypt, upload
├── nginx/                # Proxy image: /v1 to the API, the rest to the pages
├── scripts/              # Restore, smoke test, image promotion, security scans
└── zap/                  # Rules of the security scans
```

- [INSTALL.md](../docs/INSTALL.md): installation
- [OPERATIONS.md](../docs/OPERATIONS.md): administration, updates, backups, incidents
- [ARCHITECTURE.md](../docs/ARCHITECTURE.md): technical reference
