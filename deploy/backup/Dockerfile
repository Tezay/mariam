# pg_dump and the scratch server must match the database's major version.
FROM postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73 AS runtime

# The base image lags behind the distribution's security fixes.
RUN apk upgrade --no-cache && apk add --no-cache age rclone

COPY --chmod=755 backup.sh /usr/local/bin/mariam-backup

# initdb refuses to run as root.
USER postgres

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

ENTRYPOINT ["mariam-backup"]
CMD ["run"]
