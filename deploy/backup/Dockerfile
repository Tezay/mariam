# pg_dump and the scratch server must match the database's major version.
FROM postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 AS runtime

# The base image lags behind the distribution's security fixes.
RUN apk upgrade --no-cache && apk add --no-cache age rclone

COPY --chmod=755 backup.sh /usr/local/bin/mariam-backup

# initdb refuses to run as root.
USER postgres

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

ENTRYPOINT ["mariam-backup"]
CMD ["run"]
