FROM nginx:1.30-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce AS runtime

# The base image lags behind the distribution's security fixes.
RUN apk upgrade --no-cache

# The image's entrypoint renders the template with the container's own DNS
# resolver, read from resolv.conf, and leaves nginx's variables alone.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER=NGINX_

COPY --chmod=755 40-client-address.sh 50-api-hosts.sh /docker-entrypoint.d/
COPY default.conf.template /etc/nginx/templates/default.conf.template
