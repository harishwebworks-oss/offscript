"""Renders the OFFSCRIPT app icons: a baseline that steps off its line, cyan end point, on ink navy.
Run: python3 scripts/make-icons.py  (needs: pip install cairocffi)"""
import cairocffi as cairo
import os

NAVY = (13 / 255, 21 / 255, 34 / 255)
LINE = (231 / 255, 236 / 255, 243 / 255)
CYAN = (70 / 255, 194 / 255, 218 / 255)
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "icons")


def render(size, name, safe=1.0, radius=0.22):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    if radius:
        r = size * radius
        c.new_sub_path()
        c.arc(size - r, r, r, -1.5708, 0)
        c.arc(size - r, size - r, r, 0, 1.5708)
        c.arc(r, size - r, r, 1.5708, 3.1416)
        c.arc(r, r, r, 3.1416, 4.7124)
        c.close_path()
    else:
        c.rectangle(0, 0, size, size)
    c.set_source_rgb(*NAVY)
    c.fill()
    # Mark drawn in a 24-unit box, scaled into the safe zone.
    box = size * 0.62 * safe
    off = (size - box) / 2
    u = box / 24
    c.translate(off - u, off - u * 0.5)
    c.set_line_width(2.4 * u)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.move_to(3 * u, 16.5 * u)
    c.line_to(11.5 * u, 16.5 * u)
    c.line_to(14 * u, 8.5 * u)
    c.line_to(19.4 * u, 8.5 * u)
    c.set_source_rgb(*LINE)
    c.stroke()
    c.arc(21 * u, 8.5 * u, 2.0 * u, 0, 6.2832)
    c.set_source_rgb(*CYAN)
    c.fill()
    s.write_to_png(os.path.join(OUT, name))


os.makedirs(OUT, exist_ok=True)
render(192, "icon-192.png")
render(512, "icon-512.png")
render(512, "maskable-512.png", safe=0.78, radius=0)
render(180, "apple-touch-icon.png", radius=0)
render(32, "favicon-32.png")
print("icons written to", os.path.abspath(OUT))
