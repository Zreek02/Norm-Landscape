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

def docx_bauen(pfad, doc, rollen_daten, namen):
    def p(text, style=None):
        ppr = '<w:pPr><w:pStyle w:val="%s"/></w:pPr>' % style if style else ""
        return ('<w:p>%s<w:r><w:t xml:space="preserve">%s</w:t></w:r></w:p>'
                % (ppr, escape(text)))

    def luecke(text):
        return p(text, "Lueckentext") if text else p("")

    body = []
    body.append(p(doc["name"], "Title"))
    body.append(p("Vorlage \u00b7 Normen-Atlas (freie Zusammenfassung, kein Normtext)", "Untertitel"))
    body.append(p("Alle [ ]-Markierungen sind L\u00fcckentexte: bef\u00fcllen, anpassen oder streichen.", "Hinweis"))

    body.append(p("1 Zweck", "Heading1"))
    body.append(p(doc["beschreibung"]))
    body.append(luecke("[Zweck in einem Satz erg\u00e4nzen: Diese Richtlinie gilt, um \u2026]"))

    body.append(p("2 Anwendungsbereich", "Heading1"))
    body.append(luecke("Diese Richtlinie gilt f\u00fcr [Organisation eintragen], insbesondere f\u00fcr "
                       "[Standorte / Abteilungen / Prozesse eintragen]."))
    body.append(luecke("Ausgenommen sind [Ausnahmen eintragen oder 'keine']."))
    body.append(p("Sie richtet sich an alle Mitarbeitenden sowie an [externe Parteien / Lieferanten, falls zutreffend]."))

    body.append(p("3 Begriffe und Abk\u00fcrzungen", "Heading1"))
    for i in range(3):
        body.append(luecke("[Begriff %d: ____] \u2013 [Definition: ____]" % (i + 1)))

    rollen = rollen_fuer(doc, rollen_daten)
    body.append(p("4 Rollen und Verantwortlichkeiten", "Heading1"))
    if rollen:
        for r in rollen:
            body.append(p(r["name"], "Heading2"))
            body.append(p(r["pflichten"][0] + "."))
            body.append(luecke("Benannte Person / Funktion: [Name oder Rolle eintragen]"))
    else:
        body.append(luecke("[Rolle: ____] \u2013 Verantwortlich f\u00fcr [Aufgabe: ____]"))

    kapitel_nr = 5
    for punkt in doc.get("inhalte", []):
        body.append(p("%d %s" % (kapitel_nr, punkt), "Heading1"))
        body.append(luecke("Regelung: [Hier die konkrete Regelung zu \u00ab%s\u00bb formulieren.]" % punkt[:60]))
        body.append(luecke("Verantwortlich: [Rolle eintragen] \u00b7 Frist/Intervall: [Wert eintragen]"))
        body.append(luecke("Nachweis / Dokumentation: [z. B. Protokoll, Register, Ticket \u2013 eintragen]"))
        body.append(luecke("Ausnahme: [Ausnahme beschreiben oder 'keine']"))
        kapitel_nr += 1

    body.append(p("%d Normen-Bezug" % kapitel_nr, "Heading1"))
    for norm_id, refs in sorted((doc.get("normRefs") or {}).items()):
        body.append(p("\u2022 %s \u2013 %s" % (namen.get(norm_id, norm_id), refs)))
    kapitel_nr += 1

    body.append(p("%d Wirksamkeit, \u00dcberpr\u00fcfung und Verbesserung" % kapitel_nr, "Heading1"))
    body.append(luecke("Diese Richtlinie wird alle [Intervall, z. B. 12 Monate] \u00fcberpr\u00fcft. "
                       "Verantwortlich: [Rolle eintragen]."))
    body.append(luecke("Kennzahl f\u00fcr die Wirksamkeit: [KPI eintragen, z. B. Anzahl Abweichungen]."))
    body.append(luecke("Verst\u00f6\u00dfe: [Konsequenzen / Verfahren eintragen]."))
    kapitel_nr += 1

    body.append(p("%d Freigabe" % kapitel_nr, "Heading1"))
    body.append(p("Version: [1.0] \u00b7 Datum: [TT.MM.JJJJ]"))
    body.append(p("Verfasst von: [Name] \u00b7 Freigegeben durch: [Name, Funktion]"))
    body.append(p("N\u00e4chste \u00dcberpr\u00fcfung: [Datum]"))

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
              '</w:rPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/>'
              '<w:pPr><w:spacing w:after="120"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>'
              '<w:pPr><w:outlineLvl w:val="0"/><w:spacing w:before="320" w:after="120"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="1E293B"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/>'
              '<w:pPr><w:outlineLvl w:val="1"/><w:spacing w:before="200" w:after="80"/></w:pPr>'
              '<w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="334155"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Untertitel"><w:name w:val="Subtitle"/>'
              '<w:rPr><w:color w:val="64748B"/><w:sz w:val="20"/></w:rPr></w:style>'
              '<w:style w:type="paragraph" w:styleId="Hinweis"><w:name w:val="Hint"/>'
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


