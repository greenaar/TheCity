# Packs the desktop client in a clean place (CI): the zip and its checksum end up in /out.
#   docker build -t thecity-desktop desktop/
FROM debian:stable-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip zip && rm -rf /var/lib/apt/lists/*
ARG PLATFORM=win32-x64
WORKDIR /src
COPY . .
# the download stays out of the image; afterwards a look inside: our files, the startable program, the platform's marker
RUN set -eu; XDG_CACHE_HOME=/tmp/cache ./build.sh "$PLATFORM" /out; rm -rf /tmp/cache; cd /out; Z="TheCity-$PLATFORM.zip"; unzip -tq "$Z"; \
    case "$PLATFORM" in darwin-*) R="TheCity.app/Contents/Resources/app" ;; *) R="TheCity/resources/app" ;; esac; \
    for f in package.json main.cjs lib.cjs preload.cjs setup.html; do unzip -p "$Z" "$R/$f" | cmp - "/src/$f"; done; \
    case "$PLATFORM" in \
      win32-*) [ "$(unzip -p "$Z" TheCity/TheCity.exe | head -c 2)" = MZ ] ;; \
      linux-*) unzip -l "$Z" TheCity/thecity | grep -q 'TheCity/thecity' ;; \
      darwin-*) unzip -p "$Z" TheCity.app/Contents/Info.plist | grep -q '<string>TheCity</string>'; unzip -l "$Z" TheCity.app/Contents/MacOS/TheCity | grep -q 'TheCity.app/Contents/MacOS/TheCity' ;; \
    esac; sha256sum "$Z" | tee "$Z.sha256"
