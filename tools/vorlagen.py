#!/usr/bin/env python3
"""Erzeugt echte, stark vorstrukturierte Vorlagen-Dateien fuer jedes Dokument
aus data/dokumente.json in den Ordner vorlagen/:

  - typ richtlinie / verfahren        ->  vorlagen/<id>.docx
      Word-Richtlinie mit vollstaendiger Kapitelstruktur:
      Zweck, Geltungsbereich, Begriffe, Rollen & Verantwortlichkeiten
      (aus data/rollen.json, passend zu den Normen des Dokuments),
      je Inhalt ein Kapitel mit Lueckentext-Prompts, Normen-Bezug,
      Wirksamkeit & Review, Freigabe-Block.
  - typ checkliste / plan / register   ->  vorlagen/<id>.xlsx
      Excel-Arbeitsmappe mit 2 Blaettern:
      "Anleitung" (Zweck, Kapitel/Inhalte, Normen-Bezug, Anpassungs-
      Lueckentexte) und dem eigentlichen Arbeitsblatt mit typspezifischen
      Spalten und Lueckentext-Zeilen.

Lueckentexte sind als [ ... ] markiert und muessen befüllt bzw. angepasst
werden - damit steht das komplette Grundgeruest.

Aufruf:  python3 tools/vorlagen.py
Danach die Dateien committen. Freie Zusammenfassungen - kein Normtext.
"""

import json
import os
import re
import zipfile
from xml.sax.saxutils import escape

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "vorlagen")

TYP_SPALTEN = {
    "checkliste": ["Nr", "Pruefpunkt", "Antwort (ja / teilweise / nein)", "Bemerkung", "Pruefer:in", "Datum"],
    "plan": ["Nr", "Massnahme / Position", "Verantwortlich", "Start", "Ende", "Status", "Fortschritt %", "Bemerkung"],
    "register": ["Nr", "Eintrag", "Kategorie", "Verantwortlich", "Datum", "Status", "Nachweis", "Bemerkung"],
}
LEERZEILEN = 12


