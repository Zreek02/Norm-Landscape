#!/usr/bin/env python3
"""Erzeugt echte Vorlagen-Dateien (Word/Excel) fuer jedes Dokument aus
data/dokumente.json in den Ordner vorlagen/:

  - typ richtlinie / verfahren  ->  vorlagen/<id>.docx  (Word-Richtlinie mit Abschnitten)
  - typ checkliste / plan / register  ->  vorlagen/<id>.xlsx  (Excel-Tabelle mit passenden Spalten)

Aufruf:  python3 tools/vorlagen.py
Danach die Dateien committen (sie sind Teil der Seite, keine Buildnoetigung).
Freie Zusammenfassungen - kein Normtext.
"""

import json
import os
import zipfile
from xml.sax.saxutils import escape

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "vorlagen")

# Spalten je Dokument-Typ (Excel-Vorlagen)
TYP_SPALTEN = {
    "checkliste": ["Nr", "Pruefpunkt", "Antwort (ja / teilweise / nein)", "Bemerkung", "Pruefer:in", "Datum"],
    "plan": ["Nr", "Massnahme / Position", "Verantwortlich", "Start", "Ende", "Status", "Fortschritt %", "Bemerkung"],
    "register": ["Nr", "Eintrag", "Kategorie", "Verantwortlich", "Datum", "Status", "Nachweis", "Bemerkung"],
}
LEERZEILEN = 12  # vorbefuellte leere Zeilen


def docx_bauen(pfad, doc, norm_namen):
    def p(text, style=None, bold=False):
        rpr = ""
        if bold:
            rpr = "<w:rPr><w:b/></w:rPr>"
        ppr = ""
        if style:
            ppr = '<w:pPr><w:pStyle w:val="%s"/></w:pPr>' % style
        return '<w:p>%s<w:r>%s<w:t xml:space="preserve">%s</w:t></w:r></w:p>' % (ppr, rpr, escape(text))

    body = []
    body.append(p(doc["name"], "Title"))
    body.append(p("Vorlage \u00b7 Normen-Atlas (freie Zusammenfassung, kein Normtext)"))
    body.append(p(""))
    body.append(p("Zweck", "Heading1"))
    body.append(p(doc["beschreibung"]))
    body.append(p("Aufbau dieser Vorlage", "Heading1"))
    for i, punkt in enumerate(doc.get("inhalte", []), 1):
        body.append(p("%d. %s" % (i, punkt), "Heading2"))
        body.append(p("[Hier einfuegen / ausfuellen]"))
    body.append(p("Normen-Bezug", "Heading1"))
    for norm_id, refs in sorted((doc.get("normRefs") or {}).items()):
        body.append(p("\u2022 %s \u2013 %s" % (norm_namen.get(norm_id, norm_id), refs)))
    body.append(p(""))
    body.append(p("Hinweis: Inhalte sind freie Zusammenfassungen. Massgeblich ist ausschliesslich die "
                  "bei DIN Media (bis 2024 Beuth-Verlag) erworbene Norm."))

    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                '<w:body>' + "".join(body) + "</w:body></w:document>")

    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/word/document.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                     '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/officeDocument" Target="word/document.xml"/></Relationships>')

    with zipfile.ZipFile(pfad, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/document.xml", document)


def xlsx_bauen(pfad, doc, spalten):
    def zelle(ref, wert, typ="s"):
        if wert is None:
            return '<c r="%s"/>' % ref
        return '<c r="%s" t="%s"><v>%s</v></c>' % (ref, typ, wert)

    def zahl_zelle(ref, wert):
        return '<c r="%s"><v>%d</v></c>' % (ref, wert)

    def spalten_name(i):
        name = ""
        i += 1
        while i:
            i, rest = divmod(i - 1, 26)
            name = chr(65 + rest) + name
        return name

    zeilen = []
    # Kopfzeile
    zellen = []
    for i, s in enumerate(spalten):
        zellen.append('<c r="%s1" t="s"><v>%d</v></c>' % (spalten_name(i), i))
    zeilen.append('<row r="1">%s</row>' % "".join(zellen))
    # Leere, nummerierte Zeilen
    for r in range(2, 2 + LEERZEILEN):
        zellen = ['<c r="A%d"><v>%d</v></c>' % (r, r - 1)]
        for i in range(1, len(spalten)):
            zellen.append('<c r="%s%d"/>' % (spalten_name(i), r))
        zeilen.append('<row r="%d">%s</row>' % (r, "".join(zellen)))

    shared = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="%d" uniqueCount="%d">'
              % (len(spalten), len(spalten))
              + "".join("<si><t>%s</t></si>" % escape(s) for s in spalten)
              + "</sst>")
    sheet = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
             '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
             '<sheetData>' + "".join(zeilen) + "</sheetData></worksheet>")
    workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                '<sheets><sheet name="Vorlage" sheetId="1" r:id="rId1"/></sheets></workbook>')
    wb_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/worksheet" Target="worksheets/sheet1.xml"/>'
               '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/styles" Target="styles.xml"/>'
               '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/sharedStrings" Target="sharedStrings.xml"/>'
               '</Relationships>')
    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/xl/workbook.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                     '<Override PartName="/xl/worksheets/sheet1.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                     '<Override PartName="/xl/styles.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                     '<Override PartName="/xl/sharedStrings.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
                     '</Types>')
    root_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                 '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
                 'relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
              '<fonts count="1"><font/></fonts>'
              '<fills count="1"><fill/></fills>'
              '<borders count="1"><border/></borders>'
              '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
              '<cellXfs count="1"><xf/></cellXfs></styleSheet>')

    with zipfile.ZipFile(pfad, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", root_rels)
        z.writestr("xl/workbook.xml", workbook)
        z.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        z.writestr("xl/worksheets/sheet1.xml", sheet)
        z.writestr("xl/sharedStrings.xml", shared)
        z.writestr("xl/styles.xml", styles)


def main():
    with open(os.path.join(ROOT, "data", "dokumente.json"), encoding="utf-8") as f:
        daten = json.load(f)
    with open(os.path.join(ROOT, "data", "normen", "manifest.json"), encoding="utf-8") as f:
        manifest = json.load(f)
    norm_namen = {m["id"]: m["name"] for m in manifest["normen"]}

    os.makedirs(OUT, exist_ok=True)
    erzeugt = []
    for doc in daten["dokumente"]:
        typ = doc["typ"]
        if typ in ("richtlinie", "verfahren"):
            pfad = os.path.join(OUT, doc["id"] + ".docx")
            docx_bauen(pfad, doc, norm_namen)
        elif typ in TYP_SPALTEN:
            pfad = os.path.join(OUT, doc["id"] + ".xlsx")
            xlsx_bauen(pfad, doc, TYP_SPALTEN[typ])
        else:
            raise SystemExit("Unbekannter Typ: %s (%s)" % (typ, doc["id"]))
        erzeugt.append(os.path.basename(pfad))
    print("OK: %d Vorlagen erzeugt:" % len(erzeugt))
    for name in sorted(erzeugt):
        print("  vorlagen/" + name)


if __name__ == "__main__":
    main()
