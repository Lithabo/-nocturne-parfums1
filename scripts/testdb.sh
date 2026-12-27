#!/bin/sh
# Makes an empty local database for tests. Never point this at the live one.
set -e
su postgres -c "psql -qc 'DROP DATABASE IF EXISTS nocturne_test WITH (FORCE)'"
su postgres -c "psql -qc \"DO \\\$\\\$ BEGIN CREATE ROLE nocturne_app LOGIN PASSWORD 'test'; EXCEPTION WHEN duplicate_object THEN NULL; END \\\$\\\$\""
su postgres -c "psql -qc 'CREATE DATABASE nocturne_test'"
for f in db/*.sql; do su postgres -c "psql -q -v ON_ERROR_STOP=1 nocturne_test" < "$f"; done
