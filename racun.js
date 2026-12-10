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

  return { broj: broj, volumen: volumen, volumenStavke: volumenStavke, ukupno: ukupno, komada: komada,
           fmt: fmt, datum: datum, csv: csv, tekst: tekst, kartaLink: kartaLink,
           KORA: KORA, KORA_VERZIJA: KORA_VERZIJA, odbitak: odbitak, citajTablicu: citajTablicu, pisiTablicu: pisiTablicu };
})();

if (typeof module !== 'undefined') module.exports = Racun;
