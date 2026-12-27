FROM python:3.15-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY Backend/requirements.txt /app/Backend/requirements.txt
RUN pip install --no-cache-dir -r /app/Backend/requirements.txt

COPY Backend/ /app/Backend/

RUN useradd -m -u 1000 appuser \
    && chown -R appuser /app \
    && chmod +x /app/Backend/entrypoint.sh

USER appuser

WORKDIR /app/Backend/BackendApp

ENTRYPOINT ["/app/Backend/entrypoint.sh"]
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
