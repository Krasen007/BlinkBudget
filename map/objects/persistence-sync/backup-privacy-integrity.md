---
type: object
cluster: persistence-sync
universe: live
status: verified
verified_on: 2026-12-06
verified_ref: master@2ae5e57
entity: src/core/backup-service.js
---

# Backup, privacy, and data integrity

Supporting safety features: backup/export/restore, privacy controls, and data integrity validation.

## Why this shape

Local-first finance data needs explicit recovery and trust boundaries beyond normal CRUD.

## Shape

- Backup/export/restore: `backup-service.js`, `DataManagementSection.js`, `BackupRestoreSection.js`.
- Privacy: `privacy-service.js`.
- Integrity: `data-integrity-service.js` and validation utilities.

Citations: `src/core/backup-service.js:1`, `src/core/privacy-service.js:1`, `src/core/data-integrity-service.js:1`

## Connected to

- **owns:** safety/recovery/privacy checks
- **owned-by:** settings/persistence surfaces
- **joins:** `storage-and-sync.md`, `../transactions/transaction-model.md`
- **looks-like-but-is-not:** sync conflict resolution (related but different path)

## If you change this

- **Hits:** export/import/restore, privacy consent behavior, integrity warnings
- **Does not hit:** view routing

## Surfaces

| Surface                     | Role         |
| --------------------------- | ------------ |
| Settings/data management UI | reads/writes |

## See

- Source: `src/core/backup-service.js`
- Source: `src/core/privacy-service.js`
- Source: `src/core/data-integrity-service.js`
