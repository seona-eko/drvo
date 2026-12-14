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

  /* ---------- PDF (ohne Bibliothek) ----------
   * Auf dem iPhone druckt eine Home-Bildschirm-App mit window.print() nichts – daher eine echte PDF-Datei,
   * die wie Excel geteilt wird (Teilen-Menü bietet dort auch „Drucken“). Schrift Helvetica (in jedem
   * PDF-Leser eingebaut); č ć đ über eigene Zeichenzuordnung, sonst WinAnsi. */
  var HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
    278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,
    667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,
    500,722,500,500,500,334,260,334,584];
  var PDF_ZNAK = { 'č': 0x81, 'ć': 0x8D, 'Č': 0x8F, 'Ć': 0x90, 'đ': 0x9D, 'Đ': 0xD0, 'š': 0x9A, 'Š': 0x8A, 'ž': 0x9E, 'Ž': 0x8E, '³': 0xB3, '–': 0x96 };
  function pdfTekst(t) {
    var o = '';
    String(t).split('').forEach(function (z) {
      var c = z.charCodeAt(0);
      if (PDF_ZNAK[z]) c = PDF_ZNAK[z]; else if (c < 32 || c > 126) c = 63;
      var ch = String.fromCharCode(c);
      o += (ch === '(' || ch === ')' || ch === '\\') ? '\\' + ch : ch;
    });
    return o;
  }
  function sirina(t, vel) {
    var w = 0;
    String(t).split('').forEach(function (z) { var c = z.charCodeAt(0); w += (c >= 32 && c <= 126) ? HELV[c - 32] : 556; });
    return w * vel / 1000;
  }
  function pdf(popis) {
    var W = 595, H = 842, M = 40, RED = 16;
    // Spalten: Text, rechter bzw. linker Rand, ausrichten
    var K = [['Br.', 62, 'd'], ['Vrsta', 72, 'l'], ['Klasa', 210, 'l'], ['Duljina m', 315, 'd'], ['Promjer cm', 390, 'd'],
      ['Kora cm', 450, 'd'], ['Kom', 490, 'd'], ['m³', 555, 'd']];
    function celija(t, k, y, f, vel) {
      var x = K[k][2] === 'd' ? K[k][1] - sirina(t, vel) : K[k][1];
      return 'BT /' + f + ' ' + vel + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td (' + pdfTekst(t) + ') Tj ET\n';
    }
    function red(v, y, f) { return v.map(function (t, k) { return t === '' ? '' : celija(t, k, y, f, 10); }).join(''); }
    function crta(y, d) { return d + ' w ' + M + ' ' + y + ' m ' + (W - M) + ' ' + y + ' l S\n'; }
    var stavke = popis.stavke.slice().sort(function (a, b) { return a.nr - b.nr; });
    var stranice = [], s = '', y = 0;
    function nova() {
      if (s) stranice.push(s);
      y = H - M;
      s = '0.2 0.2 0.2 rg 0.6 0.6 0.6 RG\n';
      if (!stranice.length) {
        s += 'BT /F2 16 Tf ' + M + ' ' + (y - 16) + ' Td (' + pdfTekst(popis.naziv) + ') Tj ET\n';
        s += 'BT /F1 10 Tf ' + M + ' ' + (y - 34) + ' Td (' + pdfTekst(datum(popis.datum)) + ') Tj ET\n';
        y -= 64;
      } else y -= 10;
      s += red(K.map(function (k) { return k[0]; }), y, 'F2'); s += crta(y - 5, 0.8); y -= RED + 4;
    }
    nova();
    stavke.forEach(function (st) {
      if (y < M + 40) nova();
      s += red([String(st.nr), st.vrsta || '', st.klasa || '', fmt(broj(st.duljina)), fmt(broj(st.promjer)),
        broj(st.odbitak) ? fmt(broj(st.odbitak)) : '', String(broj(st.kom) || 1), fmt(volumenStavke(st), 3)], y, 'F1');
      y -= RED;
    });
    if (y < M + 40) nova();
    s += crta(y + RED - 5, 0.8);
    s += red(['', 'Ukupno', '', '', '', '', String(komada(stavke)), fmt(ukupno(stavke), 3)], y - 2, 'F2');
    stranice.push(s);
    var n = stranice.length;
    stranice = stranice.map(function (t, i) {
      return n > 1 ? t + 'BT /F1 9 Tf ' + (W - M - 30) + ' ' + (M - 16) + ' Td (' + (i + 1) + ' / ' + n + ') Tj ET\n' : t;
    });
    // Objekte: 1 Katalog, 2 Seiten, 3/4 Schriften, dann je Seite: Seite + Inhalt
    var enc = '<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [129 /ccaron 141 /cacute 143 /Ccaron 144 /Cacute 157 /dcroat] >>';
    var obj = ['<< /Type /Catalog /Pages 2 0 R >>', '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding ' + enc + ' >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding ' + enc + ' >>'];
    var kids = [];
    stranice.forEach(function (t) {
      var pi = obj.length + 1; kids.push(pi + ' 0 R');
      obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (pi + 1) + ' 0 R >>');
      obj.push('<< /Length ' + t.length + ' >>\nstream\n' + t + 'endstream');
    });
    obj[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>';
    var out = '%PDF-1.4\n%âãÏÓ\n', mjesta = [];
    obj.forEach(function (o, i) { mjesta.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n' +
      mjesta.map(function (m) { return ('000000000' + m).slice(-10) + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    var b = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255;
    return b;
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

  return { pdf: pdf, xlsx: xlsx, crc32: crc32, utf8: utf8, broj: broj, volumen: volumen, volumenStavke: volumenStavke, ukupno: ukupno, komada: komada,
           fmt: fmt, datum: datum, csv: csv, tekst: tekst, kartaLink: kartaLink,
           KORA: KORA, KORA_VERZIJA: KORA_VERZIJA, odbitak: odbitak, citajTablicu: citajTablicu, pisiTablicu: pisiTablicu };
})();

if (typeof module !== 'undefined') module.exports = Racun;
