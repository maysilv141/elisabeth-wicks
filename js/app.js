(function () {
  "use strict";

  /* ============================================================
     ELISABETH WICKS - interações
     Dados em js/produtos.js. Aqui ficam: hero 3D, coleções, carrossel,
     filtros, visualização rápida, busca, favoritos, carrinho e WhatsApp.
     ============================================================ */

  var DATA = window.WR_DATA || { LOJA: {}, PRODUTOS: [] };
  var LOJA = DATA.LOJA || {};
  var PRODUTOS = DATA.PRODUTOS || [];
  var CH_CARRINHO = "wr_carrinho_v2", CH_FAV = "wr_fav_v1", CH_TEMA = "wr_tema";
  var LOTE = 24;

  var REDUZ = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  var FINO = !!(window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches);

  /* carrinho: { idVariante: qtd } | sel: { idProduto: idVariante escolhida no card } | fav: { idProduto: true } */
  var estado = {
    categoria: "Todos", tipo: "", busca: "", ordem: "padrao", faixa: "", soDisp: false, soFav: false,
    carrinho: {}, sel: {}, fav: {}, lista: [], mostrar: LOTE, renderizados: 0, ultimaCat: null, trilhos: true
  };

  /* ---------- utilitários ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); }
  function esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function moeda(v) {
    var inteiro = Math.abs(v - Math.round(v)) < 0.005;
    return "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: inteiro ? 0 : 2, maximumFractionDigits: 2 });
  }
  function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function ico(nome, cls) { return '<svg class="ico' + (cls ? " " + cls : "") + '"><use href="#i-' + nome + '"/></svg>'; }
  function guardar(chave, valor) { try { localStorage.setItem(chave, valor); } catch (e) {} }
  function ler(chave) { try { return localStorage.getItem(chave); } catch (e) { return null; } }
  function raf(fn) { return window.requestAnimationFrame ? requestAnimationFrame(fn) : setTimeout(fn, 16); }

  /* ---------- índices ---------- */
  var PORID = {}, VARS = {}, CATS = [];
  PRODUTOS.forEach(function (p, i) {
    PORID[p.id] = p; p._i = i;
    p._tipo = String(p.nome).split(" ")[0];
    p._busca = norm(p.nome + " " + p.categoria + " " + (p.variantes || []).map(function (v) { return v.codigo + " " + v.rotulo; }).join(" "));
    if (CATS.indexOf(p.categoria) === -1) CATS.push(p.categoria);
    (p.variantes || []).forEach(function (v) { VARS[v.id] = { p: p, v: v }; });
  });
  (function () {
    var ordem = LOJA.ordemCategorias || [];
    CATS.sort(function (a, b) {
      var ia = ordem.indexOf(a), ib = ordem.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    /* preços: acréscimo (comissão) + valor "de" de referência (desconto por produto) */
    var cfg = LOJA.precos || {}, ac = Number(cfg.acrescimoPct) || 0, lista = (cfg.descontos && cfg.descontos.length) ? cfg.descontos : [];
    var sorteio = [0, 3, 1, 4, 2, 6, 5, 8, 7, 9];
    PRODUTOS.forEach(function (p) {
      p._off = p.desconto != null ? Number(p.desconto) : (lista.length ? lista[sorteio[p.id % 10] % lista.length] : 0);
      (p.variantes || []).forEach(function (v) {
        if (v.preco == null) return;
        v.preco = Math.round(v.preco * (1 + ac / 100));
        v.de = p._off > 0 && p._off < 95 ? Math.round(v.preco / (1 - p._off / 100)) : null;
      });
    });
  })();
  function porId(id) { return PORID[id] || null; }
  function varPorId(id) { return VARS[id] || null; }
  /* HTML do preço: valor "de" riscado + preço atual + selo de desconto */
  function precoHTML(v, prefixo) {
    if (!v || v.preco == null) return '<span class="preco preco--consulta">Sob consulta</span>';
    return '<span class="preco">' + (prefixo ? "<small>" + prefixo + "</small> " : "") +
      (v.de ? '<s class="preco__de">' + moeda(v.de) + "</s> " : "") + '<b class="preco__agora">' + moeda(v.preco) + "</b></span>";
  }
  function varMin(p) {
    var vs = p.variantes || [], d = vs.filter(function (v) { return v.preco != null && !v.esgotado; });
    if (!d.length) d = vs.filter(function (v) { return v.preco != null; });
    d.sort(function (a, b) { return a.preco - b.preco; });
    return d[0] || null;
  }
  function precoMin(p) {
    var vs = p.variantes || [];
    var ps = vs.filter(function (v) { return v.preco != null && !v.esgotado; }).map(function (v) { return v.preco; });
    if (!ps.length) ps = vs.filter(function (v) { return v.preco != null; }).map(function (v) { return v.preco; });
    return ps.length ? Math.min.apply(null, ps) : null;
  }
  function varAtual(p) {
    var id = estado.sel[p.id];
    if (id && VARS[id] && VARS[id].p === p) return VARS[id].v;
    var vs = p.variantes || [];
    for (var i = 0; i < vs.length; i++) if (!vs[i].esgotado) return vs[i];
    return vs[0];
  }
  function imgCorte(id) { return (LOJA.cortes || {})[id] || (porId(id) || {}).imagem || ""; }
  function linkZap(texto) {
    var base = "https://wa.me/" + String(LOJA.whatsapp || "").replace(/\D/g, "");
    return texto ? base + "?text=" + encodeURIComponent(texto) : base;
  }
  function descVar(p, v) {
    /* pedidos sempre pela referência do fornecedor (os nomes do site são ilustrativos) */
    return v.codigo + (v.rotulo && v.rotulo !== v.codigo ? " (" + v.rotulo + ")" : "");
  }

  /* ---------- persistência ---------- */
  function carregar() {
    try {
      var c = JSON.parse(ler(CH_CARRINHO) || "{}");
      Object.keys(c).forEach(function (k) { var id = Number(k); if (VARS[id] && !VARS[id].v.esgotado && c[k] > 0) estado.carrinho[id] = c[k]; });
    } catch (e) { estado.carrinho = {}; }
    try {
      var f = JSON.parse(ler(CH_FAV) || "{}");
      Object.keys(f).forEach(function (k) { if (PORID[k]) estado.fav[k] = true; });
    } catch (e) { estado.fav = {}; }
  }
  function salvarCarrinho() { guardar(CH_CARRINHO, JSON.stringify(estado.carrinho)); }
  function salvarFav() { guardar(CH_FAV, JSON.stringify(estado.fav)); }

  /* ============================================================
     Hero (texto, peças 3D, números)
     ============================================================ */
  function renderHero() {
    var b = LOJA.banner || {};
    if (b.texto) $("bannerTexto").textContent = b.texto;
    if (b.botao) $("bannerBotao").textContent = b.botao;
    var titulo = b.titulo || $("bannerTitulo").textContent;
    $("bannerTitulo").setAttribute("aria-label", titulo);
    $("bannerTitulo").innerHTML = String(titulo).split(/\s+/).map(function (w, i) {
      return '<span class="w" aria-hidden="true"><span style="--i:' + i + '">' + esc(w) + "</span></span> ";
    }).join("");
    [["bannerTexto", 500], [null, 650, ".hero__acoes"]].forEach(function (x) {
      var el = x[0] ? $(x[0]) : document.querySelector(x[2]);
      if (el) { el.setAttribute("data-entra", ""); el.style.setProperty("--d", x[1] + "ms"); }
    });

    var ids = (b.pecas || []).slice(0, 3);
    var cls = ["a", "b", "c"];
    $("stagePecas").innerHTML = ids.map(function (id, i) {
      var p = porId(id); if (!p) return "";
      var pm = precoMin(p);
      return '<button class="peca peca--' + cls[i] + '" data-abrir="' + p.id + '" aria-label="Ver ' + esc(p.nome) + '">' +
        '<span class="peca__chao"></span>' +
        '<img src="' + esc(imgCorte(id)) + '" alt="' + esc(p.nome) + '" draggable="false">' +
        '<span class="peca__ponto"></span>' +
        '<span class="peca__rotulo"><b>' + esc(p.nome) + "</b>" + (pm != null ? moeda(pm) : "Sob consulta") + "</span></button>";
    }).join("");

    $("statPecas").setAttribute("data-alvo", PRODUTOS.length);
    $("statOpcoes").setAttribute("data-alvo", Object.keys(VARS).length);
    $("statColecoes").setAttribute("data-alvo", CATS.length);
  }

  function contar() {
    $$("[data-conta]").forEach(function (el) {
      var alvo = Number(el.getAttribute("data-alvo")) || 0;
      if (REDUZ) { el.textContent = alvo; return; }
      var ini = performance.now(), dur = 1600;
      (function passo(t) {
        var k = Math.min(1, Math.max(0, (t - ini) / dur));
        el.textContent = Math.round(alvo * (1 - Math.pow(1 - k, 4)));
        if (k < 1) raf(passo);
      })(ini);
    });
  }
  function iniciarNumeros() {
    var el = $("numeros"), feito = false;
    function go() { if (feito) return; feito = true; contar(); }
    if (!("IntersectionObserver" in window)) return go();
    new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { go(); o.disconnect(); } }, { threshold: 0.4 }).observe(el);
  }

  /* parallax 3D do palco */
  function iniciarPalco() {
    var hero = $("inicio"), cena = $("stageCena");
    if (!cena || REDUZ) return;
    var alvo = { x: 0, y: 0 }, atual = { x: 0, y: 0 }, visivel = true, ultimoMouse = 0;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; }).observe(hero);
    hero.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = hero.getBoundingClientRect();
      alvo.y = ((e.clientX - r.left) / r.width - 0.5) * 16;
      alvo.x = (0.5 - (e.clientY - r.top) / r.height) * 10;
      ultimoMouse = performance.now();
    });
    hero.addEventListener("pointerleave", function () { alvo.x = 0; alvo.y = 0; ultimoMouse = performance.now(); });
    (function volta(t) {
      if (visivel) {
        if (!FINO || t - ultimoMouse > 3500) { // sem mouse: balanço suave
          alvo.y = Math.sin(t / 2300) * 6; alvo.x = Math.cos(t / 3100) * 2.5;
        }
        atual.x += (alvo.x - atual.x) * 0.06;
        atual.y += (alvo.y - atual.y) * 0.06;
        cena.style.setProperty("--rx", atual.x.toFixed(2) + "deg");
        cena.style.setProperty("--ry", atual.y.toFixed(2) + "deg");
      }
      raf(volta);
    })(0);
  }

  /* ============================================================
     Coleções
     ============================================================ */
  function renderColecoes() {
    var g = $("colecoesGrade");
    g.setAttribute("data-n", CATS.length);
    g.innerHTML = CATS.map(function (cat, i) {
      var itens = PRODUTOS.filter(function (p) { return p.categoria === cat; });
      var capa = (LOJA.capas || {})[cat] || (itens[0] || {}).imagem || "";
      var num = (i + 1 < 10 ? "0" : "") + (i + 1);
      return '<button class="colecao" data-cat="' + esc(cat) + '" aria-label="' + esc(cat) + ", " + itens.length + ' peças">' +
        '<span class="colecao__arte" data-tilt>' +
          '<span class="colecao__num">' + num + " / " + (CATS.length < 10 ? "0" : "") + CATS.length + "</span>" +
          (capa ? '<img src="' + esc(capa) + '" alt="" loading="lazy" decoding="async">' : "") +
          '<span class="colecao__info"><span><span class="colecao__nome">' + esc(cat) + '</span><span class="colecao__qtd">' + itens.length + (itens.length === 1 ? " peça" : " peças") + "</span></span>" +
          '<span class="colecao__seta">' + ico("seta") + "</span></span>" +
        "</span></button>";
    }).join("");

    $("rodapeColecoes").innerHTML = "<h4>Coleções</h4>" + CATS.map(function (c) {
      return '<a href="#produtos" data-cat="' + esc(c) + '">' + esc(c) + "</a>";
    }).join("");
  }

  /* ============================================================
     Trilhos horizontais (em alta + categorias)
     ============================================================ */
  function trilhoHTML(lista, cls) {
    return '<div class="trilho__corpo"><button class="trilho__seta trilho__seta--esq" data-rola="-1" aria-label="Anterior" tabindex="-1">' + ico("esq") + "</button>" +
      '<div class="trilho__lista" tabindex="0">' + lista.map(function (p, i) { return cardHTML(p, i); }).join("") + "</div>" +
      '<button class="trilho__seta trilho__seta--dir" data-rola="1" aria-label="Próximo" tabindex="-1">' + ico("seta") + "</button></div>" +
      '<div class="trilho__barra"><i></i></div>';
  }
  function iniciarTrilho(raiz) {
    var lista = raiz.querySelector(".trilho__lista"); if (!lista || raiz.getAttribute("data-ini")) return;
    raiz.setAttribute("data-ini", "1");
    var barra = raiz.querySelector(".trilho__barra i"), pend = false;
    function atualiza() {
      pend = false;
      var max = lista.scrollWidth - lista.clientWidth, x = lista.scrollLeft;
      raiz.classList.toggle("tem-esq", x > 8);
      raiz.classList.toggle("tem-dir", max - x > 8);
      raiz.classList.toggle("cabe", max <= 8);
      if (barra) {
        var vis = lista.scrollWidth ? Math.min(1, lista.clientWidth / lista.scrollWidth) : 1;
        barra.style.width = (vis * 100).toFixed(1) + "%";
        barra.style.transform = "translateX(" + ((max > 0 ? x / max : 0) * (1 / vis - 1) * 100).toFixed(2) + "%)";
      }
    }
    lista.addEventListener("scroll", function () { if (!pend) { pend = true; raf(atualiza); } }, { passive: true });
    window.addEventListener("resize", atualiza);
    raiz.addEventListener("click", function (e) {
      var b = e.target.closest("[data-rola]"); if (!b || !raiz.contains(b)) return;
      lista.scrollBy({ left: Number(b.getAttribute("data-rola")) * Math.max(240, lista.clientWidth * 0.82), behavior: REDUZ ? "auto" : "smooth" });
    });
    /* arrastar com o mouse */
    var d = null;
    lista.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button > 0) return;
      d = { x: e.clientX, sx: lista.scrollLeft, mov: false };
    });
    window.addEventListener("pointermove", function (e) {
      if (!d) return;
      var dx = e.clientX - d.x;
      if (!d.mov && Math.abs(dx) > 6) { d.mov = true; lista.classList.add("arrasta"); }
      if (d.mov) lista.scrollLeft = d.sx - dx;
    });
    window.addEventListener("pointerup", function () {
      if (d && d.mov) { lista.setAttribute("data-bloqueia", "1"); setTimeout(function () { lista.removeAttribute("data-bloqueia"); }, 60); }
      d = null; lista.classList.remove("arrasta");
    });
    lista.addEventListener("click", function (e) { if (lista.hasAttribute("data-bloqueia")) { e.stopPropagation(); e.preventDefault(); } }, true);
    atualiza(); setTimeout(atualiza, 400);
    /* entrada animada + "espiadinha" que mostra que dá para deslizar */
    if ("IntersectionObserver" in window && !REDUZ) {
      new IntersectionObserver(function (es, o) {
        if (!es[0].isIntersecting) return; o.disconnect();
        raiz.classList.add("entrou");
        if (raiz.classList.contains("trilho--alta") && lista.scrollWidth > lista.clientWidth + 40) {
          setTimeout(function () { lista.scrollTo({ left: 90, behavior: "smooth" }); setTimeout(function () { lista.scrollTo({ left: 0, behavior: "smooth" }); }, 900); }, 1100);
        }
      }, { threshold: 0.25 }).observe(raiz);
    } else raiz.classList.add("entrou");
  }

  function renderAlta() {
    var itens = (LOJA.destaques || []).map(porId).filter(Boolean), raiz = $("trilhoAlta");
    if (!itens.length) { $("destaques").hidden = true; return; }
    raiz.innerHTML = trilhoHTML(itens, "alta");
    $$(".card", raiz).forEach(function (c) { c.setAttribute("data-obs", "1"); });
    iniciarTrilho(raiz);
  }

  function ambHTML(a, i) {
    return '<figure class="amb" data-tilt data-revela style="--i:' + i + '"><img src="' + esc(a.img) + '" alt="' + esc(a.leg || "Peças em ambiente") + '" loading="lazy" decoding="async">' +
      (a.leg ? "<figcaption>" + esc(a.leg) + "</figcaption>" : "") + "</figure>";
  }
  function renderGaleria() {
    var A = (LOJA.ambientes || {}).galeria || [], g = $("galeria");
    if (!A.length) { $("ambientes").hidden = true; return; }
    g.innerHTML = A.map(ambHTML).join(""); g.setAttribute("data-n", A.length);
  }

  /* vitrine 3D giratória */
  var anel = { rot: 0, vel: 0.12, arrasta: null, solta: 0, itens: [] };
  function iniciarAnel() {
    var ids = (LOJA.destaques || []).filter(function (id) { return porId(id); }).slice(0, 9);
    var eixo = $("anelEixo"), n = ids.length;
    if (n < 5) { $("vitrine").hidden = true; return; }
    eixo.innerHTML = ids.map(function (id, i) {
      var p = porId(id), v = varMin(p) || varAtual(p);
      return '<button class="anel__item" data-abrir="' + id + '" style="--a:' + (i * 360 / n).toFixed(2) + 'deg" aria-label="Ver ' + esc(p.nome) + '">' +
        '<span class="anel__img"><img src="' + esc(p.imagem) + '" alt="' + esc(p.nome) + '" draggable="false" loading="lazy"></span>' +
        '<span class="anel__nome">' + esc(p.nome) + "</span><span class=\"anel__preco\">" + (v && v.preco != null ? moeda(v.preco) : "Sob consulta") + "</span></button>";
    }).join("");
    anel.itens = $$(".anel__item", eixo);
    var palco = $("anelPalco"), visivel = false, ult = performance.now();
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; }, { rootMargin: "100px" }).observe($("anel")); else visivel = true;
    function raio() { var w = palco.clientWidth; return Math.max(190, Math.min(430, w * 0.34)); }
    function pinta() {
      var r = raio(); palco.style.setProperty("--raio", r.toFixed(0) + "px");
      eixo.style.transform = "translateZ(-" + r.toFixed(0) + "px) rotateY(" + anel.rot.toFixed(2) + "deg)";
      anel.itens.forEach(function (el, i) {
        var ang = ((i * 360 / n + anel.rot) % 360 + 360) % 360, c = Math.cos(ang * Math.PI / 180); // 1 = de frente
        var o = Math.max(0, (c + 0.25) / 1.25);
        el.style.opacity = o.toFixed(2); el.style.pointerEvents = c > 0.35 ? "auto" : "none";
        el.style.filter = c > 0.9 ? "none" : "brightness(" + (0.55 + 0.45 * Math.max(0, c)).toFixed(2) + ")";
      });
    }
    pinta();
    palco.addEventListener("pointerdown", function (e) {
      if (e.button != null && e.button > 0) return;
      anel.arrasta = { x: e.clientX, mov: false, ult: e.clientX, id: e.pointerId };
    });
    window.addEventListener("pointermove", function (e) {
      var a = anel.arrasta; if (!a) return;
      var dx = e.clientX - a.ult; a.ult = e.clientX;
      if (!a.mov && Math.abs(e.clientX - a.x) > 6) { a.mov = true; palco.classList.add("arrasta"); }
      if (a.mov) { anel.rot += dx * 0.32; anel.vel = dx * 0.06; pinta(); }
    });
    window.addEventListener("pointerup", function () {
      var a = anel.arrasta; anel.arrasta = null; palco.classList.remove("arrasta");
      if (a && a.mov) { anel.solta = performance.now(); palco.setAttribute("data-bloqueia", "1"); setTimeout(function () { palco.removeAttribute("data-bloqueia"); }, 80); }
    });
    palco.addEventListener("click", function (e) { if (palco.hasAttribute("data-bloqueia")) { e.stopPropagation(); e.preventDefault(); } }, true);
    palco.addEventListener("click", function (e) { var d = e.target.closest("[data-abrir]"); if (d) abrirQV(Number(d.getAttribute("data-abrir"))); });
    window.addEventListener("resize", pinta);
    if (REDUZ) return;
    (function volta(t) {
      var dt = Math.min(48, t - ult); ult = t;
      if (visivel && !anel.arrasta) {
        var base = (performance.now() - anel.solta > 2500) ? 0.12 : 0; // volta a girar sozinha depois de soltar
        anel.vel += (base - anel.vel) * 0.04;
        anel.rot += anel.vel * dt / 16;
        pinta();
      }
      raf(volta);
    })(ult);
  }

  /* ============================================================
     Filtros
     ============================================================ */
  function lista() {
    var q = norm(estado.busca).trim(), tokens = q ? q.split(/\s+/) : [];
    var f = estado.faixa ? estado.faixa.split("-").map(Number) : null;
    var r = PRODUTOS.filter(function (p) {
      if (estado.categoria !== "Todos" && p.categoria !== estado.categoria) return false;
      if (estado.tipo && p._tipo !== estado.tipo) return false;
      if (estado.soDisp && p.esgotado) return false;
      if (estado.soFav && !estado.fav[p.id]) return false;
      for (var i = 0; i < tokens.length; i++) if (p._busca.indexOf(tokens[i]) === -1) return false;
      if (f && !p.variantes.some(function (v) { return v.preco != null && v.preco >= f[0] && v.preco < f[1] && (!estado.soDisp || !v.esgotado); })) return false;
      return true;
    });
    function pm(p, vazio) { var v = precoMin(p); return v == null ? vazio : v; }
    if (estado.ordem === "menor") r.sort(function (a, b) { return pm(a, 1e12) - pm(b, 1e12) || a._i - b._i; });
    else if (estado.ordem === "maior") r.sort(function (a, b) { return pm(b, -1) - pm(a, -1) || a._i - b._i; });
    else if (estado.ordem === "az") r.sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR"); });
    else r.sort(function (a, b) {
      return CATS.indexOf(a.categoria) - CATS.indexOf(b.categoria) || (a.esgotado ? 1 : 0) - (b.esgotado ? 1 : 0) || a._i - b._i;
    });
    return r;
  }

  function renderCategorias() {
    var tabs = ["Todos"].concat(CATS);
    $("categorias").innerHTML = tabs.map(function (c) {
      var n = c === "Todos" ? PRODUTOS.length : PRODUTOS.filter(function (p) { return p.categoria === c; }).length;
      return '<button class="chip' + (c === estado.categoria ? " ativo" : "") + '" data-cat="' + esc(c) + '" role="tab" aria-selected="' + (c === estado.categoria) + '">' + esc(c) + " <b>" + n + "</b></button>";
    }).join("");
  }

  function renderTipos() {
    var cont = {};
    PRODUTOS.forEach(function (p) {
      if (estado.categoria !== "Todos" && p.categoria !== estado.categoria) return;
      cont[p._tipo] = (cont[p._tipo] || 0) + 1;
    });
    var tipos = Object.keys(cont).filter(function (t) { return cont[t] >= 3; }).sort(function (a, b) { return cont[b] - cont[a]; }).slice(0, 12);
    var el = $("tipos");
    el.hidden = tipos.length < 2;
    el.innerHTML = tipos.map(function (t) {
      return '<button class="tipo' + (estado.tipo === t ? " ativo" : "") + '" data-tipo="' + esc(t) + '">' + esc(t) + "<small>" + cont[t] + "</small></button>";
    }).join("");
  }

  function renderAtivos() {
    var chips = [];
    if (estado.tipo) chips.push(["tipo", "Tipo: " + estado.tipo]);
    if (estado.busca) chips.push(["busca", "Busca: " + estado.busca]);
    if (estado.faixa) chips.push(["faixa", $("faixa").options[$("faixa").selectedIndex].text]);
    if (estado.soDisp) chips.push(["soDisp", "Somente disponíveis"]);
    if (estado.soFav) chips.push(["soFav", "Favoritos"]);
    $("ativos").innerHTML = chips.map(function (c) {
      return '<button class="ativo-chip" data-limpa="' + c[0] + '">' + esc(c[1]) + " " + ico("x") + "</button>";
    }).join("") + (chips.length > 1 ? '<button class="ativo-limpar" data-limpa="tudo">Limpar tudo</button>' : "");
  }

  function atualizarControles() {
    $("soDisp").checked = estado.soDisp;
    $("faixa").value = estado.faixa;
    $("ordenar").value = estado.ordem;
    $("btnFav").setAttribute("aria-pressed", String(estado.soFav));
    var n = Object.keys(estado.fav).length;
    $("favQtd").textContent = n;
    var fc = $("favContador"); fc.textContent = n; fc.hidden = n === 0;
  }

  function modoTrilhos() {
    return estado.categoria === "Todos" && !estado.tipo && !estado.busca && !estado.faixa && !estado.soDisp && !estado.soFav && estado.ordem === "padrao";
  }
  function aplicar() {
    estado.lista = lista();
    estado.trilhos = modoTrilhos();
    renderCategorias(); renderTipos(); atualizarControles(); renderAtivos();
    $("trilhos").hidden = !estado.trilhos;
    $("grade").hidden = estado.trilhos;
    if (estado.trilhos) { $("maisWrap").hidden = true; $("vazio").hidden = true; $("resultado").textContent = PRODUTOS.length + " peças em " + CATS.length + " coleções"; }
    else renderGrade(true);
  }

  /* categorias em linhas horizontais, intercaladas com fotos de ambiente */
  function renderTrilhos() {
    var faixas = ((LOJA.ambientes || {}).faixas) || [], html = "", k = 0;
    CATS.forEach(function (cat) {
      if (cat === "Exclusivas") return; // já aparecem em "Em alta"
      var itens = PRODUTOS.filter(function (p) { return p.categoria === cat; });
      itens.sort(function (a, b) { return (a.esgotado ? 1 : 0) - (b.esgotado ? 1 : 0) || a._i - b._i; });
      if (!itens.length) return;
      html += '<section class="trilho" data-trilho="' + esc(cat) + '" aria-label="' + esc(cat) + '">' +
        '<div class="trilho__topo"><span class="trilho__num">' + (k + 1 < 10 ? "0" : "") + (k + 1) + '</span><h3>' + esc(cat) + ' <small>' + itens.length + '</small></h3>' +
        '<button class="link-seta" data-cat="' + esc(cat) + '">Ver todas ' + ico("seta") + "</button></div>" + trilhoHTML(itens) + "</section>";
      k++;
      var f = faixas.filter(function (x) { return x.apos === cat; })[0];
      if (f) {
        html += '<div class="faixa-amb faixa-amb--' + f.imgs.length + '" data-revela><p class="faixa-amb__titulo">' + esc(f.titulo) + '</p><div class="faixa-amb__grade">' + f.imgs.map(ambHTML).join("") + "</div></div>";
      }
    });
    $("trilhos").innerHTML = html;
    $$("#trilhos .card").forEach(function (c) { c.setAttribute("data-obs", "1"); });
    $$("#trilhos .trilho").forEach(iniciarTrilho);
  }

  function limpar(qual) {
    if (qual === "tipo" || qual === "tudo") estado.tipo = "";
    if (qual === "busca" || qual === "tudo") estado.busca = "";
    if (qual === "faixa" || qual === "tudo") estado.faixa = "";
    if (qual === "soDisp" || qual === "tudo") estado.soDisp = false;
    if (qual === "soFav" || qual === "tudo") estado.soFav = false;
    aplicar();
  }

  function alinharGrade() {
    var f = $("filtros").getBoundingClientRect().top, h = $("topo").offsetHeight;
    if (f < h + 4) window.scrollTo({ top: window.scrollY + f - h + 1, behavior: REDUZ ? "auto" : "smooth" });
  }
  function irParaPecas() { $("produtos").scrollIntoView({ behavior: REDUZ ? "auto" : "smooth", block: "start" }); }
  function escolherCategoria(cat, rolar) {
    estado.categoria = cat; estado.tipo = "";
    aplicar();
    if (rolar) irParaPecas(); else alinharGrade();
  }

  /* ============================================================
     Grade e cards
     ============================================================ */
  var obsCards = null;
  function criarObsCards() {
    if (!("IntersectionObserver" in window)) return null;
    return new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); obsCards.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -5% 0px", threshold: 0.06 });
  }

  function cardHTML(p, idx) {
    var vs = p.variantes || [], v = varAtual(p);
    var multi = vs.length > 1, escolhida = !!estado.sel[p.id];
    var esg = !v || v.esgotado;
    var foto = (v && v.imagem) || p.imagem;
    var img = foto ? '<img src="' + esc(foto) + '" alt="' + esc(p.nome) + '" loading="lazy" decoding="async" draggable="false">' : '<span class="card__ph">EW</span>';

    var preco, off = "";
    if (!v || v.preco == null) preco = '<div class="card__preco consulta">Sob consulta</div>';
    else {
      var dif = vs.some(function (x) { return x.preco != null && x.preco !== v.preco; });
      preco = '<div class="card__preco">' + precoHTML(v, (multi && !escolhida && dif) ? "a partir de" : "") + "</div>";
      if (v.de && !esg) off = '<span class="selo-off">-' + p._off + "%</span>";
    }
    var opcoes = "";
    if (multi) {
      var MAX = 5, mostrar = vs.slice(0, MAX);
      if (v && mostrar.indexOf(v) === -1) mostrar[MAX - 1] = v;
      opcoes = '<div class="card__opcoes" role="group" aria-label="Opções">' + mostrar.map(function (x) {
        return '<button class="opcao' + (x === v ? " ativa" : "") + (x.esgotado ? " esgotada" : "") + '" data-var="' + x.id + '" data-prod="' + p.id + '" title="' + esc(x.rotulo) + (x.esgotado ? " (esgotado)" : "") + '">' + esc(x.rotulo) + "</button>";
      }).join("") + (vs.length > MAX ? '<button class="opcao opcao--mais" data-abrir="' + p.id + '">+' + (vs.length - MAX) + "</button>" : "") + "</div>";
    }
    var codigo = v && v.codigo ? '<div class="card__codigo">' + esc(v.codigo) + (!multi && v.rotulo && v.rotulo !== v.codigo ? " · " + esc(v.rotulo) : "") + "</div>" : "";
    var fav = !!estado.fav[p.id];

    return '<article class="card' + (esg ? " card--esgotado" : "") + (p.corte ? " card--corte" : "") + '" data-p="' + p.id + '"' + (idx != null ? ' style="--k:' + idx + '"' : "") + '>' +
      '<div class="card__img" data-tilt data-abrir="' + p.id + '">' + img + (esg ? '<span class="selo">Esgotado</span>' : off) +
        '<button class="card__fav" data-fav="' + p.id + '" aria-pressed="' + fav + '" aria-label="Favoritar ' + esc(p.nome) + '">' + ico("cora") + "</button>" +
        '<div class="card__barra"><button data-abrir="' + p.id + '">Detalhes</button>' +
          (esg ? "<button disabled>Esgotado</button>" : '<button data-add="' + v.id + '">Adicionar</button>') + "</div>" +
      "</div>" +
      '<div class="card__corpo"><span class="card__cat">' + esc(p.sub || p.categoria) + "</span>" +
        '<h3 class="card__nome" data-abrir="' + p.id + '">' + esc(p.nome) + "</h3>" + opcoes + codigo + preco + "</div></article>";
  }

  function renderGrade(reset) {
    var g = $("grade");
    if (reset) { g.innerHTML = ""; estado.renderizados = 0; estado.ultimaCat = null; estado.mostrar = LOTE; }
    var L = estado.lista, fim = Math.min(estado.mostrar, L.length), html = "";
    var agrupar = estado.categoria === "Todos" && estado.ordem === "padrao";
    for (var i = estado.renderizados; i < fim; i++) {
      var p = L[i];
      if (agrupar && p.categoria !== estado.ultimaCat) { html += '<h3 class="secao-titulo">' + esc(p.categoria) + "</h3>"; estado.ultimaCat = p.categoria; }
      html += cardHTML(p);
    }
    g.insertAdjacentHTML("beforeend", html);
    $$(".card:not([data-obs])", g).forEach(function (c, k) {
      c.setAttribute("data-obs", "1");
      c.style.setProperty("--d", (k % 4) * 80 + "ms");
      if (obsCards) obsCards.observe(c); else c.classList.add("in");
    });
    estado.renderizados = fim;
    var total = L.length;
    $("resultado").textContent = total + (total === 1 ? " peça" : " peças");
    $("vazio").hidden = total > 0;
    $("maisWrap").hidden = fim >= total;
    $("maisInfo").textContent = "Mostrando " + fim + " de " + total;
    $("mais").textContent = "Carregar mais " + Math.min(LOTE, total - fim) + " peças";
  }
  function maisPecas() {
    if (estado.renderizados >= estado.lista.length) return;
    estado.mostrar += LOTE; renderGrade(false);
  }

  function atualizarCard(pid) {
    var p = porId(pid);
    $$('.card[data-p="' + pid + '"]').forEach(function (c) { atualizarUm(c, p); });
  }
  function atualizarUm(c, p) {
    if (!c || !p) return;
    var pid = p.id;
    var t = document.createElement("div"); t.innerHTML = cardHTML(p, c.style.getPropertyValue("--k") || null);
    var n = t.firstChild; n.setAttribute("data-obs", "1"); n.classList.add("in");
    if (c.style.getPropertyValue("--k")) n.style.setProperty("--k", c.style.getPropertyValue("--k"));
    c.replaceWith(n);
  }

  /* ============================================================
     Favoritos
     ============================================================ */
  function alternarFav(pid) {
    if (estado.fav[pid]) delete estado.fav[pid]; else estado.fav[pid] = true;
    salvarFav();
    var on = !!estado.fav[pid];
    $$('[data-fav="' + pid + '"]').forEach(function (b) { b.setAttribute("aria-pressed", String(on)); });
    if (qv.p && qv.p.id === pid) $("qvFav").setAttribute("aria-pressed", String(on));
    atualizarControles();
    avisar(on ? "Salvo nos favoritos" : "Removido dos favoritos");
    if (estado.soFav) aplicar();
  }

  /* ============================================================
     Visualização rápida
     ============================================================ */
  var qv = { p: null, vid: 0, qtd: 1, foco: null };
  function abrirQV(pid, vid) {
    var p = porId(pid); if (!p) return;
    fecharBusca(true);
    qv.p = p; qv.vid = vid || varAtual(p).id; qv.qtd = 1; qv.foco = document.activeElement;
    $("qv").hidden = false;
    document.body.style.overflow = "hidden";
    renderQV(false);
    try { history.replaceState(null, "", "#peca-" + p.id); } catch (e) {}
    setTimeout(function () { var f = document.querySelector("#qv .qv__fechar"); if (f) f.focus(); }, 60);
  }
  function fecharQV() {
    if ($("qv").hidden) return;
    $("qv").hidden = true; qv.p = null;
    if ($("buscaOv").hidden && !$("carrinho").classList.contains("aberto")) document.body.style.overflow = "";
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (qv.foco && qv.foco.focus) { try { qv.foco.focus(); } catch (e) {} }
  }
  function renderQV(troca) {
    var p = qv.p, v = VARS[qv.vid].v, vs = p.variantes || [];
    var foto = v.imagem || p.imagem;
    var z = $("qvZoom"); z.classList.remove("zoom");
    function trocarSrc() { $("qvImg").src = foto; $("qvImg").alt = p.nome; z.classList.remove("troca"); }
    if (troca && $("qvImg").getAttribute("src") !== foto) { z.classList.add("troca"); setTimeout(trocarSrc, 160); } else trocarSrc();
    $("qvSelo").hidden = !v.esgotado;
    $("qvCat").textContent = p.sub ? p.categoria + " · " + p.sub : p.categoria;
    $("qvMedia").classList.toggle("qv__media--corte", !!p.corte);
    $("qvNome").textContent = p.nome;
    $("qvCodigo").textContent = "Cód. " + v.codigo + (v.rotulo && v.rotulo !== v.codigo ? "  ·  " + v.rotulo : "");
    var uniq = [], vistos = {};
    vs.forEach(function (x) { if (x.imagem && !vistos[x.imagem]) { vistos[x.imagem] = 1; uniq.push(x); } });
    $("qvThumbs").innerHTML = uniq.length > 1 ? uniq.map(function (x) {
      return '<button data-qvvar="' + x.id + '" class="' + (x.imagem === foto ? "on" : "") + '" aria-label="Foto ' + esc(x.rotulo) + '"><img src="' + esc(x.imagem) + '" alt=""></button>';
    }).join("") : "";
    $("qvOpcoes").innerHTML = vs.length > 1 ? vs.map(function (x) {
      return '<button class="opcao' + (x.id === v.id ? " ativa" : "") + (x.esgotado ? " esgotada" : "") + '" data-qvvar="' + x.id + '">' + esc(x.rotulo) + "</button>";
    }).join("") : '<span class="qv__codigo">Opção única</span>';
    var pr = $("qvPreco");
    pr.className = "qv__preco" + (v.preco == null ? " consulta" : "");
    pr.innerHTML = v.preco == null ? "Sob consulta" : precoHTML(v) + (v.de ? ' <em class="preco__off">-' + p._off + "%</em>" : "");
    $("qvQtd").textContent = qv.qtd;
    var add = $("qvAdd"); add.disabled = !!v.esgotado; add.textContent = v.esgotado ? "Esgotado" : "Adicionar ao carrinho";
    $("qvFav").setAttribute("aria-pressed", String(!!estado.fav[p.id]));
    var msg = "Olá, " + (LOJA.nome || "Elisabeth Wicks") + "! Tenho interesse nesta peça (referência):\n\n• " + qv.qtd + "x " + descVar(p, v) + (v.preco == null ? " - sob consulta" : " - " + moeda(v.preco * qv.qtd));
    $("qvZap").href = linkZap(msg);
    var L = estado.lista.length ? estado.lista : PRODUTOS;
    $("qvPrev").style.visibility = $("qvNext").style.visibility = L.length > 1 ? "visible" : "hidden";
  }
  function navegarQV(d) {
    var L = estado.lista.length ? estado.lista : PRODUTOS;
    var i = L.indexOf(qv.p); if (i === -1) { L = PRODUTOS; i = L.indexOf(qv.p); }
    var p = L[(i + d + L.length) % L.length];
    qv.p = p; qv.vid = varAtual(p).id; qv.qtd = 1;
    try { history.replaceState(null, "", "#peca-" + p.id); } catch (e) {}
    renderQV(true);
  }
  function iniciarQV() {
    $("qv").addEventListener("click", function (e) {
      if (e.target.closest("[data-fechar-qv]")) return fecharQV();
      var t = e.target.closest("[data-qvvar]");
      if (t) { qv.vid = Number(t.getAttribute("data-qvvar")); estado.sel[qv.p.id] = qv.vid; renderQV(true); atualizarCard(qv.p.id); }
    });
    $("qvPrev").addEventListener("click", function () { navegarQV(-1); });
    $("qvNext").addEventListener("click", function () { navegarQV(1); });
    $("qvMenos").addEventListener("click", function () { qv.qtd = Math.max(1, qv.qtd - 1); renderQV(false); });
    $("qvMais").addEventListener("click", function () { qv.qtd = Math.min(99, qv.qtd + 1); renderQV(false); });
    $("qvFav").addEventListener("click", function () { alternarFav(qv.p.id); });
    $("qvAdd").addEventListener("click", function () {
      var v = VARS[qv.vid].v; if (v.esgotado) return;
      mudar(v.id, qv.qtd); animarCarrinho();
      var b = $("qvAdd"); b.textContent = "Adicionado ✓";
      setTimeout(function () { if (qv.p) renderQV(false); }, 1400);
      avisar("Adicionado ao carrinho");
    });
    var zoom = $("qvZoom");
    function mover(e) {
      if (!zoom.classList.contains("zoom")) return;
      var r = zoom.getBoundingClientRect();
      zoom.style.setProperty("--zx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
      zoom.style.setProperty("--zy", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
    }
    zoom.addEventListener("click", function (e) { zoom.classList.toggle("zoom"); mover(e); });
    zoom.addEventListener("pointermove", mover);
    zoom.addEventListener("pointerleave", function () { zoom.classList.remove("zoom"); });
    var sx = null; // deslizar para trocar de peça (celular)
    $("qvMedia").addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    $("qvMedia").addEventListener("touchend", function (e) {
      if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 70 && !zoom.classList.contains("zoom")) navegarQV(dx < 0 ? 1 : -1);
    });
  }

  /* ============================================================
     Busca
     ============================================================ */
  var busca = { sel: -1, res: [], total: 0 };
  function abrirBusca() {
    fecharQV();
    $("buscaOv").hidden = false; document.body.style.overflow = "hidden";
    $("buscaInput").value = estado.busca || "";
    renderBusca();
    setTimeout(function () { $("buscaInput").focus(); $("buscaInput").select(); }, 60);
  }
  function fecharBusca(manter) {
    if ($("buscaOv").hidden) return;
    $("buscaOv").hidden = true;
    if (!manter && $("qv").hidden && !$("carrinho").classList.contains("aberto")) document.body.style.overflow = "";
  }
  function marcar(texto, tokens) {
    var n = norm(texto), marcas = [];
    tokens.forEach(function (t) { var i = n.indexOf(t); if (i > -1) marcas.push([i, i + t.length]); });
    if (!marcas.length) return esc(texto);
    marcas.sort(function (a, b) { return a[0] - b[0]; });
    var out = "", pos = 0;
    marcas.forEach(function (m) { if (m[0] < pos) return; out += esc(texto.slice(pos, m[0])) + "<mark>" + esc(texto.slice(m[0], m[1])) + "</mark>"; pos = m[1]; });
    return out + esc(texto.slice(pos));
  }
  function renderBusca() {
    var q = $("buscaInput").value.trim(), tokens = norm(q).split(/\s+/).filter(Boolean);
    var sug = $("buscaSugestoes"), ul = $("buscaLista");
    sug.innerHTML = q ? "" : CATS.map(function (c) { return '<button class="tipo" data-sug="' + esc(c) + '">' + esc(c) + "</button>"; }).join("");
    var res;
    if (!tokens.length) res = (LOJA.destaques || []).map(porId).filter(Boolean).slice(0, 6);
    else {
      res = PRODUTOS.filter(function (p) { return tokens.every(function (t) { return p._busca.indexOf(t) !== -1; }); });
      res.sort(function (a, b) {
        var an = norm(a.nome).indexOf(tokens[0]) === 0 ? 0 : 1, bn = norm(b.nome).indexOf(tokens[0]) === 0 ? 0 : 1;
        return an - bn || a._i - b._i;
      });
    }
    busca.total = res.length; busca.res = res.slice(0, 8); busca.sel = busca.res.length ? 0 : -1;
    var html = busca.res.map(function (p, i) {
      var pm = precoMin(p), v = varAtual(p);
      return '<li class="res' + (i === 0 ? " on" : "") + '" role="option" data-id="' + p.id + '">' +
        '<span class="res__img"><img src="' + esc(v.imagem || p.imagem) + '" alt="" loading="lazy"></span>' +
        '<span class="res__txt"><span class="res__nome" style="display:block">' + marcar(p.nome, tokens) + '</span><span class="res__meta">' + esc(p.categoria) + " · " + esc(v.codigo) + "</span></span>" +
        '<span class="res__preco">' + (pm != null ? moeda(pm) : "Sob consulta") + "</span></li>";
    }).join("");
    if (!busca.res.length) html = '<li class="busca-ov__vazio">Nada encontrado para "' + esc(q) + '". Tente outro termo ou o código da peça.</li>';
    else if (q && busca.total > busca.res.length) html += '<li class="busca-ov__todos"><button class="link-seta" data-todos>Ver todos os ' + busca.total + " resultados " + ico("seta") + "</button></li>";
    else if (!q) html = '<li class="busca-ov__todos" style="padding-bottom:0"><span class="etiqueta">Em alta</span></li>' + html;
    ul.innerHTML = html;
  }
  function moverSelBusca(d) {
    if (!busca.res.length) return;
    busca.sel = (busca.sel + d + busca.res.length) % busca.res.length;
    var els = $$("#buscaLista .res");
    els.forEach(function (el, i) { el.classList.toggle("on", i === busca.sel); });
    var el = els[busca.sel]; if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }
  function aplicarBusca() {
    estado.busca = $("buscaInput").value.trim(); estado.categoria = "Todos"; estado.tipo = "";
    fecharBusca(); aplicar(); irParaPecas();
  }
  function iniciarBusca() {
    $("abrirBusca").addEventListener("click", abrirBusca);
    $("buscaInput").addEventListener("input", renderBusca);
    $("buscaOv").addEventListener("click", function (e) {
      if (e.target.closest("[data-fechar-busca]")) return fecharBusca();
      if (e.target.closest("[data-todos]")) return aplicarBusca();
      var s = e.target.closest("[data-sug]");
      if (s) { fecharBusca(); estado.busca = ""; escolherCategoria(s.getAttribute("data-sug"), true); return; }
      var r = e.target.closest(".res");
      if (r) abrirQV(Number(r.getAttribute("data-id")));
    });
    $("buscaInput").addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { moverSelBusca(1); e.preventDefault(); }
      else if (e.key === "ArrowUp") { moverSelBusca(-1); e.preventDefault(); }
      else if (e.key === "Enter") {
        e.preventDefault();
        var q = $("buscaInput").value.trim();
        if (q && (busca.sel === -1 || e.shiftKey)) aplicarBusca();
        else if (busca.sel > -1) abrirQV(busca.res[busca.sel].id);
      }
    });
  }

  /* ============================================================
     Carrinho
     ============================================================ */
  function totalItens() { return Object.keys(estado.carrinho).reduce(function (s, k) { return s + estado.carrinho[k]; }, 0); }
  function totalValor() {
    return Object.keys(estado.carrinho).reduce(function (s, k) { var x = varPorId(Number(k)); return s + (x && x.v.preco != null ? x.v.preco * estado.carrinho[k] : 0); }, 0);
  }
  function temSobConsulta() {
    return Object.keys(estado.carrinho).some(function (k) { var x = varPorId(Number(k)); return x && x.v.preco == null; });
  }
  function renderCarrinho() {
    var ids = Object.keys(estado.carrinho), el = $("itens");
    if (!ids.length) {
      el.innerHTML = '<p class="carrinho__vazio">Seu carrinho está vazio.<br>Escolha suas peças para montar o pedido.</p>';
    } else {
      el.innerHTML = ids.map(function (k) {
        var x = varPorId(Number(k)); if (!x) return "";
        var p = x.p, v = x.v, q = estado.carrinho[k], foto = v.imagem || p.imagem;
        var det = (v.rotulo && v.rotulo !== v.codigo ? esc(v.rotulo) + " · " : "") + esc(p.nome);
        return '<div class="item"><div class="item__img">' + (foto ? '<img src="' + esc(foto) + '" alt="">' : "EW") + "</div>" +
          '<div class="item__info"><div class="item__nome">Ref. ' + esc(v.codigo) + '</div><div class="item__det">' + det + "</div>" +
          '<div class="item__preco">' + (v.preco == null ? "Sob consulta" : (v.de ? '<s class="preco__de">' + moeda(v.de) + "</s> " : "") + moeda(v.preco) + (q > 1 ? " <small>cada</small>" : "")) + "</div>" +
          '<div class="item__acoes"><div class="qtd"><button data-menos="' + v.id + '" aria-label="Diminuir">&minus;</button><span>' + q + '</span><button data-mais="' + v.id + '" aria-label="Aumentar">+</button></div>' +
          '<button class="item__remover" data-rem="' + v.id + '">Remover</button></div></div></div>';
      }).join("");
    }
    $("total").textContent = moeda(totalValor()) + (temSobConsulta() ? " +" : "");
    $("contador").textContent = totalItens(); $("contador").hidden = !totalItens();
    atualizarLinkPedido();
  }
  function mudar(id, delta) {
    var novo = (estado.carrinho[id] || 0) + delta;
    if (novo <= 0) delete estado.carrinho[id]; else estado.carrinho[id] = Math.min(novo, 99);
    salvarCarrinho(); renderCarrinho();
  }
  function animarCarrinho() { var c = $("abrirCarrinho"); c.classList.remove("pulo"); void c.offsetWidth; c.classList.add("pulo"); }
  function avisar(txt) {
    var a = $("aviso"); a.textContent = txt; a.classList.add("mostrar");
    clearTimeout(avisar.t); avisar.t = setTimeout(function () { a.classList.remove("mostrar"); }, 1900);
  }

  /* ---------- Seletor de quantidade ---------- */
  var qs = { id: 0, n: 1 };
  function qsRender() {
    var r = VARS[qs.id]; if (!r) return; var p = r.p, v = r.v;
    $("qsImg").src = v.imagem || p.imagem; $("qsImg").alt = p.nome;
    $("qsCat").textContent = p.sub || p.categoria; $("qsNome").textContent = p.nome;
    $("qsCod").textContent = (v.codigo || "") + (v.rotulo && v.rotulo !== v.codigo ? " · " + v.rotulo : "");
    $("qsPreco").innerHTML = precoHTML(v);
    var vs = p.variantes || [];
    $("qsOpcoes").hidden = vs.length < 2;
    $("qsOpcoes").innerHTML = vs.length < 2 ? "" : vs.map(function (x) {
      return '<button class="opcao' + (x === v ? " ativa" : "") + (x.esgotado ? " esgotada" : "") + '" data-qsvar="' + x.id + '"' + (x.esgotado ? " disabled" : "") + ">" + esc(x.rotulo) + "</button>";
    }).join("");
    $("qsQtd").value = qs.n;
    $("qsTotal").textContent = v.preco == null ? "Sob consulta" : moeda(v.preco * qs.n);
  }
  function abrirQS(varId) {
    if (!VARS[varId]) return;
    qs.id = varId; qs.n = 1; qsRender();
    $("qs").hidden = false; document.body.style.overflow = "hidden";
    raf(function () { raf(function () { $("qs").classList.add("aberto"); }); });
    setTimeout(function () { var b = $("qsAdd"); if (b) b.focus({ preventScroll: true }); }, 120);
  }
  function fecharQS() {
    var m = $("qs"); if (m.hidden) return;
    m.classList.remove("aberto");
    setTimeout(function () { m.hidden = true; if ($("qv").hidden && $("buscaOv").hidden && !$("carrinho").classList.contains("aberto")) document.body.style.overflow = ""; }, REDUZ ? 0 : 380);
  }
  function qsAjustar(n) { qs.n = Math.max(1, Math.min(99, n || 1)); qsRender(); }
  function iniciarQS() {
    $$("[data-fechar-qs]").forEach(function (b) { b.addEventListener("click", fecharQS); });
    $("qsMenos").addEventListener("click", function () { qsAjustar(qs.n - 1); });
    $("qsMais").addEventListener("click", function () { qsAjustar(qs.n + 1); });
    $("qsQtd").addEventListener("input", function () {
      var t = this.value.replace(/\D/g, ""); this.value = t;
      if (t !== "") { qs.n = Math.max(1, Math.min(99, parseInt(t, 10))); var r = VARS[qs.id]; $("qsTotal").textContent = r.v.preco == null ? "Sob consulta" : moeda(r.v.preco * qs.n); }
    });
    $("qsQtd").addEventListener("blur", function () { qsAjustar(parseInt(this.value, 10)); });
    $("qsQtd").addEventListener("focus", function () { this.select(); });
    $("qsOpcoes").addEventListener("click", function (e) {
      var o = e.target.closest("[data-qsvar]"); if (!o) return;
      qs.id = Number(o.getAttribute("data-qsvar")); qsRender();
    });
    $("qsAdd").addEventListener("click", function () {
      var r = VARS[qs.id]; if (!r || r.v.esgotado) return;
      var n = qs.n; mudar(qs.id, n); estado.sel[r.p.id] = qs.id;
      fecharQS(); animarCarrinho();
      avisar(n + (n > 1 ? " itens adicionados" : " item adicionado") + " ao carrinho");
      atualizarCard(r.p.id);
    });
  }

  function abrirCarrinho() {
    $("overlay").hidden = false; $("carrinho").classList.add("aberto"); $("carrinho").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    setTimeout(function () { $("fecharCarrinho").focus(); }, 80);
  }
  function fecharCarrinho() {
    $("overlay").hidden = true; $("carrinho").classList.remove("aberto"); $("carrinho").setAttribute("aria-hidden", "true");
    if ($("qv").hidden && $("buscaOv").hidden) document.body.style.overflow = "";
  }
  function montarMensagem() {
    var nome = $("nomeCliente").value.trim(), obs = $("obsCliente").value.trim(), L = [];
    L.push("Olá, " + (LOJA.nome || "Elisabeth Wicks") + "!");
    L.push(nome ? "Meu nome é " + nome + " e gostaria de fazer este pedido (por referência):" : "Gostaria de fazer este pedido (por referência):");
    L.push("");
    Object.keys(estado.carrinho).forEach(function (k) {
      var x = varPorId(Number(k)); if (!x) return;
      var q = estado.carrinho[k], d = descVar(x.p, x.v);
      L.push("• " + q + "x " + d + (x.v.preco == null ? " - sob consulta" : " - " + moeda(x.v.preco) + (q > 1 ? " cada (" + moeda(x.v.preco * q) + ")" : "")));
    });
    L.push(""); L.push("*Total: " + moeda(totalValor()) + (temSobConsulta() ? " (+ itens sob consulta)" : "") + "*");
    if (obs) { L.push(""); L.push("Observações: " + obs); }
    return L.join("\n");
  }
  function atualizarLinkPedido() {
    var a = $("finalizar"), vazio = !totalItens();
    a.classList.toggle("desativado", vazio);
    a.setAttribute("aria-disabled", vazio ? "true" : "false");
    a.href = vazio ? "#" : linkZap(montarMensagem());
  }

  /* ============================================================
     Efeitos: cursor, tilt, magnético, revelar, rolagem, tema, menu
     ============================================================ */
  function iniciarCursor() {
    var c = $("cursor"), r = $("cursorRotulo");
    if (!FINO || REDUZ) return;
    var x = -100, y = -100, cx = -100, cy = -100;
    document.addEventListener("pointermove", function (e) { if (e.pointerType !== "mouse") return; x = e.clientX; y = e.clientY; c.classList.add("on"); });
    document.documentElement.addEventListener("pointerleave", function () { c.classList.remove("on"); });
    (function volta() {
      cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
      c.style.transform = "translate(" + (cx - c.offsetWidth / 2).toFixed(1) + "px," + (cy - c.offsetHeight / 2).toFixed(1) + "px)";
      raf(volta);
    })();
    document.addEventListener("pointerover", function (e) {
      var t = e.target; if (!t.closest) return;
      var rot = "", cls = "";
      if (t.closest(".anel__item")) { rot = "Ver"; cls = "grande"; }
      else if (t.closest(".anel__palco")) { rot = "Girar"; cls = "grande"; }
      else if (t.closest(".trilho__lista") && t.closest(".card__img") && !t.closest("button")) { rot = "Ver"; cls = "grande"; }
      else if (t.closest(".card__img") && !t.closest("button")) { rot = "Ver"; cls = "grande"; }
      else if (t.closest(".colecao")) { rot = "Abrir"; cls = "grande"; }
      else if (t.closest(".peca")) { rot = "Ver"; cls = "grande"; }
      else if (t.closest(".qv__zoom")) { rot = "Zoom"; cls = "grande"; }
      else if (t.closest("a,button,select,label,input,.res")) cls = "medio";
      c.classList.remove("grande", "medio"); if (cls) c.classList.add(cls);
      r.textContent = rot;
    });
  }

  function iniciarTilt() {
    if (!FINO || REDUZ) return;
    var atual = null;
    function zerar(el) { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); el.classList.remove("mexendo", "tilt-on"); }
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      var el = e.target.closest ? e.target.closest("[data-tilt]") : null;
      if (atual && atual !== el) zerar(atual);
      atual = el; if (!el) return;
      var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      raf(function () {
        el.classList.add("mexendo", "tilt-on");
        el.style.setProperty("--rx", ((0.5 - py) * 9).toFixed(2) + "deg");
        el.style.setProperty("--ry", ((px - 0.5) * 11).toFixed(2) + "deg");
        el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
      });
    });
    document.documentElement.addEventListener("pointerleave", function () { if (atual) { zerar(atual); atual = null; } });
  }

  function iniciarMagnetico() {
    if (!FINO || REDUZ) return;
    var alvo = null;
    document.addEventListener("pointermove", function (e) {
      var el = e.target.closest ? e.target.closest(".btn:not(.btn--zap),.flut,.trilho__seta") : null;
      if (alvo && alvo !== el) alvo.style.translate = "";
      alvo = el; if (!el) return;
      var r = el.getBoundingClientRect();
      el.style.translate = ((e.clientX - (r.left + r.width / 2)) * 0.18).toFixed(1) + "px " + ((e.clientY - (r.top + r.height / 2)) * 0.28).toFixed(1) + "px";
    });
  }

  function iniciarReveal() {
    var els = $$("[data-revela]");
    if (!("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.1, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  function iniciarRolagem() {
    var topo = $("topo"), prog = $("progresso"), flut = $("topoFlut"), pend = false;
    function passo() {
      pend = false;
      var y = window.pageYOffset || 0, h = document.documentElement.scrollHeight - window.innerHeight;
      prog.style.setProperty("--p", h > 0 ? Math.min(1, y / h).toFixed(4) : 0);
      topo.classList.toggle("compacto", y > 40);
      flut.classList.toggle("on", y > 900);
      document.documentElement.style.setProperty("--hdr", topo.offsetHeight + "px");
    }
    window.addEventListener("scroll", function () { if (!pend) { pend = true; raf(passo); } }, { passive: true });
    window.addEventListener("resize", passo);
    passo();
    $("topoFlut").addEventListener("click", subir);
    $("voltarTopo").addEventListener("click", subir);
  }
  function subir() { window.scrollTo({ top: 0, behavior: REDUZ ? "auto" : "smooth" }); }

  function aplicarTema(t) {
    document.documentElement.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#12100d" : "#f1eadf");
  }
  function iniciarMenu() {
    var m = $("menu");
    function abrir() { m.hidden = false; document.body.style.overflow = "hidden"; raf(function () { raf(function () { m.classList.add("aberto"); }); }); }
    function fechar() {
      m.classList.remove("aberto");
      setTimeout(function () { m.hidden = true; if ($("qv").hidden && $("buscaOv").hidden) document.body.style.overflow = ""; }, 600);
    }
    $("abrirMenu").addEventListener("click", abrir);
    $("fecharMenu").addEventListener("click", fechar);
    m.addEventListener("click", function (e) { if (e.target.closest("a")) fechar(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !m.hidden) fechar(); });
  }

  /* prende o Tab dentro de janelas abertas */
  function prenderTab(e) {
    if (e.key !== "Tab") return;
    var caixa = !$("qs").hidden ? $("qs") : !$("qv").hidden ? $("qv") : !$("buscaOv").hidden ? $("buscaOv") : $("carrinho").classList.contains("aberto") ? $("carrinho") : null;
    if (!caixa) return;
    var f = $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', caixa).filter(function (x) { return x.offsetParent !== null || x === document.activeElement; });
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
  }

  /* ============================================================
     Eventos globais
     ============================================================ */
  function iniciarEventos() {
    document.addEventListener("click", function (e) {
      var c = e.target.closest("[data-cat]");
      if (c && !c.closest("#buscaOv")) {
        e.preventDefault();
        var rolar = !c.closest("#categorias");
        estado.busca = ""; estado.soFav = false;
        escolherCategoria(c.getAttribute("data-cat"), rolar);
      }
    });
    $("tipos").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tipo]"); if (!b) return;
      var t = b.getAttribute("data-tipo"); estado.tipo = estado.tipo === t ? "" : t; aplicar(); alinharGrade();
    });
    $("ativos").addEventListener("click", function (e) { var b = e.target.closest("[data-limpa]"); if (b) limpar(b.getAttribute("data-limpa")); });
    $("limparFiltros").addEventListener("click", function () { estado.categoria = "Todos"; limpar("tudo"); });
    $("soDisp").addEventListener("change", function (e) { estado.soDisp = e.target.checked; aplicar(); });
    $("faixa").addEventListener("change", function (e) { estado.faixa = e.target.value; aplicar(); });
    $("ordenar").addEventListener("change", function (e) { estado.ordem = e.target.value; aplicar(); });
    $("btnFav").addEventListener("click", function () { estado.soFav = !estado.soFav; aplicar(); });
    $("irFavoritos").addEventListener("click", function () {
      if (!Object.keys(estado.fav).length) { avisar("Toque no coração das peças para favoritar"); return; }
      estado.soFav = true; estado.categoria = "Todos"; estado.tipo = ""; aplicar(); irParaPecas();
    });
    $("btnFiltros").addEventListener("click", function () {
      var ab = $("filtrosExtra").classList.toggle("aberto");
      $("btnFiltros").setAttribute("aria-expanded", String(ab));
    });
    $("mais").addEventListener("click", maisPecas);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) maisPecas(); }, { rootMargin: "700px 0px" }).observe($("maisWrap"));
    }

    function acoesCard(e) {
      var f = e.target.closest("[data-fav]");
      if (f) { e.stopPropagation(); return alternarFav(Number(f.getAttribute("data-fav"))); }
      var a = e.target.closest("[data-add]");
      if (a) { abrirQS(Number(a.getAttribute("data-add"))); return; }
      var o = e.target.closest("[data-var]");
      if (o) { estado.sel[Number(o.getAttribute("data-prod"))] = Number(o.getAttribute("data-var")); return atualizarCard(Number(o.getAttribute("data-prod"))); }
      var d = e.target.closest("[data-abrir]");
      if (d) abrirQV(Number(d.getAttribute("data-abrir")));
    }
    ["grade", "trilhos", "trilhoAlta"].forEach(function (id) { $(id).addEventListener("click", acoesCard); });
    $("fechoCarrinho").addEventListener("click", abrirCarrinho);
    iniciarQS();
    $("stagePecas").addEventListener("click", function (e) { var d = e.target.closest("[data-abrir]"); if (d) abrirQV(Number(d.getAttribute("data-abrir"))); });

    $("abrirCarrinho").addEventListener("click", abrirCarrinho);
    $("fecharCarrinho").addEventListener("click", fecharCarrinho);
    $("overlay").addEventListener("click", fecharCarrinho);
    $("itens").addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t) return;
      if (t.hasAttribute("data-mais")) mudar(Number(t.getAttribute("data-mais")), 1);
      if (t.hasAttribute("data-menos")) mudar(Number(t.getAttribute("data-menos")), -1);
      if (t.hasAttribute("data-rem")) { delete estado.carrinho[Number(t.getAttribute("data-rem"))]; salvarCarrinho(); renderCarrinho(); }
    });
    $("limpar").addEventListener("click", function () { estado.carrinho = {}; salvarCarrinho(); renderCarrinho(); });
    $("finalizar").addEventListener("click", function (e) { if (!totalItens()) { e.preventDefault(); return; } atualizarLinkPedido(); });
    $("nomeCliente").addEventListener("input", atualizarLinkPedido);
    $("obsCliente").addEventListener("input", atualizarLinkPedido);

    $("tema").addEventListener("click", function () {
      var novo = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      aplicarTema(novo); guardar(CH_TEMA, novo);
    });

    document.addEventListener("keydown", function (e) {
      prenderTab(e);
      var digitando = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
      if (e.key === "Escape") {
        if (!$("qs").hidden) fecharQS(); else if (!$("qv").hidden) fecharQV(); else if (!$("buscaOv").hidden) fecharBusca(); else if ($("carrinho").classList.contains("aberto")) fecharCarrinho();
      } else if (e.key === "/" && !digitando && $("qv").hidden) { e.preventDefault(); abrirBusca(); }
      else if (!$("qv").hidden && !digitando) {
        if (e.key === "ArrowRight") navegarQV(1);
        if (e.key === "ArrowLeft") navegarQV(-1);
      }
    });
  }

  /* ---------- Abertura ---------- */
  function iniciarAbertura() {
    var ab = $("abertura"), hero = $("inicio"), ini = Date.now(), feito = false;
    function entrar() {
      if (feito) return; feito = true;
      var espera = Math.max(0, (REDUZ ? 0 : 1500) - (Date.now() - ini));
      setTimeout(function () {
        ab.classList.add("fim");
        setTimeout(function () { hero.classList.add("hero--on"); }, REDUZ ? 0 : 350);
        setTimeout(function () { if (ab.parentNode) ab.parentNode.removeChild(ab); }, 1200);
      }, espera);
    }
    if (document.readyState === "complete") entrar(); else window.addEventListener("load", entrar);
    setTimeout(entrar, 3500);
  }

  /* ---------- Início ---------- */
  function iniciar() {
    carregar();
    var tema = ler(CH_TEMA); if (tema) aplicarTema(tema);
    var zap = linkZap("Olá! Vim pelo site da " + (LOJA.nome || "Elisabeth Wicks") + " e gostaria de mais informações.");
    $("zapFlutuante").href = zap; $("rodapeZap").href = zap;
    if (LOJA.textoRodape) $("rodapeTexto").textContent = LOJA.textoRodape;
    if (LOJA.email) { var rm = $("rodapeMail"); rm.href = "mailto:" + LOJA.email; rm.textContent = LOJA.email; rm.hidden = false; }
    if (LOJA.endereco) { var re = $("rodapeEnd"); re.textContent = LOJA.endereco + (LOJA.cep ? " · CEP " + LOJA.cep : ""); re.hidden = false; }
    $("ano").textContent = new Date().getFullYear();

    obsCards = criarObsCards();
    renderHero(); renderColecoes(); renderAlta(); renderGaleria(); renderTrilhos();
    estado.lista = lista();
    aplicar();
    renderCarrinho();
    iniciarEventos(); iniciarQV(); iniciarBusca(); iniciarMenu();
    iniciarCursor(); iniciarTilt(); iniciarMagnetico(); iniciarReveal(); iniciarRolagem(); iniciarPalco(); iniciarAnel(); iniciarNumeros();
    iniciarAbertura();

    var m = /#peca-(\d+)/.exec(location.hash || "");
    if (m && porId(Number(m[1]))) setTimeout(function () { abrirQV(Number(m[1])); }, 1700);
  }

  iniciar();
})();
