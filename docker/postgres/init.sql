-- One database + one user per service (database-per-service on a shared instance). DEV ONLY credentials.
CREATE USER identity_svc WITH PASSWORD 'identity_dev';
CREATE DATABASE identity_db OWNER identity_svc;
CREATE USER member_svc WITH PASSWORD 'member_dev';
CREATE DATABASE member_db OWNER member_svc;
CREATE USER notification_svc WITH PASSWORD 'notification_dev';
CREATE DATABASE notification_db OWNER notification_svc;
\connect member_db
-- pg_trgm needs superuser to install; the member migration then finds it present.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
