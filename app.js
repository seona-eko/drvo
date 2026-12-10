/**
 * Drvo – Holzaufnahme: Durchmesser × Länge (× Anzahl) = Volumen, Liste mit Summe und Stückzahl.
 * Alles lokal (IndexedDB), ohne Konto, ohne Netz.
 */
(function () {
  var VRSTE = ['Hrast lužnjak', 'Hrast kitnjak', 'Jasen', 'Bukva', 'Grab', 'Joha', 'Brijest', 'Topola, vrba',
               'Ostale tvrde listače'];
  // was in den zusammengefassten Einträgen steckt (Tabelle HŠ)
  var SADRZI = { 'Topola, vrba': 'i trepetljika',
                 'Ostale tvrde listače': 'javor, klen, trešnja, lipa, orah, kesten, bagrem, breza' };
  var STARE = { 'Hrast': 'Hrast lužnjak', 'Topola': 'Topola, vrba', 'Vrba': 'Topola, vrba', 'Lipa': 'Ostale tvrde listače' };
  var KLASE = ['', 'F1', 'F2', 'P1', 'P2', 'P3', 'VM'];   // leer = ohne Klasse
  var REDOSLIJED = ['promjer', 'odbitak', 'duljina', 'kom'];
  var MAKS = { duljina: 5, promjer: 5, odbitak: 3, kom: 3 };

  var $ = function (id) { return document.getElementById(id); };
  var S = null;           // gespeicherter Zustand
  var aktivno = 'promjer';
  var svjeze = false;     // nächste Ziffer ersetzt den Inhalt (Feld frisch angetippt)
  var noviId = null;      // nur der gerade hinzugefügte Stamm wird eingeblendet (sonst Flackern)

  function noviPopis(naziv) {
    var t = Date.now();
    return { id: 'p' + t.toString(36), naziv: naziv || ('Popis ' + Racun.datum(t)), datum: t, stavke: [], nr: 0 };
  }
  function popis() {
    for (var i = 0; i < S.popisi.length; i++) if (S.popisi[i].id === S.aktivni) return S.popisi[i];
    S.aktivni = S.popisi[0].id;
    return S.popisi[0];
  }
  /* Doppelt speichern (IndexedDB + localStorage): fällt ein Speicher aus, bleibt der andere.
     Beim Start gewinnt der neuere Stand (S.v = Zeitstempel). */
  var greskaPrikazana = false;
  function spremi() {
    S.v = Date.now();
    var okLS = true;
    try { localStorage.setItem('drvo-stanje', JSON.stringify(S)); } catch (e) { okLS = false; }
    DB.set('stanje', JSON.parse(JSON.stringify(S))).catch(function () {
      if (!okLS && !greskaPrikazana) { greskaPrikazana = true; poruka('Spremanje nije uspjelo!'); }
    });
  }
  function ucitaj() {
    var ls = null;
    try { ls = JSON.parse(localStorage.getItem('drvo-stanje') || 'null'); } catch (e) { ls = null; }
    var idb;
    try { idb = DB.get('stanje').catch(function () { return null; }); } catch (e) { idb = Promise.resolve(null); }
    var rok = new Promise(function (ok) { setTimeout(function () { ok(null); }, 2500); });
    return Promise.race([idb, rok]).then(function (db) {
      if (db && ls) return (db.v || 0) >= (ls.v || 0) ? db : ls;
      return db || ls;
    });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* Rindenabzug aus der Tabelle, solange er nicht von Hand überschrieben wurde. */
  function tablicaVrste() { return (S.kora || {})[S.vrsta] || []; }
  function autoKora() {
    if (S.unos.koraRucno) return;
    S.unos.odbitak = S.unos.promjer === '' ? '' : String(Racun.odbitak(S.kora, S.vrsta, S.unos.promjer));
  }

  /* ---------- Anzeige ---------- */
  function prikaziUnos() {
    var dd = Racun.broj(S.unos.promjer), ll = Racun.broj(S.unos.duljina);
    $('u-promjer').classList.toggle('vidi', S.unos.promjer !== '' && dd > 0 && dd < 20);
    $('u-duljina').classList.toggle('vidi', S.unos.duljina !== '' && ll > 0 && ll < 2);
    $('kora-izvor').textContent = S.unos.koraRucno ? 'ručno' : (tablicaVrste().length ? 'po tablici' : 'nema tablice');
    REDOSLIJED.forEach(function (k) {
      $('v-' + k).textContent = S.unos[k];
      var el = document.querySelector('[data-polje="' + k + '"]');
      el.classList.toggle('aktivno', k === aktivno);
      el.classList.toggle('svjeze', k === aktivno && svjeze && S.unos[k] !== '');
    });
    var v = Racun.volumenStavke({ promjer: S.unos.promjer, odbitak: S.unos.odbitak, duljina: S.unos.duljina, kom: S.unos.kom });
    var neto = Racun.broj(S.unos.promjer) - Racun.broj(S.unos.odbitak);
    $('v-neto').textContent = S.unos.promjer !== '' && neto > 0 ? '(' + Racun.fmt(neto) + ' cm)' : '';
    $('v-volumen').textContent = Racun.fmt(v, 3);
  }

  function prikaziListu() {
    var p = popis();
    $('naziv-popisa').textContent = p.naziv;
    $('z-ukupno').textContent = Racun.fmt(Racun.ukupno(p.stavke), 3);
    $('z-komada').textContent = Racun.komada(p.stavke);
    $('prazno').style.display = p.stavke.length ? 'none' : '';
    var html = '';
    for (var i = p.stavke.length - 1; i >= 0; i--) {
      var s = p.stavke[i];
      html += '<button class="stavka' + (s.id === noviId ? ' nova' : '') + '" data-id="' + s.id + '"><div class="stavka-red">' +
        '<span>' + Racun.fmt(s.duljina) + ' m</span><span>' + Racun.fmt(s.promjer) + ' cm</span>' +
        '<span>' + s.kom + '</span><span>' + Racun.fmt(Racun.volumenStavke(s), 3) + ' m³</span></div>' +
        '<div class="stavka-info">' + esc([s.vrsta, s.klasa].filter(Boolean).join(', ')) +
        (Racun.broj(s.odbitak) ? ' · kora −' + Racun.fmt(s.odbitak) : '') + ' · ' + s.nr + '</div></button>';
    }
    $('stavke').innerHTML = html;
    noviId = null;
  }

  function popuniIzbor(sel, opcije, vrijednost) {
    sel.innerHTML = opcije.map(function (o) {
      return '<option value="' + esc(o) + '"' + (o === vrijednost ? ' selected' : '') + '>' + (o ? esc(o) : '&nbsp;') + '</option>';
    }).join('');
  }

  /* ---------- Tastatur ---------- */
  function fokus(k) { aktivno = k; svjeze = true; prikaziUnos(); }

  function tipka(k) {
    var v = S.unos[aktivno];
    if (/^\d$/.test(k)) {
      if (svjeze) v = '';
      if (v === '0') v = '';
      if (v.replace(',', '').length >= MAKS[aktivno]) return;
      v += k;
    } else if (k === ',') {
      if (aktivno === 'kom') return;
      if (svjeze || v === '') v = '0';
      if (v.indexOf(',') < 0) v += ',';
    } else if (k === 'del') {
      v = svjeze ? '' : v.slice(0, -1);
    } else if (k === 'c') {
      v = '';
    } else if (k === 'ok') {
      // ✓ springt zum fehlenden Feld (Durchmesser ↔ Länge), sind beide da, wird hinzugefügt
      if (aktivno === 'duljina' && S.unos.promjer === '') return fokus('promjer');
      if (aktivno !== 'duljina' && S.unos.duljina === '') return fokus('duljina');
      return dodaj();
    }
    svjeze = false;
    S.unos[aktivno] = v;
    if (aktivno === 'promjer') autoKora();
    if (aktivno === 'odbitak') { S.unos.koraRucno = v !== ''; if (v === '') autoKora(); }
    prikaziUnos();
    spremi();
  }

  /* ---------- Liste bearbeiten ---------- */
  function dodaj() {
    var d = Racun.broj(S.unos.promjer), l = Racun.broj(S.unos.duljina), n = parseInt(S.unos.kom, 10) || 1;
    if (!(l > 0)) { poruka('Upiši duljinu'); return fokus('duljina'); }
    if (!(d > 0)) { poruka('Upiši promjer'); return fokus('promjer'); }
    var o = Racun.broj(S.unos.odbitak);
    if (o >= d) { poruka('Odbitak kore je prevelik'); return fokus('odbitak'); }
    var p = popis();
    p.nr += 1;
    noviId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    p.stavke.push({ id: noviId, nr: p.nr,
      promjer: d, odbitak: o, duljina: l, kom: n, vrsta: S.vrsta, klasa: S.klasa, t: Date.now() });
    S.unos.promjer = ''; S.unos.odbitak = ''; S.unos.koraRucno = false;
    S.unos.duljina = '';   // Länge wird für jeden Stamm neu eingegeben
    S.unos.kom = String(n);
    aktivno = 'promjer'; svjeze = false;
    if (navigator.vibrate) navigator.vibrate(12);
    spremi(); prikaziUnos(); prikaziListu();
    $('lista').scrollTop = 0;
  }

  function obrisiZadnji() {
    var p = popis();
    if (!p.stavke.length) return;
    var s = p.stavke.pop();
    spremi(); prikaziListu();
    poruka('Obrisan br. ' + s.nr, 'Vrati', function () {
      p.stavke.push(s); p.stavke.sort(function (a, b) { return a.nr - b.nr; });
      spremi(); prikaziListu();
    });
  }

  /* ---------- Blatt von unten ---------- */
  function otvoriList(html, init) {
    $('list').innerHTML = html;
    $('list').scrollTop = 0;
    $('sjena').classList.add('vidljivo');
    $('list').classList.add('vidljivo');
    if (init) init($('list'));
  }
  function zatvoriList() {
    $('sjena').classList.remove('vidljivo');
    $('list').classList.remove('vidljivo');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function potvrda(naslov, tekst, gumb, fn) {
    otvoriList('<h2>' + esc(naslov) + '</h2>' + (tekst ? '<p class="napomena">' + esc(tekst) + '</p>' : '') +
      '<div class="dugmad"><button class="dugme" data-x="ne">Odustani</button><button class="dugme opasno" data-x="da">' + esc(gumb) + '</button></div>',
      function (el) {
        el.querySelector('[data-x="ne"]').onclick = zatvoriList;
        el.querySelector('[data-x="da"]').onclick = function () { zatvoriList(); fn(); };
      });
  }

  function urediStavku(id) {
    var p = popis(), s = p.stavke.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    var opc = function (lista, v) {
      return lista.map(function (o) { return '<option value="' + esc(o) + '"' + (o === v ? ' selected' : '') + '>' + (o ? esc(o) : '&nbsp;') + '</option>'; }).join('');
    };
    otvoriList('<h2>Trupac br. ' + s.nr + '</h2><div class="grupa">' +
      '<div class="unos-red"><label>Duljina (m)</label><input id="e-duljina" inputmode="decimal" value="' + Racun.fmt(s.duljina) + '"></div>' +
      '<div class="unos-red"><label>Promjer (cm)</label><input id="e-promjer" inputmode="decimal" value="' + Racun.fmt(s.promjer) + '"></div>' +
      '<div class="unos-red"><label>Odbitak kore (cm)</label><input id="e-odbitak" inputmode="decimal" value="' + Racun.fmt(Racun.broj(s.odbitak)) + '"></div>' +
      '<div class="unos-red"><label>Komada</label><input id="e-kom" inputmode="numeric" value="' + s.kom + '"></div>' +
      '<div class="unos-red"><label>Vrsta</label><select id="e-vrsta">' + opc(VRSTE, s.vrsta) + '</select></div>' +
      '<div class="unos-red"><label>Klasa</label><select id="e-klasa">' + opc(KLASE, s.klasa) + '</select></div>' +
      '</div><div class="dugmad"><button class="dugme opasno" id="e-brisi">Obriši</button><button class="dugme glavno" id="e-spremi">Spremi</button></div>',
      function () {
        $('e-spremi').onclick = function () {
          var d = Racun.broj($('e-promjer').value), l = Racun.broj($('e-duljina').value), n = parseInt($('e-kom').value, 10);
          var o = Racun.broj($('e-odbitak').value);
          if (!(d > 0) || !(l > 0) || !(n > 0) || o < 0 || o >= d) { poruka('Provjeri brojeve'); return; }
          s.promjer = d; s.odbitak = o; s.duljina = l; s.kom = n; s.vrsta = $('e-vrsta').value; s.klasa = $('e-klasa').value;
          spremi(); prikaziListu(); zatvoriList();
        };
        $('e-brisi').onclick = function () {
          var i = p.stavke.indexOf(s);
          p.stavke.splice(i, 1);
          spremi(); prikaziListu(); zatvoriList();
          poruka('Obrisan br. ' + s.nr, 'Vrati', function () { p.stavke.splice(i, 0, s); spremi(); prikaziListu(); });
        };
      });
  }

  function otvoriPopise() {
    var redovi = S.popisi.slice().sort(function (a, b) { return b.datum - a.datum; }).map(function (p) {
      return '<button class="red' + (p.id === S.aktivni ? ' trenutni' : '') + '" data-id="' + p.id + '">' + esc(p.naziv) +
        '<span class="desno">' + Racun.fmt(Racun.ukupno(p.stavke), 3) + ' m³ · ' + Racun.komada(p.stavke) + '</span></button>';
    }).join('');
    otvoriList('<h2>Popisi</h2><div class="grupa">' + redovi + '</div>' +
      '<div class="grupa"><button class="red" id="p-ime"><span class="ikona"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg></span>Preimenuj „' + esc(popis().naziv) + '“</button>' +
      '<button class="red crveno" id="p-brisi"><span class="ikona crveno"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></span>Obriši popis</button></div>' +
      '<div class="dugmad"><button class="dugme glavno" id="p-novi">Novi popis</button></div>',
      function (el) {
        Array.prototype.forEach.call(el.querySelectorAll('.red[data-id]'), function (b) {
          b.onclick = function () { S.aktivni = b.getAttribute('data-id'); spremi(); prikaziListu(); zatvoriList(); };
        });
        $('p-novi').onclick = function () { imePopisa(null); };
        $('p-ime').onclick = function () { imePopisa(popis()); };
        $('p-brisi').onclick = function () {
          var p = popis();
          potvrda('Obrisati popis?', p.naziv + ' · ' + Racun.komada(p.stavke) + ' kom · ' + Racun.fmt(Racun.ukupno(p.stavke), 3) + ' m³', 'Obriši', function () {
            S.popisi = S.popisi.filter(function (x) { return x !== p; });
            if (!S.popisi.length) S.popisi.push(noviPopis());
            S.aktivni = S.popisi.slice().sort(function (a, b) { return b.datum - a.datum; })[0].id;
            spremi(); prikaziListu();
          });
        };
      });
  }

  function imePopisa(p) {
    var prijedlog = p ? p.naziv : 'Popis ' + Racun.datum(Date.now());
    otvoriList('<h2>' + (p ? 'Preimenuj popis' : 'Novi popis') + '</h2><div class="grupa"><div class="unos-red" style="grid-template-columns:1fr">' +
      '<input class="puno" id="n-ime" value="' + esc(prijedlog) + '" placeholder="npr. Odjel 12a" enterkeyhint="done"></div></div>' +
      '<div class="dugmad"><button class="dugme" id="n-ne">Odustani</button><button class="dugme glavno" id="n-da">' + (p ? 'Spremi' : 'Kreiraj') + '</button></div>',
      function () {
        var ok = function () {
          var ime = $('n-ime').value.trim() || prijedlog;
          if (p) p.naziv = ime;
          else { var n = noviPopis(ime); S.popisi.push(n); S.aktivni = n.id; }
          spremi(); prikaziListu(); zatvoriList();
        };
        $('n-da').onclick = ok;
        $('n-ne').onclick = zatvoriList;
        $('n-ime').onkeydown = function (e) { if (e.key === 'Enter') ok(); };
        setTimeout(function () { $('n-ime').focus(); $('n-ime').select(); }, 320);
      });
  }

  /* ---------- Rindenabzug-Tabelle ---------- */
  function otvoriKoru() {
    var redovi = VRSTE.map(function (v, i) {
      return '<div class="tab-red"><label>' + esc(v) + (SADRZI[v] ? '<small>' + esc(SADRZI[v]) + '</small>' : '') + '</label><input id="k-' + i + '" inputmode="text" autocomplete="off" ' +
        'placeholder="—" value="' + esc(Racun.pisiTablicu(S.kora[v])) + '"></div>';
    }).join('');
    otvoriList('<h2>Odbitak kore</h2><p class="napomena">Promjer s korom od … cm = odbitak … cm<br>npr. 12=2 31=3 40=4</p>' +
      '<div class="grupa">' + redovi + '</div>' +
      '<div class="dugmad"><button class="dugme" id="k-zadano">Zadano</button><button class="dugme glavno" id="k-spremi">Spremi</button></div>',
      function () {
        $('k-spremi').onclick = function () {
          var nova = {};
          VRSTE.forEach(function (v, i) { var t = Racun.citajTablicu($('k-' + i).value); if (t.length) nova[v] = t; });
          S.kora = nova; autoKora(); spremi(); prikaziUnos(); zatvoriList(); poruka('Spremljeno');
        };
        $('k-zadano').onclick = function () {
          VRSTE.forEach(function (v, i) { $('k-' + i).value = Racun.pisiTablicu(Racun.KORA[v]); });
        };
      });
  }

  /* ---------- Teilen ---------- */
  function imeDatoteke(p) { return (p.naziv.replace(/[^\wčćšžđČĆŠŽĐ.\- ]+/g, '').trim().replace(/\s+/g, '_') || 'popis') + '.csv'; }

  function otvoriPodijeli() {
    var p = popis();
    if (!p.stavke.length) { poruka('Popis je prazan'); return; }
    otvoriList('<h2>Podijeli „' + esc(p.naziv) + '“</h2><div class="grupa">' +
      '<button class="red" id="d-csv"><span class="ikona"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13l4 5M13 13l-4 5"/></svg></span>Excel (CSV)</button>' +
      '<button class="red" id="d-tekst"><span class="ikona"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg></span>Poruka</button>' +
      '<button class="red" id="d-lok" disabled><span class="ikona"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg></span>Poruka s lokacijom<span class="desno" id="d-lok-st">tražim…</span></button>' +
      '<button class="red" id="d-ispis"><span class="ikona"><svg viewBox="0 0 24 24"><path d="M7 8V3h10v5M7 17H4v-8h16v8h-3M7 14h10v7H7z"/></svg></span>Ispis / PDF</button></div>',
      function () {
        $('d-csv').onclick = function () {
          var ime = imeDatoteke(p), blob = new Blob([Racun.csv(p)], { type: 'text/csv' });
          var file = new File([blob], ime, { type: 'text/csv' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: p.naziv }).catch(function () {});
          } else {
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = ime;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
          }
          zatvoriList();
        };
        function posalji(t) {
          if (navigator.share) navigator.share({ text: t }).catch(function () {});
          else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { poruka('Kopirano'); });
          zatvoriList();
        }
        $('d-tekst').onclick = function () { posalji(Racun.tekst(p)); };
        // Standort schon beim Öffnen holen – das Teilen muss direkt im Tipp passieren (iOS)
        var lok = null;
        $('d-lok').onclick = function () { if (lok) posalji(Racun.tekst(p, lok)); };
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(function (pos) {
            lok = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            if (!$('d-lok')) return;
            $('d-lok').disabled = false;
            $('d-lok-st').textContent = '± ' + Math.round(pos.coords.accuracy) + ' m';
          }, function () {
            if ($('d-lok-st')) $('d-lok-st').textContent = 'nije dostupna';
          }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
        } else $('d-lok-st').textContent = 'nije dostupna';
        $('d-ispis').onclick = function () { zatvoriList(); ispis(p); };
      });
  }

  function ispis(p) {
    var r = p.stavke.map(function (s) {
      return '<tr><td>' + s.nr + '</td><td>' + esc(s.vrsta || '') + '</td><td>' + esc(s.klasa || '') + '</td><td>' + Racun.fmt(s.duljina) +
        '</td><td>' + Racun.fmt(s.promjer) + '</td><td>' + Racun.fmt(Racun.broj(s.odbitak)) + '</td><td>' + s.kom + '</td><td>' + Racun.fmt(Racun.volumenStavke(s), 3) + '</td></tr>';
    }).join('');
    $('ispis').innerHTML = '<h1>' + esc(p.naziv) + '</h1><p>' + Racun.datum(p.datum) + '</p><table><thead><tr><th>Br.</th><th>Vrsta</th><th>Klasa</th>' +
      '<th>Duljina (m)</th><th>Promjer s korom (cm)</th><th>Kora (cm)</th><th>Kom</th><th>m³</th></tr></thead><tbody>' + r +
      '</tbody><tfoot><tr><td>Ukupno</td><td></td><td></td><td></td><td></td><td></td><td>' + Racun.komada(p.stavke) + '</td><td>' +
      Racun.fmt(Racun.ukupno(p.stavke), 3) + '</td></tr></tfoot></table>';
    setTimeout(function () { window.print(); }, 350);
  }

  /* ---------- Kurzmeldung ---------- */
  var porukaTimer = null;
  function poruka(tekst, gumb, fn) {
    var el = $('poruka');
    el.innerHTML = '<span>' + esc(tekst) + '</span>' + (gumb ? '<button>' + esc(gumb) + '</button>' : '');
    if (gumb) el.querySelector('button').onclick = function () { el.classList.remove('vidljivo'); fn(); };
    el.classList.add('vidljivo');
    clearTimeout(porukaTimer);
    porukaTimer = setTimeout(function () { el.classList.remove('vidljivo'); }, gumb ? 4500 : 2000);
  }

  /* ---------- Start ---------- */
  function veze() {
    Array.prototype.forEach.call(document.querySelectorAll('.tipke button'), function (b) {
      b.addEventListener('click', function () { tipka(b.getAttribute('data-k')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.polje'), function (b) {
      b.addEventListener('click', function () { fokus(b.getAttribute('data-polje')); });
    });
    $('b-plus').onclick = dodaj;
    $('b-minus').onclick = obrisiZadnji;
    $('b-isprazni').onclick = function () {
      var p = popis();
      if (!p.stavke.length) return;
      potvrda('Isprazniti popis?', Racun.komada(p.stavke) + ' kom · ' + Racun.fmt(Racun.ukupno(p.stavke), 3) + ' m³ bit će obrisano.', 'Isprazni', function () {
        p.stavke = []; p.nr = 0; spremi(); prikaziListu();
      });
    };
    $('b-popisi').onclick = otvoriPopise;
    $('naziv-popisa').onclick = otvoriPopise;
    $('b-podijeli').onclick = otvoriPodijeli;
    $('b-postavke').onclick = otvoriKoru;
    $('sjena').onclick = zatvoriList;
    $('stavke').addEventListener('click', function (e) {
      var b = e.target.closest('.stavka');
      if (b) urediStavku(b.getAttribute('data-id'));
    });
    $('s-vrsta').onchange = function () { S.vrsta = this.value; autoKora(); spremi(); prikaziUnos(); };
    $('s-klasa').onchange = function () { S.klasa = this.value; spremi(); };
  }

  function serviceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var neu = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (neu) location.reload(); });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function ponudi(w) {
        poruka('Nova verzija', 'Osvježi', function () { neu = true; w.postMessage('skipWaiting'); });
      }
      if (reg.waiting && navigator.serviceWorker.controller) ponudi(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing;
        w.addEventListener('statechange', function () {
          if (w.state === 'installed' && navigator.serviceWorker.controller) ponudi(w);
        });
      });
    }).catch(function () {});
  }

  ucitaj().then(function (st) {
    S = st || {};
    if (!S.popisi || !S.popisi.length) { var p = noviPopis(); S.popisi = [p]; S.aktivni = p.id; }
    S.unos = S.unos || { duljina: '', promjer: '', kom: '1' };
    if (S.unos.odbitak == null) S.unos.odbitak = '';
    if (!S.kora || S.koraVerzija !== Racun.KORA_VERZIJA) {   // neue amtliche Werte übernehmen
      S.kora = JSON.parse(JSON.stringify(Racun.KORA)); S.koraVerzija = Racun.KORA_VERZIJA;
    }
    if (STARE[S.vrsta]) S.vrsta = STARE[S.vrsta];
    if (VRSTE.indexOf(S.vrsta) < 0) S.vrsta = VRSTE[0];
    autoKora();
    if (KLASE.indexOf(S.klasa) < 0) S.klasa = KLASE[0];
    popuniIzbor($('s-vrsta'), VRSTE, S.vrsta);
    popuniIzbor($('s-klasa'), KLASE, S.klasa);
    veze();
    prikaziUnos(); prikaziListu();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    serviceWorker();
  });
})();
