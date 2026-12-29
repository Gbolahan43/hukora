#!/usr/bin/env python3
"""Local Whisper transcription worker (faster-whisper, CPU int8).

Usage: asr_whisper.py <audio.wav> [model]
Prints ONE JSON line to stdout: {"language": ..., "segments": [...]}
Each segment: {start, end, text, confidence, words:[{w,start,end,p}]}
All progress/diagnostics go to stderr so stdout stays parseable.
"""
import json
import sys


def main() -> int:
    if len(sys.argv) < 2:
        print("usage: asr_whisper.py <audio.wav> [model]", file=sys.stderr)
        return 2
    wav = sys.argv[1]
    model_name = sys.argv[2] if len(sys.argv) > 2 else "tiny"

    import wave

    import numpy as np
    from faster_whisper import WhisperModel

    # Load the 16 kHz mono WAV with the stdlib and hand faster-whisper a
    # float32 array — sidesteps PyAV version skew in its file decoder.
    with wave.open(wav, "rb") as wf:
        if wf.getframerate() != 16000 or wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise SystemExit("expected 16 kHz mono 16-bit WAV (see lib/media.ts extractAudio16k)")
        frames = wf.readframes(wf.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0

    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        audio,
        word_timestamps=True,
        vad_filter=True,
        beam_size=1,
    )

    out = []
    for seg in segments:
        words = []
        for w in seg.words or []:
            text = (w.word or "").strip()
            if not text:
                continue
            words.append(
                {
                    "w": text,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "p": round(float(w.probability), 3),
                }
            )
        confidence = None
        if words:
            confidence = round(sum(w["p"] for w in words) / len(words), 3)
        out.append(
            {
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": seg.text.strip(),
                "confidence": confidence,
                "words": words,
            }
        )

    print(json.dumps({"language": getattr(info, "language", None), "segments": out}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
