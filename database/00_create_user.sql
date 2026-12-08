-- AutoTrade: create the database user (run once).
-- Run this as SYSTEM (or another DBA) in SQL Developer, connected to your pluggable database
-- (service name XEPDB1 on Oracle XE 21c; on XE 11g use service XE).
-- SQL Developer will ask you to type the new password for &&app_password, so it is never saved in this file.
-- If you get ORA-65096 you are connected to the container (CDB$ROOT): connect to XEPDB1 instead.

CREATE USER autotrade IDENTIFIED BY "&&app_password"
  DEFAULT TABLESPACE users
  QUOTA UNLIMITED ON users;

GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE VIEW TO autotrade;
