/**
 * Rechnung für Rundholz (reine Funktionen, auch in Node testbar).
 * Huber: V = π/4 · d² · L  (d in cm → m, L in m), je Stamm auf 3 Dezimalen gerundet.
 */
var Racun = (function () {
  function r3(x) { return Math.round(x * 1000 + 1e-9) / 1000; }

  function broj(s) {
    if (typeof s === 'number') return s;
    var x = parseFloat(String(s || '').replace(',', '.'));
    return isFinite(x) ? x : 0;
  }

  /** Volumen eines Stammes in m³ (gerundet). */
  function volumen(promjerCm, duljinaM) {
    var d = broj(promjerCm) / 100, l = broj(duljinaM);
    if (d <= 0 || l <= 0) return 0;
    return r3(Math.PI / 4 * d * d * l);
  }

  /** Volumen einer Zeile (Stamm × Anzahl); Durchmesser mit Rinde minus Rindenabzug. */
  function volumenStavke(s) {
    return r3(volumen(broj(s.promjer) - broj(s.odbitak), s.duljina) * (broj(s.kom) || 1));
  }

  /* Rindenabzug = doppelte Rindenstärke in vollen cm nach Mittendurchmesser mit Rinde.
     Amtliche Tabelle „Tablica odbitaka kore“, Hrvatske šume d.o.o. (Anon. 2000, HŠPRO), fünf Reihen.
     Belegt sind drei Reihen (Tabelle selbst ist nicht veröffentlicht, Werte aus Fachartikeln):
     A) lužnjak, nizinski brijest, crna joha, bijela vrba, bijela i crna topola, trepetljika:
        12–30 cm → 2, 31–39 → 3, ab 40 → 4          (Stankić i dr., Nova meh. šumar. 31/2010, S. 33)
     B) kitnjak, poljski jasen, gorski javor, klen, bagrem, crni i obični orah, pitomi kesten,
        divlja trešnja, lipa, breza, Prunus spp., ostale tvrde listače:
        12–39 cm → 2, ab 40 → 3                       (Đuka i dr., Croat. j. for. eng. 41/2020, Fig. 3B;
                                                       Poršinsky i dr., Šum. list 1–2/2020, slika 4B)
     C) bukva, grab: ab 20 cm → 1, ab 40 → 2          (Prka, Šum. list 7–8/2004, slika 15: 20–35 → 1, 40–75 → 2;
                                                       Grenze zwischen 35 und 40 cm dort nicht genauer angegeben.
                                                       Grab: laut HŠ-Tabelle in derselben Reihe wie Buche, „Grab 40 → 2“)
     Nicht belegt: četinjače u. a. → keine Vorgabe, Abzug von Hand. */
  var NIZ_A = [[12, 2], [31, 3], [40, 4]];
  var NIZ_B = [[12, 2], [40, 3]];
  var NIZ_C = [[20, 1], [40, 2]];
  var KORA = {
    'Hrast lužnjak': NIZ_A, 'Joha': NIZ_A, 'Brijest': NIZ_A, 'Topola, vrba': NIZ_A,
    'Hrast kitnjak': NIZ_B, 'Jasen': NIZ_B, 'Ostale tvrde listače': NIZ_B,
    'Bukva': NIZ_C, 'Grab': NIZ_C
  };
  var KORA_VERZIJA = 3;

  function odbitak(tablica, vrsta, promjer) {
    var t = (tablica || {})[vrsta] || [], d = broj(promjer), o = 0;
    for (var i = 0; i < t.length; i++) if (d >= t[i][0]) o = t[i][1];
    return o;
  }

  /** „12=2 31=3 40=4“ ↔ [[12,2],[31,3],[40,4]] (sortiert, Unsinn wird ignoriert). */
  function citajTablicu(tekst) {
    var t = [];
    String(tekst || '').replace(/(\d+(?:[.,]\d+)?)\s*=\s*(\d+(?:[.,]\d+)?)/g, function (_, a, b) {
      t.push([broj(a), broj(b)]);
    });
    return t.sort(function (x, y) { return x[0] - y[0]; });
  }
  function pisiTablicu(t) {
    return (t || []).map(function (r) { return fmt(r[0]) + '=' + fmt(r[1]); }).join(' ');
  }

  function ukupno(stavke) {
    var v = 0;
    (stavke || []).forEach(function (s) { v += volumenStavke(s); });
    return r3(v);
  }

  function komada(stavke) {
    var n = 0;
    (stavke || []).forEach(function (s) { n += broj(s.kom) || 1; });
    return n;
  }

  /** Zahl mit Dezimalkomma; dec = feste Nachkommastellen, sonst so kurz wie möglich. */
  function fmt(x, dec) {
    x = broj(x);
    var t = dec == null ? String(r3(x)) : x.toFixed(dec);
    return t.replace('.', ',');
  }

  function datum(ms) {
    var d = new Date(ms);
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear() + '.';
  }

  /** CSV für Excel (kroatisch: Semikolon, Dezimalkomma, BOM für Umlaute/č ć š ž). */
  function csv(popis) {
    var redovi = [['Br.', 'Vrsta', 'Klasa', 'Duljina (m)', 'Promjer s korom (cm)', 'Odbitak kore (cm)', 'Promjer bez kore (cm)', 'Kom', 'Volumen (m³)']];
    popis.stavke.forEach(function (s) {
      redovi.push([s.nr, s.vrsta || '', s.klasa || '', fmt(s.duljina), fmt(s.promjer), fmt(broj(s.odbitak)),
        fmt(broj(s.promjer) - broj(s.odbitak)), broj(s.kom) || 1, fmt(volumenStavke(s), 3)]);
    });
    redovi.push(['Ukupno', '', '', '', '', '', '', komada(popis.stavke), fmt(ukupno(popis.stavke), 3)]);
    return '﻿' + [[popis.naziv], ['Datum', datum(popis.datum)], []].concat(redovi).map(function (r) {
      return r.map(function (c) {
        c = String(c);
        return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
      }).join(';');
    }).join('\r\n') + '\r\n';
  }

  /* ---------- Echte Excel-Datei (.xlsx) ohne Bibliothek ----------
     Excel auf dem Handy liest die CSV mit Semikolon oft als eine einzige Spalte.
     Die .xlsx enthält Zahlen als Zahlen (Volumen mit 3 Nachkommastellen) und öffnet überall gleich. */
  function utf8(str) {
    var o = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
        var d = str.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
      }
      if (c < 0x80) o.push(c);
      else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63);
      else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
      else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    }
    return o;
  }
  var CRC = (function () {
    var t = [];
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xffffffff; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  /** ZIP ohne Kompression (Methode 0) – genügt für .xlsx. dateien: [[name, text], …] → Uint8Array */
  function zip(dateien) {
    var out = [], zentral = [], pos = 0;
    function u16(a, v) { a.push(v & 255, v >>> 8 & 255); }
    function u32(a, v) { a.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255); }
    dateien.forEach(function (f) {
      var name = utf8(f[0]), data = utf8(f[1]), crc = crc32(data), h = [];
      u32(h, 0x04034b50); u16(h, 20); u16(h, 0x0800); u16(h, 0); u16(h, 0); u16(h, 33);
      u32(h, crc); u32(h, data.length); u32(h, data.length); u16(h, name.length); u16(h, 0);
      var z = [];
      u32(z, 0x02014b50); u16(z, 20); u16(z, 20); u16(z, 0x0800); u16(z, 0); u16(z, 0); u16(z, 33);
      u32(z, crc); u32(z, data.length); u32(z, data.length); u16(z, name.length); u16(z, 0); u16(z, 0);
      u16(z, 0); u16(z, 0); u32(z, 0); u32(z, pos);
      zentral.push(z.concat(name));
      var teil = h.concat(name, data);
      out.push(teil); pos += teil.length;
    });
    var cd = [].concat.apply([], zentral), e = [];
    u32(e, 0x06054b50); u16(e, 0); u16(e, 0); u16(e, dateien.length); u16(e, dateien.length);
    u32(e, cd.length); u32(e, pos); u16(e, 0);
    var alle = [].concat.apply([], out).concat(cd, e), b = new Uint8Array(alle.length);
    for (var i = 0; i < alle.length; i++) b[i] = alle[i];
    return b;
  }
  function xmlEsc(v) {
    return String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /** Liste als Excel-Arbeitsmappe (Uint8Array). Stile: 1 fett, 2 Zahl 0,000, 3 fett 0,000 */
  function xlsx(popis) {
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    var NS = 'http://schemas.openxmlformats.org/', MAIN = NS + 'spreadsheetml/2006/main', REL = NS + 'officeDocument/2006/relationships';
    var SP = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    var redovi = [[[popis.naziv, 1]], [['Datum'], [datum(popis.datum)]], [],
      ['Br.', 'Vrsta', 'Klasa', 'Duljina (m)', 'Promjer s korom (cm)', 'Odbitak kore (cm)', 'Promjer bez kore (cm)', 'Kom', 'Volumen (m³)']
        .map(function (t) { return [t, 1]; })];
    popis.stavke.forEach(function (s) {
      redovi.push([[broj(s.nr)], [s.vrsta || ''], [s.klasa || ''], [broj(s.duljina)], [broj(s.promjer)], [broj(s.odbitak)],
        [r3(broj(s.promjer) - broj(s.odbitak))], [broj(s.kom) || 1], [volumenStavke(s), 2]]);
    });
    redovi.push([['Ukupno', 1], [''], [''], [''], [''], [''], [''], [komada(popis.stavke), 1], [ukupno(popis.stavke), 3]]);
    var sheet = redovi.map(function (red, ri) {
      return '<row r="' + (ri + 1) + '">' + red.map(function (c, ci) {
        var v = c[0], ref = 'ABCDEFGHI'.charAt(ci) + (ri + 1), st = c[1] ? ' s="' + c[1] + '"' : '';
        if (v === '' || v === undefined || v === null) return '';
        if (typeof v === 'number') return isFinite(v) ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '';
        return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var sirine = [6, 22, 8, 12, 20, 18, 20, 8, 14].map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('');
    return zip([
      ['[Content_Types].xml', X + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + SP + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + SP + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + SP + 'styles+xml"/></Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + '<workbook xmlns="' + MAIN + '" xmlns:r="' + REL + '"><sheets><sheet name="Popis" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', X + '<styleSheet xmlns="' + MAIN + '"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>'],
      ['xl/worksheets/sheet1.xml', X + '<worksheet xmlns="' + MAIN + '"><cols>' + sirine + '</cols><sheetData>' + sheet + '</sheetData></worksheet>']
    ]);
  }

  /** Link, der auf jedem Handy die Karte öffnet (Google Maps, auch Apple Karten erkennt ihn). */
  function kartaLink(l) {
    return 'https://maps.google.com/?q=' + l.lat.toFixed(6) + ',' + l.lon.toFixed(6);
  }

  /** Kurztext für WhatsApp/SMS. */
  function tekst(popis, lokacija) {
    var po = {};
    popis.stavke.forEach(function (s) {
      var k = (s.vrsta || '—') + (s.klasa ? ' ' + s.klasa : '');
      po[k] = po[k] || { v: 0, n: 0 };
      po[k].v += volumenStavke(s);
      po[k].n += broj(s.kom) || 1;
    });
    var linije = [popis.naziv + ' · ' + datum(popis.datum)];
    Object.keys(po).sort().forEach(function (k) {
      linije.push(k + ': ' + fmt(po[k].v, 3) + ' m³ (' + po[k].n + ' kom)');
    });
    linije.push('Ukupno: ' + fmt(ukupno(popis.stavke), 3) + ' m³ · ' + komada(popis.stavke) + ' kom');
    if (lokacija) linije.push('Lokacija: ' + kartaLink(lokacija));
    return linije.join('\n');
  }

  return { xlsx: xlsx, crc32: crc32, utf8: utf8, broj: broj, volumen: volumen, volumenStavke: volumenStavke, ukupno: ukupno, komada: komada,
           fmt: fmt, datum: datum, csv: csv, tekst: tekst, kartaLink: kartaLink,
           KORA: KORA, KORA_VERZIJA: KORA_VERZIJA, odbitak: odbitak, citajTablicu: citajTablicu, pisiTablicu: pisiTablicu };
})();

if (typeof module !== 'undefined') module.exports = Racun;
