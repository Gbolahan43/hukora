#!/usr/bin/env python3
"""Face-center finder for talking-head reframing (Slice 3 proper).

Reads frame JPEGs from the directory given as argv[1], runs OpenCV's
frontal-face Haar cascade, and prints ONE JSON line:
  {"x": <0..1>, "y": <0..1>}  median face center as frame fractions
  null                        no face found in any frame

Fractions (not pixels) so the caller can map onto any source size.
Any failure (no cv2, no cascade, no frames) prints null — the caller
falls back to a center crop. Never raises.
"""
import glob
import json
import os
import sys


def main() -> None:
    try:
        import cv2
    except Exception:
        print("null")
        return
    frames = sorted(glob.glob(os.path.join(sys.argv[1], "*.jpg")))
    if not frames:
        print("null")
        return
    cascade = cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    )
    if cascade.empty():
        print("null")
        return
    points = []
    for path in frames:
        img = cv2.imread(path)
        if img is None:
            continue
        h, w = img.shape[:2]
        if not w or not h:
            continue
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        faces = cascade.detectMultiScale(
            gray, scaleFactor=1.1, minNeighbors=5, minSize=(30, 30)
        )
        if len(faces) == 0:
            continue
        x, y, fw, fh = max(faces, key=lambda b: b[2] * b[3])
        points.append(((x + fw / 2) / w, (y + fh / 2) / h))
    if not points:
        print("null")
        return
    points.sort(key=lambda p: p[0])
    mx = points[len(points) // 2][0]
    points.sort(key=lambda p: p[1])
    my = points[len(points) // 2][1]
    print(json.dumps({"x": mx, "y": my}))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("null")
