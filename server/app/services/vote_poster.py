"""The printed poster that brings students to a site's public page."""
import io
from pathlib import Path

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import Color, HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from svglib.svglib import svg2rlg

from ..utils.urls import public_base_url, public_page_path
from .storage import storage

DATA = Path(__file__).resolve().parent.parent / 'data'
LOGO = DATA / 'poster' / 'mariam-logo.svg'
REGULAR, BOLD, DISPLAY, ACCENT = 'Inter', 'Inter-Bold', 'FugazOne', 'ClimateCrisis'
SOURCE = 'utm_source=poster&utm_medium=qr'

BRAND = HexColor('#093EAA')
BRAND_EDGE = HexColor('#062C7A')
INK = HexColor('#051F57')
MUTED = HexColor('#44557D')
EDGE = HexColor('#C5D2F1')
SAFFRON = HexColor('#F5A524')
FOLD = HexColor('#9AA8C7')
WASH = HexColor('#EEF2FB')
DOTS = (HexColor('#C5D2F1'), HexColor('#D6CCF0'))
CARDS = (
    (HexColor('#F5A524'), HexColor('#C97D00')),
    (HexColor('#6FC3A5'), HexColor('#3E9F7D')),
    (HexColor('#6FA8E8'), HexColor('#3F7FC7')),
    (HexColor('#D97A5A'), HexColor('#B04C2A')),
    (HexColor('#9E87D1'), HexColor('#6E55A8')),
)
HEADLINE = ('QU’EST-CE', 'QU’ON', 'MANGE ?')
ON_THE_PAGE = (
    'Le menu du jour, et celui des jours suivants',
    'Végé, fait maison, labels : c’est indiqué plat par plat',
    'Les événements et les actus du resto',
    'Horaires, accès et moyens de paiement',
    'Et ton avis sur le repas, pour l’équipe du resto',
)
NO_APP = 'Pas d’appli à installer.'


def poster_link(site) -> str:
    return f'{public_base_url()}{public_page_path(site)}?{SOURCE}'


def render(site, layout: str) -> bytes:
    """An A4 poster, or an A4 sheet folded into an A5 table tent."""
    _register_fonts()
    logo = storage.read_file(site.logo_storage_key) if site.logo_storage_key else None
    site_logo = ImageReader(io.BytesIO(logo)) if logo else None
    link = poster_link(site)
    buffer = io.BytesIO()
    canvas = Canvas(buffer, pagesize=A4)
    canvas.setTitle(f'Qu’est-ce qu’on mange ? · {site.name}')
    width, height = A4
    _background(canvas, 0, 0, width, height)
    if layout == 'tent':
        _tent_face(canvas, site.name, site_logo, link)
        # The upper half faces the other side of the table once folded.
        canvas.saveState()
        canvas.translate(width, height)
        canvas.rotate(180)
        _tent_face(canvas, site.name, site_logo, link)
        canvas.restoreState()
        canvas.setStrokeColor(FOLD)
        canvas.setDash(2 * mm, 2 * mm)
        canvas.line(0, height / 2, width, height / 2)
    else:
        _poster(canvas, site.name, site_logo, link)
    canvas.showPage()
    canvas.save()
    return buffer.getvalue()


def _register_fonts() -> None:
    if ACCENT not in pdfmetrics.getRegisteredFontNames():
        for name, file in (
            (REGULAR, 'Inter-Regular.ttf'),
            (BOLD, 'Inter-Bold.ttf'),
            (DISPLAY, 'FugazOne-Regular.ttf'),
            (ACCENT, 'ClimateCrisis-Regular.ttf'),
        ):
            pdfmetrics.registerFont(TTFont(name, DATA / 'fonts' / file))


