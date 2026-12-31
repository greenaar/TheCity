# Packs the desktop client in a clean place (CI): the zip and its checksum end up in /out.
#   docker build -t thecity-desktop desktop/                     pack (PLATFORM=win32-x64 and others)
#   docker build --target check desktop/                         pack for Linux and really start it, see check.sh
FROM debian:stable-slim AS tools
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl nodejs unzip zip && rm -rf /var/lib/apt/lists/*
WORKDIR /src

FROM tools AS check
RUN apt-get update && apt-get install -y --no-install-recommends openbox xvfb xauth libasound2t64 libatk-bridge2.0-0 libcups2 libdrm2 libgbm1 libgtk-3-0 libnss3 libxss1 libxtst6 && rm -rf /var/lib/apt/lists/*
COPY . .
RUN set -eu; XDG_CACHE_HOME=/tmp/cache ./build.sh linux-x64 /tmp/out; ./check.sh /tmp/out/TheCity-linux-x64.zip; rm -rf /tmp/cache /tmp/out

FROM tools
ARG PLATFORM=win32-x64
COPY . .
# the download stays out of the image; afterwards a look inside: our files, the startable program, the platform's marker, the licences
RUN set -eu; XDG_CACHE_HOME=/tmp/cache ./build.sh "$PLATFORM" /out; rm -rf /tmp/cache; cd /out; Z="TheCity-$PLATFORM.zip"; unzip -tq "$Z"; \
    case "$PLATFORM" in darwin-*) R="TheCity.app/Contents/Resources/app"; L="TheCity.app/Contents/Resources" ;; *) R="TheCity/resources/app"; L=TheCity ;; esac; \
    for f in package.json main.cjs lib.cjs preload.cjs setup.html ask.html icon.png; do unzip -p "$Z" "$R/$f" | cmp - "/src/$f"; done; \
    for f in LICENSE LICENSES.chromium.html; do unzip -l "$Z" "$L/$f" | grep -q "$L/$f"; done; \
    case "$PLATFORM" in \
      win32-*) [ "$(unzip -p "$Z" TheCity/TheCity.exe | head -c 2)" = MZ ] ;; \
      linux-*) unzip -l "$Z" TheCity/thecity | grep -q 'TheCity/thecity' ;; \
      darwin-*) unzip -p "$Z" TheCity.app/Contents/Info.plist | grep -q '<string>TheCity</string>'; unzip -p "$Z" TheCity.app/Contents/Resources/thecity.icns | cmp - /src/icon.icns; unzip -l "$Z" TheCity.app/Contents/MacOS/TheCity | grep -q 'TheCity.app/Contents/MacOS/TheCity' ;; \
    esac; sha256sum "$Z" | tee "$Z.sha256"
