#!/bin/sh
set -e

until python -c "import os, psycopg; psycopg.connect(host=os.getenv('DB_HOST','db'), port=os.getenv('DB_PORT','5432'), dbname=os.getenv('DB_NAME','DoRun'), user=os.getenv('DB_USER','admin'), password=os.getenv('DB_PASSWORD',''))" 2>/dev/null; do
  echo "waiting for database..."
  sleep 2
done

python manage.py migrate --noinput

if [ "$DEBUG" = "0" ]; then
  python manage.py collectstatic --noinput
fi

exec "$@"