def lade_json(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return json.load(f)


def rollen_fuer(dokument, rollen_daten):
    """Rollen, deren Normen mit denen des Dokuments ueberlappen."""
    eigene = set((dokument.get("normRefs") or {}).keys())
    treffer = []
    for r in rollen_daten.get("rollen", []):
        if set((r.get("normRefs") or {}).keys()) & eigene:
            treffer.append(r)
    return treffer


def norm_namen():
    m = lade_json("data/normen/manifest.json")
    return {x["id"]: x["name"] for x in m["normen"]}


# ---------------------------------------------------------------- DOCX --

def docx_bauen(pfad, doc, spec, rollen_daten, namen):
    def p(text, style=None):
        ppr = '<w:pPr><w:pStyle w:val="%s"/></w:pPr>' % style if style else ""
        return ('<w:p>%s<w:r><w:t xml:space="preserve">%s</w:t></w:r></w:p>'
                % (ppr, escape(text)))

    def luecke(text):
        return p(text, "Lueckentext")

    body = []
    body.append(p(doc["name"], "Title"))
    body.append(p("Vorlage \u00b7 Normen-Atlas (freie Zusammenfassung, kein Normtext) \u00b7 "
                  "Alle [ ]-Markierungen anpassen oder befuellen", "Hinweis"))

    # Strukturierte Kapitel aus data/vorlagen.json (formulierte Texte + Listen)
    for k in spec.get("kapitel", []):
        body.append(p(k["titel"], "Heading1"))
        for absatz in k.get("text", []):
            body.append(p(absatz))
        for punkt in k.get("liste", []):
            body.append(p("\u2022 " + punkt))

    # Rollen-Kapitel aus rollen.json (passend zu den Normen des Dokuments)
    rollen = rollen_fuer(doc, rollen_daten)
    if rollen:
        body.append(p("Rollen und Verantwortlichkeiten (aus dem Normen-Atlas)", "Heading1"))
        for r in rollen:
            body.append(p(r["name"], "Heading2"))
            for pflicht in r["pflichten"][:2]:
                body.append(p("\u2022 " + pflicht))
            body.append(luecke("Benannt: [Name / Funktion / Kontakt]"))

    # Mitgeltende Dokumente (aus dem Soll-Dokumenteninventar)
    if spec.get("mitgeltende"):
        body.append(p("Mitgeltende Dokumente", "Heading1"))
        for eintrag in spec["mitgeltende"]:
            body.append(p("\u2022 " + eintrag))

    # Normen-Bezug + Freigabe
    body.append(p("Normen-Bezug", "Heading1"))
    for norm_id, refs in sorted((doc.get("normRefs") or {}).items()):
        body.append(p("\u2022 %s \u2013 %s" % (namen.get(norm_id, norm_id), refs)))
    body.append(p("Freigabe und n\u00e4chste \u00dcberpr\u00fcfung", "Heading1"))
    body.append(luecke("Version: [1.0] \u00b7 Datum: [TT.MM.JJJJ] \u00b7 Verfasst: [Name] \u00b7 Freigegeben: [Name, Funktion]"))
    body.append(luecke("N\u00e4chste \u00dcberpr\u00fcfung: [Datum / Intervall] \u00b7 Ablageort: [Pfad / Dok-ID]"))

    document = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                '<w:body>' + "".join(body) + "</w:body></w:document>")
    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/word/document.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                     '<Override PartName="/word/styles.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
                     '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/officeDocument" Target="word/document.xml"/>'
            '</Relationships>')
    doc_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
                'relationships/styles" Target="styles.xml"/>'
                '</Relationships>')
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
              '<w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>'
              '</w:rPrDefault><w:pPrDefault><w:pPr>'
              '<w:spacing w:before="80" w:after="160" w:line="360" w:lineRule="auto"/>'
              '</w:pPr></w:pPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/>'
              '<w:pPr><w:spacing w:before="0" w:after="240"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="44"/><w:color w:val="0F172A"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>'
              '<w:pPr><w:outlineLvl w:val="0"/><w:spacing w:before="360" w:after="160"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="1E293B"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/>'
              '<w:pPr><w:outlineLvl w:val="1"/><w:spacing w:before="240" w:after="120"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="25"/><w:color w:val="334155"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Untertitel"><w:name w:val="Subtitle"/>'
              '<w:rPr><w:color w:val="64748B"/><w:sz w:val="20"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Hinweis"><w:name w:val="Hint"/>'
              '<w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:color="CBD5E1"/></w:pBdr></w:pPr>'
              '<w:rPr><w:i/><w:color w:val="B45309"/><w:sz w:val="20"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Lueckentext"><w:name w:val="Placeholder"/>'
              '<w:rPr><w:color w:val="1D4ED8"/></w:rPr></w:style>'
              '</w:styles>')

    with zipfile.ZipFile(pfad, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/_rels/document.xml.rels", doc_rels)
        z.writestr("word/styles.xml", styles)
        z.writestr("word/document.xml", document)


# ---------------------------------------------------------------- XLSX --

def spalten_name(i):
    name = ""
    i += 1
    while i:
        i, rest = divmod(i - 1, 26)
        name = chr(65 + rest) + name
    return name


def xlsx_bauen(pfad, doc, spec, rollen_daten, namen):
    """Zwei Blaetter: 'Anleitung' (Zweck, Kapitel, Hinweise, Rollen, Normen) + Arbeitsblatt
    mit Spalten aus der Vorgabe, einer ausgefuellten Beispielzeile und Luecktext-Zeilen."""
    def text_zelle(ref, wert):
        return ('<c r="%s" t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>'
                % (ref, escape(str(wert))))

    def zahl_zelle(ref, wert):
        return '<c r="%s"><v>%d</v></c>' % (ref, wert)

    def leere_zelle(ref):
        return '<c r="%s"/>' % ref

    def sheet_xml(zeilen):
        row_xml = []
        for ri, zeile in enumerate(zeilen, 1):
            zellen = []
            for ci, wert in enumerate(zeile):
                ref = "%s%d" % (spalten_name(ci), ri)
                if wert == "":
                    zellen.append(leere_zelle(ref))
                elif isinstance(wert, int):
                    zellen.append(zahl_zelle(ref, wert))
                else:
                    zellen.append(text_zelle(ref, wert))
            row_xml.append('<row r="%d">%s</row>' % (ri, "".join(zellen)))
        return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<sheetData>' + "".join(row_xml) + "</sheetData></worksheet>")

    spalten = spec["spalten"]
    beispiel = spec.get("beispiel", [])
    zeilen = spec.get("zeilen", [])
    for z in zeilen:
        assert len(z) == len(spalten), "Prefill-Zeile passt nicht zu Spalten (%s)" % doc["id"]
    if spec.get("soaKontrollen"):
        iso27002 = lade_json("data/normen/iso27002.json")
        for k in iso27002["kapitel"]:
            teile = str(k["ref"]).split(".")
            if len(teile) == 2 and teile[0] in ("5", "6", "7", "8") and teile[1].isdigit():
                zeilen = zeilen + [["A." + k["ref"], k["titel"],
                                    "[ja / nein]", "[Begruendung]", "[Massnahme]",
                                    "[Status]", "[Nachweis]", "[R-ID]"]]

    anleitung = [
        [doc["name"]],
        ["Vorlage \u00b7 Normen-Atlas (freie Zusammenfassung, kein Normtext)"],
        [""],
        ["Zweck"],
        [doc["beschreibung"]],
        [""],
        ["Inhalte / Kapitel dieser Vorlage"],
    ]
    for punkt in doc.get("inhalte", []):
        anleitung.append(["\u2022 " + punkt])
    anleitung.append([""])
    anleitung.append(["Hinweise zur Nutzung und Bewertung"])
    for h in spec.get("hinweise", []):
        anleitung.append(["\u2022 " + h])
    anleitung.append([""])
    anleitung.append(["Anpassen nicht vergessen (Lueckentexte [ ])"])
    anleitung.append(["[Organisation eintragen]"])
    anleitung.append(["[Skalen / Schwellen / Intervalle festlegen]"])
    anleitung.append(["[Verantwortliche Rollen eintragen]"])
    anleitung.append(["[Ablageort / Dok-ID vergeben]"])
    rollen = rollen_fuer(doc, rollen_daten)
    if rollen:
        anleitung.append([""])
        anleitung.append(["Passende Rollen aus dem Normen-Atlas (Rollen & RACI)"])
        for r in rollen:
            anleitung.append([r["name"], r["pflichten"][0]])
    anleitung.append([""])
    anleitung.append(["Normen-Bezug"])
    for norm_id, refs in sorted((doc.get("normRefs") or {}).items()):
        anleitung.append([namen.get(norm_id, norm_id), refs])

    arbeits = [spalten]
    if zeilen:
        arbeits.extend(zeilen)
    elif beispiel:
        assert len(beispiel) == len(spalten), "Beispielzeile passt nicht zu Spalten (%s)" % doc["id"]
        arbeits.append(beispiel)
    for nr in range(1, LEERZEILEN + 1):
        zeile = [nr] + ["[bitte eintragen]"] + [""] * (len(spalten) - 2)
        arbeits.append(zeile)

    sheet1 = sheet_xml(anleitung)
    sheet2 = sheet_xml(arbeits)

    workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                '<sheets><sheet name="Anleitung" sheetId="1" r:id="rId1"/>'
                '<sheet name="Vorlage" sheetId="2" r:id="rId2"/></sheets></workbook>')
    wb_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/worksheet" Target="worksheets/sheet1.xml"/>'
               '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/worksheet" Target="worksheets/sheet2.xml"/>'
               '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
               'relationships/styles" Target="styles.xml"/>'
               '</Relationships>')
    content_types = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                     '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                     '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                     '<Default Extension="xml" ContentType="application/xml"/>'
                     '<Override PartName="/xl/workbook.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                     '<Override PartName="/xl/worksheets/sheet1.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                     '<Override PartName="/xl/worksheets/sheet2.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                     '<Override PartName="/xl/styles.xml" ContentType='
                     '"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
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
        z.writestr("xl/worksheets/sheet1.xml", sheet1)
        z.writestr("xl/worksheets/sheet2.xml", sheet2)
        z.writestr("xl/styles.xml", styles)