def _poster(canvas: Canvas, name: str, site_logo, link: str) -> None:
    _panel(canvas, 12 * mm, 150 * mm, 186 * mm, 135 * mm, 10 * mm)
    _logo(canvas, 24 * mm, 267 * mm, 34 * mm, 14 * mm)
    _headline(canvas, 24 * mm, 238 * mm, 48, 18 * mm, 112 * mm)
    _site_pill(canvas, name, site_logo, 24 * mm, 166 * mm, 11, 112 * mm)
    for index, (x, y, angle) in enumerate(((150, 222, -9), (158, 194, 7), (146, 168, -4))):
        _menu_card(canvas, x * mm, y * mm, angle, *CARDS[index])

    _qr_card(canvas, link, 16 * mm, 44 * mm, 82 * mm)
    _centred(canvas, NO_APP, REGULAR, 10, MUTED, 57 * mm, 35 * mm)
    canvas.setFillColor(INK)
    canvas.setFont(DISPLAY, 16)
    canvas.drawString(108 * mm, 128 * mm, 'SUR LA PAGE DU RESTO')
    top = 116 * mm
    for index, item in enumerate(ON_THE_PAGE):
        lines = simpleSplit(item, REGULAR, 12, 80 * mm)
        canvas.setFillColor(CARDS[index][0])
        canvas.circle(110.5 * mm, top + 1.4 * mm, 2.4 * mm, stroke=0, fill=1)
        canvas.setFillColor(INK)
        canvas.setFont(REGULAR, 12)
        for number, line in enumerate(lines):
            canvas.drawString(116 * mm, top - number * 5.2 * mm, line)
        top -= (len(lines) * 5.2 + 7) * mm
    canvas.setFillColor(BRAND)
    canvas.setFont(BOLD, 12)
    canvas.drawString(16 * mm, 16 * mm, _shown(link))


def _tent_face(canvas: Canvas, name: str, site_logo, link: str) -> None:
    """One A5 landscape face, on the lower half of an A4 sheet."""
    _panel(canvas, 8 * mm, 10 * mm, 112 * mm, 128 * mm, 8 * mm)
    _logo(canvas, 16 * mm, 122 * mm, 24 * mm, 10 * mm)
    _headline(canvas, 16 * mm, 102 * mm, 30, 12 * mm, 96 * mm)
    _site_pill(canvas, name, site_logo, 16 * mm, 58 * mm, 9.5, 96 * mm)
    canvas.setFillColor(white)
    canvas.setFont(REGULAR, 10.5)
    summary = 'Le menu, les événements, les infos du resto, et ton avis après le repas.'
    for index, line in enumerate(simpleSplit(summary, REGULAR, 10.5, 96 * mm)):
        canvas.drawString(16 * mm, (42 - index * 5) * mm, line)

    _qr_card(canvas, link, 129 * mm, 44 * mm, 70 * mm)
    _centred(canvas, NO_APP, REGULAR, 9.5, MUTED, 164 * mm, 35 * mm)
    canvas.setFillColor(BRAND)
    canvas.setFont(BOLD, 8.5)
    canvas.drawCentredString(164 * mm, 22 * mm, _shown(link))


def _background(canvas, x, y, width, height) -> None:
    canvas.saveState()
    canvas.linearGradient(x, y, x, y + height, (WASH, white), extend=False)
    canvas.restoreState()
    _dots(canvas, x, y, width, height, lambda column: DOTS[int(column / (40 * mm)) % 2])


def _dots(canvas, x, y, width, height, colour) -> None:
    step = 5 * mm
    column = x + step / 2
    while column < x + width:
        canvas.setFillColor(colour(column))
        row = y + step / 2
        while row < y + height:
            canvas.circle(column, row, 0.32 * mm, stroke=0, fill=1)
            row += step
        column += step


def _panel(canvas, x, y, width, height, radius) -> None:
    _card(canvas, x, y, width, height, BRAND, BRAND_EDGE, radius)
    canvas.saveState()
    path = canvas.beginPath()
    path.roundRect(x, y + 3 * mm, width, height - 3 * mm, radius)
    canvas.clipPath(path, stroke=0, fill=0)
    canvas.linearGradient(
        x, y + height, x + width, y, (HexColor('#0B47C2'), BRAND), extend=False
    )
    canvas.restoreState()


def _card(canvas, x, y, width, height, fill, edge, radius, depth=3 * mm) -> None:
    """A darker band along the bottom edge, as on the app's menu cards."""
    canvas.setFillColor(edge)
    canvas.roundRect(x, y, width, height, radius, stroke=0, fill=1)
    canvas.setFillColor(fill)
    canvas.roundRect(x, y + depth, width, height - depth, radius, stroke=0, fill=1)


