-- One-off for Postgres volumes created before notification-service; init.sql covers new volumes. DEV ONLY.
SELECT 'CREATE USER notification_svc WITH PASSWORD ''notification_dev'''
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'notification_svc')\gexec
SELECT 'CREATE DATABASE notification_db OWNER notification_svc'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'notification_db')\gexec
