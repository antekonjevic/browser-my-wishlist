# syntax=docker/dockerfile:1
#
# The lookup service image. The service has no dependencies, so the image is the Node runtime
# plus a handful of source files, run as a user without rights. Build it from this folder:
#
#   docker build -t my-wishlist-lookup lookup/
#
# Pin the base image to a digest before deploying (docker buildx imagetools inspect <image>).

FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
COPY package.json server.js ./
COPY src/address.js src/app.js src/extract.js src/fetchPage.js src/start.js ./src/
ENV HOST=0.0.0.0 PORT=8787
USER 65532:65532
EXPOSE 8787
CMD ["server.js"]