def _logo(canvas, x, y, width, height) -> None:
    drawing = svg2rlg(io.BytesIO(LOGO.read_text().replace('#093EAA', '#FFFFFF').encode()))
    if drawing is None:
        raise RuntimeError(f'{LOGO} is not an SVG svglib can draw')
    scale = min(width / drawing.width, height / drawing.height)
    drawing.scale(scale, scale)
    drawing.width, drawing.height = drawing.width * scale, drawing.height * scale
    renderPDF.draw(drawing, canvas, x, y)


def _headline(canvas, x, y, size, leading, width) -> None:
    while max(pdfmetrics.stringWidth(line, ACCENT, size) for line in HEADLINE) > width:
        size -= 1
    canvas.setFont(ACCENT, size)
    for index, line in enumerate(HEADLINE):
        canvas.setFillColor(SAFFRON if index == len(HEADLINE) - 1 else white)
        canvas.drawString(x, y - index * leading, line)


def _site_pill(canvas, name, site_logo, x, y, size, width) -> None:
    """The site's logo, when it has one, and its name, shrunk until it fits the card."""
    height = size * 2.2
    room = width - 8 * mm - (height if site_logo else 0)
    while size > 7 and pdfmetrics.stringWidth(name, BOLD, size) > room:
        size -= 0.5
    text_x = x + 4 * mm + (height - 1.5 * mm if site_logo else 0)
    canvas.setFillColor(white)
    canvas.roundRect(
        x, y, text_x - x + pdfmetrics.stringWidth(name, BOLD, size) + 4 * mm, height,
        height / 2, stroke=0, fill=1,
    )
    if site_logo:
        side = height - 2 * mm
        canvas.saveState()
        path = canvas.beginPath()
        path.circle(x + mm + side / 2, y + height / 2, side / 2)
        canvas.clipPath(path, stroke=0, fill=0)
        canvas.drawImage(
            site_logo, x + mm, y + mm, side, side, preserveAspectRatio=True, anchor='c',
            mask='auto',
        )
        canvas.restoreState()
    canvas.setFillColor(BRAND)
    canvas.setFont(BOLD, size)
    canvas.drawString(text_x, y + height / 2 - size * 0.35, name)


def _menu_card(canvas, x, y, angle, fill, edge) -> None:
    canvas.saveState()
    canvas.translate(x, y)
    canvas.rotate(angle)
    _card(canvas, 0, 0, 40 * mm, 22 * mm, fill, edge, 5 * mm, 2 * mm)
    canvas.setFillColor(Color(1, 1, 1, alpha=0.9))
    canvas.circle(8 * mm, 13 * mm, 3.2 * mm, stroke=0, fill=1)
    canvas.roundRect(14 * mm, 14 * mm, 20 * mm, 2.6 * mm, 1.3 * mm, stroke=0, fill=1)
    canvas.setFillColor(Color(1, 1, 1, alpha=0.6))
    canvas.roundRect(14 * mm, 9 * mm, 13 * mm, 2.6 * mm, 1.3 * mm, stroke=0, fill=1)
    canvas.restoreState()


def _qr_card(canvas: Canvas, link: str, x: float, y: float, size: float) -> None:
    _card(canvas, x, y, size, size, white, EDGE, 6 * mm)
    canvas.setStrokeColor(EDGE)
    canvas.roundRect(x, y + 3 * mm, size, size - 3 * mm, 6 * mm, stroke=1, fill=0)
    # The widget's own border keeps the four-module margin scanners expect.
    code = QrCodeWidget(link, barLevel='M', barFillColor=INK)
    x1, y1, x2, y2 = code.getBounds()
    side = size - 10 * mm
    drawing = Drawing(side, side, transform=[side / (x2 - x1), 0, 0, side / (y2 - y1), 0, 0])
    drawing.add(code)
    renderPDF.draw(drawing, canvas, x + 5 * mm, y + 6.5 * mm)


def _centred(canvas, text, font, size, color, x, y) -> None:
    canvas.setFillColor(color)
    canvas.setFont(font, size)
    canvas.drawCentredString(x, y, text)


def _shown(link: str) -> str:
    return link.split('://', 1)[-1].split('?', 1)[0]
