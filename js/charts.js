/*!
 * Minhas Finanças — gráficos em SVG (rosca por categoria e barras por mês).
 * Cores de texto e grade vêm do CSS (variáveis de tema), então valem para claro e escuro.
 */
(function (root) {
  'use strict';
  var C = root.FinCore;
  var COLORS = ['#D63384', '#9B62C4', '#E0A92A', '#F06AA0', '#6F4FB8', '#3AA99F', '#EE9B4D', '#B79AE0',
    '#C0709F', '#4F9BD9', '#8A7BC2', '#7FB069', '#D9798B', '#5C8F9E', '#C59A5B'];
  function color(i) { return COLORS[i % COLORS.length]; }

  /** items: [{cat, v, color}] só com v > 0, do maior para o menor. */
  function donut(items, emptyMsg) {
    var total = items.reduce(function (a, x) { return a + x.v; }, 0);
    var R = 78, CIRC = 2 * Math.PI * R, off = 0;
    var svg = '<svg class="donut" viewBox="0 0 220 220" role="img" aria-label="Gastos por categoria">' +
      '<circle class="track" cx="110" cy="110" r="' + R + '" fill="none" stroke-width="34"/>';
    items.forEach(function (x) {
      var len = x.v / total * CIRC, gap = items.length > 1 ? 1.5 : 0, seg = Math.max(len - gap, 0.01);
      svg += '<circle cx="110" cy="110" r="' + R + '" fill="none" stroke="' + x.color + '" stroke-width="34"' +
        ' stroke-dasharray="' + seg + ' ' + (CIRC - seg) + '" stroke-dashoffset="' + (-off) + '" transform="rotate(-90 110 110)"/>';
      off += len;
    });
    svg += '<text x="110" y="104" text-anchor="middle" class="d-lab">Total gasto</text>' +
      '<text x="110" y="126" text-anchor="middle" class="d-val">' + C.esc(C.fmtBRL(total)) + '</text></svg>';
    var legend;
    if (!items.length) {
      legend = '<p class="empty" style="flex:1 1 220px">' + C.esc(emptyMsg || 'Quando você registrar gastos, o gráfico por categoria aparece aqui.') + '</p>';
    } else {
      legend = '<ul class="legend">' + items.map(function (x) {
        return '<li><i style="background:' + x.color + '"></i><span>' + C.esc(x.cat) + '</span><b>' + C.esc(C.fmtBRL(x.v)) + '</b><em>' +
          Math.round(x.v / total * 100) + '%</em></li>';
      }).join('') + '</ul>';
    }
    return '<div class="chart-box"><div class="donut-wrap">' + svg + legend + '</div></div>';
  }

  /** rec e des: 12 números cada. */
  function bars(rec, des) {
    var W = 360, H = 210, L = 44, Rm = 8, T = 10, B = 26, cw = W - L - Rm, ch = H - T - B;
    var top = C.niceMax(Math.max.apply(null, rec.concat(des).concat([0])));
    var s = '<svg class="bars" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Receitas e despesas por mês">';
    for (var k = 0; k <= 4; k++) {
      var v = top * k / 4, y = T + ch - (v / top) * ch;
      s += '<line class="grid" x1="' + L + '" x2="' + (W - Rm) + '" y1="' + y + '" y2="' + y + '"/>' +
        '<text x="' + (L - 6) + '" y="' + (y + 3) + '" text-anchor="end">' + C.esc(C.compact(v)) + '</text>';
    }
    var gw = cw / 12, bw = Math.min(10, gw * 0.36);
    for (var j = 0; j < 12; j++) {
      var x0 = L + j * gw + gw / 2, hr = Math.max(0, rec[j]) / top * ch, hd = Math.max(0, des[j]) / top * ch;
      if (hr > 0) s += '<rect class="b-rec" x="' + (x0 - bw - 1) + '" y="' + (T + ch - hr) + '" width="' + bw + '" height="' + hr + '" rx="2"><title>' +
        C.esc(C.MESES[j] + ' · receitas: ' + C.fmtBRL(rec[j])) + '</title></rect>';
      if (hd > 0) s += '<rect class="b-des" x="' + (x0 + 1) + '" y="' + (T + ch - hd) + '" width="' + bw + '" height="' + hd + '" rx="2"><title>' +
        C.esc(C.MESES[j] + ' · despesas: ' + C.fmtBRL(des[j])) + '</title></rect>';
      s += '<text x="' + x0 + '" y="' + (H - 9) + '" text-anchor="middle">' + C.CURTO[j] + '</text>';
    }
    s += '</svg><div class="key"><span><i style="background:var(--rose)"></i>Receitas</span>' +
      '<span><i style="background:var(--lilac)"></i>Despesas</span></div>';
    return '<div class="chart-box">' + s + '</div>';
  }

  root.FinCharts = { color: color, donut: donut, bars: bars, COLORS: COLORS };
})(window);
