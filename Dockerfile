# Hukora all-in-one image for Oracle Cloud Ampere (ARM64) or any Docker host.
# The Next.js app and the Python/FFmpeg/Piper media runtime share one container.
# Build context intentionally excludes data/, .env* and local platform artifacts.

FROM node:22-bookworm-slim AS deps
WORKDIR /app/hukora-web
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app/hukora-web
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS=--max-old-space-size=4096
COPY --from=deps /app/hukora-web/node_modules ./node_modules
COPY . .
RUN npm run build \
    && npm prune --omit=dev \
    && rm -rf .next/cache

FROM node:22-bookworm-slim AS runner
WORKDIR /app/hukora-web

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    HUKORA_DATA_FILE=/app/hukora-web/data/hukora-store.json \
    HF_HOME=/app/hukora-web/data/models \
    ASR_PYTHON=/app/asr-runtime/.venv/bin/python \
    PIPER_VOICE=/app/asr-runtime/piper/voice.onnx \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    HUKORA_FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf

# Runtime OS packages: FFmpeg, Python for Whisper/Piper/OpenCV, fonts.
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        ca-certificates curl ffmpeg \
        python3 python3-venv python3-pip \
        fonts-dejavu-core libgl1 libglib2.0-0 libgomp1 libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

# Piper TTS uses the system Python; ASR/OpenCV live in a separate venv.
RUN python3 -m pip install --no-cache-dir --break-system-packages piper-tts==1.9.3

COPY runtime-requirements.txt /tmp/runtime-requirements.txt
RUN python3 -m venv /app/asr-runtime/.venv \
    && /app/asr-runtime/.venv/bin/pip install --no-cache-dir -r /tmp/runtime-requirements.txt

# en_US-lessac-medium voice, pinned by SHA-256.
RUN set -eux; \
    mkdir -p /app/asr-runtime/piper; \
    curl -fsSL "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx" \
      -o /app/asr-runtime/piper/voice.onnx; \
    echo "5EFE09E69902187827AF646E1A6E9D269DEE769F9877D17B16B1B46EEAAF019F  /app/asr-runtime/piper/voice.onnx" \
      | sha256sum -c -; \
    curl -fsSL "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json" \
      -o /app/asr-runtime/piper/voice.onnx.json

COPY --from=builder --chown=node:node /app/hukora-web ./
RUN mkdir -p /app/hukora-web/data && chown node:node /app/hukora-web/data

USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
