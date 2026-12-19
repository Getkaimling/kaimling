#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""qr_bauen.py – gemeinsamer QR-Baustein (einzige Quelle) für lehrkraft_bauen.py (Nachtrag-QR, App-Link)
und druck_bauen.py (QR zur Klassen-App im Schüler-PDF).
qr_svg(text) liefert ein SVG (Navy auf Weiß) und prüft den Code mit OpenCV gegen; bei falschem Inhalt Abbruch."""
import subprocess, sys


def qr_svg(text, farbe="#1d284c"):
    try:
        import qrcode
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "qrcode"], check=True)
        import qrcode
    q = qrcode.QRCode(border=2, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(text)
    q.make(fit=True)
    m = q.get_matrix()
    n = len(m)
    teile = [f"M{x} {y}h1v1h-1z" for y, zeile in enumerate(m) for x, v in enumerate(zeile) if v]
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges">'
           f'<rect width="{n}" height="{n}" fill="#fff"/><path d="{"".join(teile)}" fill="{farbe}"/></svg>')
    pruefe_qr(m, text)
    return svg


def pruefe_qr(matrix, text):
    try:
        import numpy as np, cv2
    except ImportError:
        try:
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "opencv-python-headless"], check=True)
            import numpy as np, cv2
        except Exception:
            print("WARNUNG: OpenCV fehlt – QR nicht gegengeprüft:", text)
            return
    a = np.array([[0 if v else 255 for v in z] for z in matrix], dtype=np.uint8)
    a = cv2.resize(a, (a.shape[1] * 6, a.shape[0] * 6), interpolation=cv2.INTER_NEAREST)
    a = cv2.copyMakeBorder(a, 40, 40, 40, 40, cv2.BORDER_CONSTANT, value=255)
    wert = cv2.QRCodeDetector().detectAndDecode(a)[0]
    if wert != text and hasattr(cv2, "QRCodeDetectorAruco"):
        wert = cv2.QRCodeDetectorAruco().detectAndDecode(a)[0]
    if wert != text:
        sys.exit(f"FEHLER: QR-Prüfung fehlgeschlagen ({wert!r} statt {text!r})")
