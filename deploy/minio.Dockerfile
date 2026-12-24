FROM cgr.dev/chainguard/minio-client@sha256:6bca8665beeac562caf45207060372e49e24b60a94eded2107d78a10345852c3 AS client
FROM cgr.dev/chainguard/minio@sha256:c993248207127cc1e7d551822093bfc1c23b11b23fa27dea9b97544de95571b7
COPY --from=client /usr/bin/mc /usr/bin/mc
ENV MC_HOST_local=http://127.0.0.1:9000