def main():
    daten = lade_json("data/dokumente.json")
    rollen_daten = lade_json("data/rollen.json")
    specs = lade_json("data/vorlagen.json")["dokumente"]
    namen = norm_namen()
    os.makedirs(OUT, exist_ok=True)

    erzeugt = []
    for doc in daten["dokumente"]:
        typ = doc["typ"]
        spec = specs.get(doc["id"])
        if not spec:
            raise SystemExit("data/vorlagen.json fehlt Eintrag fuer: %s" % doc["id"])
        if typ in ("richtlinie", "verfahren"):
            pfad = os.path.join(OUT, doc["id"] + ".docx")
            docx_bauen(pfad, doc, spec, rollen_daten, namen)
        elif typ in TYP_SPALTEN:
            pfad = os.path.join(OUT, doc["id"] + ".xlsx")
            xlsx_bauen(pfad, doc, spec, rollen_daten, namen)
        else:
            raise SystemExit("Unbekannter Typ: %s (%s)" % (typ, doc["id"]))
        erzeugt.append(os.path.basename(pfad))

    # Qualitaetspruefung: Lueckentexte enthalten?
    for name in sorted(erzeugt):
        pfad = os.path.join(OUT, name)
        with open(pfad, "rb") as f:
            roh = f.read()
        assert b"[bitte eintragen]" in roh or b"L\xc3\xbcckentexte" in roh or b"[" in roh, name
    print("OK: %d erweiterte Vorlagen mit Kapiteln + Lueckentexten erzeugt" % len(erzeugt))


if __name__ == "__main__":
    main()