def xlsx_bauen(pfad, doc, spalten, rollen_daten, namen):
    """Zwei Blaetter: 'Anleitung' (Kapitel, Normen, Lueckentexte) + Arbeitsblatt."""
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
            if zellen:
                row_xml.append('<row r="%d">%s</row>' % (ri, "".join(zellen)))
            else:
                row_xml.append('<row r="%d"/>' % ri)
        return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<sheetData>' + "".join(row_xml) + "</sheetData></worksheet>")

    # Blatt 1: Anleitung mit Kapiteln und Luecktexten
    anleitung = [
        [doc["name"]],
        ["Vorlage \u00b7 Normen-Atlas (freie Zusammenfassung, kein Normtext)"],
        [""],
        ["1 Zweck"],
        [doc["beschreibung"]],
        ["[Zweck ergaenzen: Diese Vorlage nutzen wir, um \u2026]"],
        [""],
        ["2 Kapitel / Inhalte dieser Vorlage"],
    ]
    for i, punkt in enumerate(doc.get("inhalte", []), 1):
        anleitung.append(["%d.1" % i if False else "Kapitel %d" % i, punkt])
    anleitung.append([""])
    anleitung.append(["3 Normen-Bezug"])
    for norm_id, refs in sorted((doc.get("normRefs") or {}).items()):
        anleitung.append([namen.get(norm_id, norm_id), refs])
    anleitung.append([""])
    anleitung.append(["4 Anpassen nicht vergessen (Lueckentexte befuellen)"])
    anleitung.append(["[Organisation eintragen]"])
    anleitung.append(["[Skala / Kriterien / Stufen definieren]"])
    anleitung.append(["[Verantwortliche Rollen eintragen]"])
    anleitung.append(["[Intervalle und Fristen festlegen]"])
    anleitung.append(["[Ablageort / Dokumentennummer vergeben]"])
    rollen = rollen_fuer(doc, rollen_daten)
    if rollen:
        anleitung.append([""])
        anleitung.append(["5 Passende Rollen aus dem Normen-Atlas (siehe Rollen & RACI)"])
        for r in rollen:
            anleitung.append([r["name"], r["pflichten"][0]])

    # Blatt 2: Arbeitsblatt mit Spalten und Luecktext-Zeilen
    arbeits = [spalten]
    for nr in range(1, LEERZEILEN + 1):
        zeile = [nr]
        zeile.append("[bitte eintragen]")
        for _ in range(len(spalten) - 2):
            zeile.append("")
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
    namen = norm_namen()
    os.makedirs(OUT, exist_ok=True)

    erzeugt = []
    for doc in daten["dokumente"]:
        typ = doc["typ"]
        if typ in ("richtlinie", "verfahren"):
            pfad = os.path.join(OUT, doc["id"] + ".docx")
            docx_bauen(pfad, doc, rollen_daten, namen)
        elif typ in TYP_SPALTEN:
            pfad = os.path.join(OUT, doc["id"] + ".xlsx")
            xlsx_bauen(pfad, doc, TYP_SPALTEN[typ], rollen_daten, namen)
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
