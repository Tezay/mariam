import csv
import io
import re
from collections.abc import Callable

import chardet
from openpyxl import load_workbook

from ..models import CertificationKeyword, DietaryTagKeyword
from .text_match import normalize

SHORT_KEYWORD = 3


def detect_encoding(file_content: bytes) -> str:
    return chardet.detect(file_content)['encoding'] or 'utf-8'


def detect_delimiter(sample: str) -> str:
    delimiters = [';', ',', '\t', '|']
    max_count = 0
    best_delimiter = ';'
    first_line = sample.split('\n')[0] if '\n' in sample else sample
    for delimiter in delimiters:
        count = first_line.count(delimiter)
        if count > max_count:
            max_count = count
            best_delimiter = delimiter
    return best_delimiter


def parse_csv_content(content: str, delimiter: str) -> tuple[list[str], list[dict]]:
    # A row shorter or longer than the header still reads: empty cells, or cells dropped.
    reader = csv.DictReader(io.StringIO(content), delimiter=delimiter, restval='')
    columns = list(reader.fieldnames or [])
    return columns, [{column: row[column] for column in columns} for row in reader]


def parse_excel_content(file_content: bytes) -> tuple[list[str], list[dict]]:
    wb = load_workbook(filename=io.BytesIO(file_content), read_only=True, data_only=True)
    rows_iter = wb.active.iter_rows(values_only=True)
    headers = next(rows_iter, None)
    if not headers:
        return [], []
    columns = [str(h).strip() if h else f'Column_{i}' for i, h in enumerate(headers)]
    rows = []
    for row in rows_iter:
        cells = [str(value).strip() if value is not None else '' for value in row]
        if any(cells):
            cells += [''] * (len(columns) - len(cells))
            rows.append(dict(zip(columns, cells, strict=False)))
    wb.close()
    return columns, rows


def parse_upload(file) -> tuple[list[str], list[dict]]:
    """A CSV or Excel upload as `(columns, rows)`; ValueError when it cannot be read."""
    filename = (file.filename or '').lower()
    if not filename.endswith(('.csv', '.xlsx')):
        raise ValueError('Format non supporté. Utilisez CSV ou Excel (.xlsx)')

    file_content = file.read()
    try:
        if filename.endswith('.xlsx'):
            columns, rows = parse_excel_content(file_content)
        else:
            content = file_content.decode(detect_encoding(file_content), errors='replace')
            content = content.replace('\r\n', '\n').replace('\r', '\n')
            columns, rows = parse_csv_content(content, detect_delimiter(content))
    except Exception:
        # openpyxl and csv raise whatever a damaged file leads them to.
        raise ValueError('Fichier illisible ou abîmé.') from None

    if not columns:
        raise ValueError('Fichier vide ou impossible de lire les colonnes')
    if not rows:
        raise ValueError('Aucune donnée trouvée dans le fichier')
    return columns, rows


def normalize_label(label: str) -> str:
    return normalize(label)


def _keyword_pattern(keyword: str) -> re.Pattern:
    if not re.search(r'\w', keyword):
        # An emoji counts wherever it sits, even against a letter.
        return re.compile(re.escape(keyword))
    # From the start of a word, so that "végétarien" finds "végétariennes"; a
    # short one must be the whole word: "ab" is not in "abricot".
    end = r'(?!\w)' if len(keyword) <= SHORT_KEYWORD else ''
    return re.compile(rf'(?<!\w){re.escape(keyword)}{end}')


def label_finder() -> Callable[[str], dict[str, list[str]]]:
    """A function that finds the dietary tags and certifications a text names."""
    tags = [(_keyword_pattern(row.keyword), row.tag_id) for row in DietaryTagKeyword.query]
    certifications = [
        (_keyword_pattern(row.keyword), row.certification_id)
        for row in CertificationKeyword.query
    ]

    def find(text: str) -> dict[str, list[str]]:
        lowered = text.lower()
        return {
            'tags': sorted({id for pattern, id in tags if pattern.search(lowered)}),
            'certifications': sorted({id for pattern, id in certifications if pattern.search(lowered)}),
        }

    return find


def clean_item_name(name: str) -> str:
    """Strip the emoji and diet suffixes a menu file adds to dish names."""
    for emoji in ['🌱', '🥬', '🥗', '🕌', '🌿', '🇫🇷', '♻️', '🐟', '🐄', '🐔']:
        name = name.replace(emoji, '')
    name = re.sub(r'\s*[\(\[](vg|végétarien|bio|halal|sans porc|local)[\)\]]', '', name, flags=re.IGNORECASE)
    return name.strip()
