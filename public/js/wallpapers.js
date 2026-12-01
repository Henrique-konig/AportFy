// =========================================================
// AportFy — wallpapers.js
// Catálogo de papéis de parede, todos feitos só com CSS (degradês, sem baixar imagem).
// Cada um é o valor de `background` usado no fundo do app e na miniatura da galeria.
// =========================================================

const rg = (color, x, y, w = 55, h = w, stop = 62) => `radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${color}, transparent ${stop}%)`;
const mesh = (base, ...layers) => [...layers, base].join(", ");
const GRAIN =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.1'/%3E%3C/svg%3E") 0 0 / 160px 160px`;
const stars = (o = 1) => [
  `radial-gradient(1.3px 1.3px at 23px 31px, rgb(255 255 255 / ${o}), transparent) 0 0 / 137px 137px`,
  `radial-gradient(1px 1px at 81px 67px, rgb(255 255 255 / ${o * 0.7}), transparent) 0 0 / 113px 113px`,
  `radial-gradient(1.6px 1.6px at 51px 103px, rgb(205 215 255 / ${o}), transparent) 0 0 / 191px 191px`,
  `radial-gradient(1px 1px at 140px 20px, rgb(255 255 255 / ${o * 0.5}), transparent) 0 0 / 173px 173px`,
];
const ACC = (a) => `rgb(var(--accent-500) / ${a})`;

export const WALL_CATEGORIES = [
  { id: "animado", name: "Animados" },
  { id: "mesh", name: "Aurora e mesh" },
  { id: "espaco", name: "Espaço" },
  { id: "ceu", name: "Céu" },
  { id: "natureza", name: "Natureza" },
  { id: "neon", name: "Neon" },
  { id: "minimal", name: "Minimalista" },
  { id: "suave", name: "Suave" },
  { id: "cor", name: "Sua cor" },
];

const w = (id, name, cat, css) => ({ id, name, cat, css });

export const WALLPAPERS = [
  /* ---------- Animados: desenhados em canvas e reagem ao mouse (js/live-wall.js). O css aqui é a miniatura. ---------- */
  w("fx-aurora", "Aurora viva", "animado", mesh("#04050b", rg(ACC(0.55), 25, 30, 60), rg("rgb(34 211 238 / .45)", 80, 25, 55), rg("rgb(168 85 247 / .5)", 45, 85, 60), rg("rgb(236 72 153 / .35)", 85, 80, 45))),
  w("fx-constelacao", "Constelação", "animado", mesh("#05060d", `radial-gradient(circle, ${ACC(0.9)} 0 1.5px, transparent 2px) 0 0 / 46px 52px`, `radial-gradient(circle, ${ACC(0.6)} 0 1px, transparent 1.5px) 20px 26px / 70px 64px`, rg(ACC(0.18), 50, 50, 70))),
  w("fx-estrelas", "Velocidade da luz", "animado", mesh("#02030a", ...stars(), `repeating-conic-gradient(from 0deg at 50% 50%, rgb(191 219 254 / .18) 0 1deg, transparent 1deg 9deg)`, rg("rgb(99 102 241 / .3)", 50, 50, 40))),
  w("fx-ondas", "Ondas de luz", "animado", mesh("#05040c", `repeating-linear-gradient(170deg, transparent 0 14px, ${ACC(0.35)} 14px 15px, transparent 15px 30px)`, rg("rgb(168 85 247 / .35)", 80, 60, 60), rg("rgb(34 211 238 / .3)", 20, 40, 55))),
  w("fx-grade", "Grade magnética", "animado", mesh("#06070b", rg(ACC(0.45), 50, 50, 22, 22, 100), `radial-gradient(circle, rgb(148 163 184 / .35) 0 1.3px, transparent 1.6px) 0 0 / 22px 22px`)),
  w("fx-vagalumes", "Vaga-lumes", "animado", mesh("#020805", `radial-gradient(circle, rgb(253 224 71 / .95) 0 1.5px, rgb(253 224 71 / .3) 3px, transparent 8px) 0 0 / 70px 80px`, rg("rgb(21 128 61 / .45)", 50, 105, 90), rg("rgb(6 78 59 / .5)", 15, 10, 60))),
  w("fx-fluxo", "Fluxo de cores", "animado", mesh("#04040a", `repeating-radial-gradient(circle at 30% 60%, transparent 0 10px, rgb(236 72 153 / .25) 11px, transparent 12px 22px)`, rg("rgb(34 211 238 / .4)", 75, 30, 50), rg(ACC(0.35), 25, 70, 55))),
  w("fx-bolhas", "Bolhas", "animado", mesh("#020617", `radial-gradient(circle at 35% 35%, rgb(224 242 254 / .5) 0 2px, rgb(125 211 252 / .15) 3px 11px, rgb(186 230 253 / .5) 12px, transparent 13px) 0 0 / 70px 90px`, rg("rgb(14 165 233 / .45)", 50, 100, 80))),
  w("fx-matrix", "Chuva de dados", "animado", mesh("#010805", `linear-gradient(rgb(134 239 172 / .9), rgb(74 222 128 / .2) 30%, transparent 60%) 0 0 / 16px 120px`, rg("rgb(22 163 74 / .3)", 50, 40, 70))),
  w("fx-synthwave", "Synthwave", "animado", `radial-gradient(circle at 50% 40%, rgb(253 224 71) 0 12%, rgb(236 72 153 / .7) 13%, transparent 26%), repeating-linear-gradient(0deg, rgb(236 72 153 / .7) 0 1px, transparent 1px 14px) 0 100% / 100% 44% no-repeat, linear-gradient(180deg, #0b0221 0%, #3b0764 56%, #0b0221 56.5%)`),
  w("fx-galaxia", "Galáxia viva", "animado", mesh("#03030a", ...stars(0.6), rg("rgb(255 237 213 / .9)", 50, 50, 8, 8, 100), `conic-gradient(from 0deg at 50% 50%, transparent, ${ACC(0.35)}, transparent 30%, rgb(168 85 247 / .35), transparent 63%, rgb(34 211 238 / .35), transparent)`)),
  w("fx-ondulacao", "Ondulação", "animado", mesh("#03080c", `repeating-radial-gradient(circle at 50% 50%, transparent 0 18px, ${ACC(0.4)} 19px, transparent 21px 36px)`, rg("rgb(8 47 73 / .7)", 50, 50, 80))),

  /* ---------- Aurora e mesh ---------- */
  w("aurora", "Aurora", "mesh", mesh("#05060a", rg(ACC(0.55), 12, 18), rg("rgb(34 211 238 / .45)", 88, 12, 50, 45), rg("rgb(168 85 247 / .5)", 70, 92, 60, 55), rg("rgb(236 72 153 / .35)", 25, 85, 40))),
  w("boreal", "Boreal", "mesh", mesh("#02040a", rg("rgb(16 185 129 / .55)", 20, 10, 70, 40), rg("rgb(45 212 191 / .4)", 70, 25, 60, 35), rg("rgb(139 92 246 / .45)", 85, 70, 55), GRAIN)),
  w("holografico", "Holográfico", "mesh", mesh("#0b0b14", rg("rgb(244 114 182 / .55)", 15, 20), rg("rgb(34 211 238 / .5)", 85, 15), rg("rgb(196 181 253 / .55)", 60, 85), rg("rgb(253 224 71 / .3)", 10, 90, 40))),
  w("lavanda", "Lavanda", "mesh", mesh("#0a0614", rg("rgb(167 139 250 / .6)", 25, 25, 60), rg("rgb(232 121 249 / .35)", 80, 70, 55), rg("rgb(99 102 241 / .4)", 90, 10, 45))),
  w("pessego", "Pêssego", "mesh", mesh("#140806", rg("rgb(251 146 60 / .5)", 20, 30, 60), rg("rgb(251 113 133 / .5)", 80, 20, 55), rg("rgb(253 186 116 / .35)", 55, 95, 60))),
  w("menta", "Menta glacial", "mesh", mesh("#03100f", rg("rgb(94 234 212 / .5)", 15, 15, 60), rg("rgb(165 243 252 / .35)", 85, 35, 50), rg("rgb(52 211 153 / .35)", 45, 95, 60))),
  w("ametista", "Ametista", "mesh", mesh("#0c0418", rg("rgb(147 51 234 / .65)", 30, 30, 60), rg("rgb(192 38 211 / .4)", 85, 80, 55), rg("rgb(79 70 229 / .45)", 90, 5, 45), GRAIN)),
  w("safira", "Safira", "mesh", mesh("#020617", rg("rgb(37 99 235 / .65)", 25, 20, 60), rg("rgb(14 165 233 / .4)", 85, 60, 55), rg("rgb(30 64 175 / .6)", 40, 100, 70))),
  w("esmeralda", "Esmeralda", "mesh", mesh("#010a06", rg("rgb(5 150 105 / .65)", 20, 25, 60), rg("rgb(16 185 129 / .35)", 85, 75, 55), rg("rgb(20 83 45 / .7)", 60, 0, 60))),
  w("rubi", "Rubi", "mesh", mesh("#0f0204", rg("rgb(190 18 60 / .65)", 25, 30, 60), rg("rgb(225 29 72 / .35)", 85, 70, 55), rg("rgb(127 29 29 / .7)", 60, 100, 60), GRAIN)),
  w("champagne", "Champagne", "mesh", mesh("#0f0a05", rg("rgb(234 179 8 / .35)", 20, 20, 60), rg("rgb(253 230 138 / .25)", 80, 30, 50), rg("rgb(180 83 9 / .45)", 60, 95, 60), GRAIN)),
  w("iridescente", "Iridescente", "mesh", mesh("#07070d", rg("rgb(56 189 248 / .45)", 10, 10, 45), rg("rgb(232 121 249 / .45)", 90, 15, 45), rg("rgb(74 222 128 / .3)", 15, 90, 45), rg("rgb(251 191 36 / .3)", 90, 90, 45))),
  w("prisma", "Prisma", "mesh", `radial-gradient(circle at 50% 50%, transparent 0, rgb(0 0 0 / .75) 70%), conic-gradient(from 210deg at 50% 50%, #7c3aed, #ec4899, #f59e0b, #10b981, #06b6d4, #7c3aed)`),

  /* ---------- Espaço ---------- */
  w("galaxia", "Galáxia", "espaco", mesh("#04020f", ...stars(), rg("rgb(124 58 237 / .55)", 30, 35, 50, 40, 70), rg("rgb(14 165 233 / .4)", 75, 70, 45, 40, 70), rg("rgb(236 72 153 / .35)", 60, 20, 30, 30, 70))),
  w("orion", "Nebulosa de Órion", "espaco", mesh("#050210", ...stars(0.9), rg("rgb(244 63 94 / .45)", 40, 45, 45, 35, 70), rg("rgb(59 130 246 / .45)", 60, 55, 50, 40, 70), rg("rgb(250 204 21 / .2)", 50, 50, 20, 20, 70))),
  w("via-lactea", "Via Láctea", "espaco", mesh("#02030a", ...stars(), `linear-gradient(125deg, transparent 30%, rgb(196 181 253 / .25) 45%, rgb(255 237 213 / .3) 50%, rgb(147 197 253 / .25) 55%, transparent 70%)`)),
  w("buraco-negro", "Buraco negro", "espaco", mesh("#000", ...stars(0.7), `radial-gradient(circle at 50% 45%, #000 0 12%, rgb(251 146 60 / .9) 13%, rgb(234 88 12 / .5) 16%, rgb(124 45 18 / .25) 22%, transparent 34%)`)),
  w("eclipse", "Eclipse", "espaco", mesh("#030303", ...stars(0.6), `radial-gradient(circle at 50% 38%, #000 0 11%, rgb(255 236 210 / .95) 11.4%, rgb(255 170 90 / .45) 13%, rgb(255 120 60 / .12) 20%, transparent 32%)`)),
  w("poeira-estelar", "Poeira estelar", "espaco", mesh("#06050f", ...stars(1), ...stars(0.6).map((s) => s.replace(/0 0 \/ (\d+)px (\d+)px/, (m, a) => `40px 60px / ${Math.round(a * 0.6)}px ${Math.round(a * 0.6)}px`)), rg("rgb(99 102 241 / .25)", 50, 50, 70))),
  w("cosmos", "Cosmos azul", "espaco", mesh("#010314", ...stars(0.8), rg("rgb(30 64 175 / .6)", 20, 80, 60), rg("rgb(6 182 212 / .3)", 80, 20, 50))),
  w("supernova", "Supernova", "espaco", mesh("#050100", ...stars(0.6), `radial-gradient(circle at 55% 50%, rgb(255 251 235 / .9) 0, rgb(251 191 36 / .6) 4%, rgb(234 88 12 / .35) 12%, rgb(127 29 29 / .2) 25%, transparent 45%)`)),

  /* ---------- Céu ---------- */
  w("sunset", "Pôr do sol", "ceu", `radial-gradient(60% 50% at 50% 110%, rgb(251 146 60 / .9), transparent 70%), linear-gradient(170deg, #0f0a2e 0%, #4c1d95 38%, #be185d 70%, #f97316 100%)`),
  w("hora-dourada", "Hora dourada", "ceu", `radial-gradient(70% 50% at 50% 100%, rgb(254 215 170 / .85), transparent 70%), linear-gradient(180deg, #1e1b4b 0%, #9a3412 55%, #f59e0b 100%)`),
  w("crepusculo", "Crepúsculo", "ceu", `linear-gradient(180deg, #020617 0%, #1e1b4b 40%, #6d28d9 75%, #db2777 100%)`),
  w("miami", "Miami", "ceu", `linear-gradient(160deg, #0f172a 0%, #0e7490 40%, #f472b6 80%, #fb923c 100%)`),
  w("alvorada", "Alvorada", "ceu", `radial-gradient(60% 40% at 50% 100%, rgb(253 186 116 / .7), transparent 70%), linear-gradient(180deg, #0c1445 0%, #3b5bdb 50%, #f9a8d4 100%)`),
  w("tempestade", "Tempestade", "ceu", mesh("#0b0f14", rg("rgb(71 85 105 / .7)", 30, 20, 70, 40), rg("rgb(30 41 59 / .9)", 70, 60, 70), rg("rgb(148 163 184 / .2)", 60, 15, 30), GRAIN)),
  w("noite-verao", "Noite de verão", "ceu", mesh("#050b1f", ...stars(0.7), `linear-gradient(180deg, transparent 55%, rgb(30 58 138 / .6) 100%)`, rg("rgb(129 140 248 / .25)", 80, 20, 50))),
  w("lua-cheia", "Lua cheia", "ceu", mesh("#020617", ...stars(0.6), `radial-gradient(circle at 76% 24%, #f5f3e8 0 5.5%, rgb(245 243 232 / .3) 6%, rgb(186 230 253 / .08) 13%, transparent 24%)`, `linear-gradient(180deg, #020617, #0b1e3f)`)),

  /* ---------- Natureza ---------- */
  w("oceano", "Oceano", "natureza", mesh("#020617", rg("rgb(8 145 178 / .7)", 15, 0, 80, 60), rg("rgb(29 78 216 / .65)", 100, 100, 70, 60), rg("rgb(45 212 191 / .25)", 60, 50, 40, 40, 70))),
  w("floresta", "Floresta", "natureza", mesh("#020a06", rg("rgb(6 95 70 / .9)", 0, 100, 70, 60), rg("rgb(77 124 15 / .6)", 100, 0, 60, 50), rg("rgb(20 184 166 / .2)", 50, 50, 50, 40, 70))),
  w("lagoa", "Lagoa azul", "natureza", `radial-gradient(70% 50% at 50% 100%, rgb(45 212 191 / .55), transparent 70%), linear-gradient(180deg, #042f2e 0%, #0e7490 60%, #2dd4bf 100%)`),
  w("abismo", "Abismo", "natureza", `radial-gradient(50% 30% at 50% 0%, rgb(56 189 248 / .45), transparent 70%), linear-gradient(180deg, #0c4a6e 0%, #082f49 35%, #020617 100%)`),
  w("selva", "Selva", "natureza", mesh("#011007", rg("rgb(22 163 74 / .55)", 20, 30, 60), rg("rgb(101 163 13 / .4)", 80, 20, 50), rg("rgb(6 78 59 / .8)", 60, 90, 70), GRAIN)),
  w("deserto", "Deserto", "natureza", `radial-gradient(120% 55% at 25% 112%, #9a3412 0 50%, transparent 50.6%), radial-gradient(120% 55% at 85% 120%, #c2410c 0 50%, transparent 50.6%), linear-gradient(180deg, #1c1917 0%, #7c2d12 55%, #fb923c 100%)`),
  w("lava", "Lava", "natureza", mesh("#0a0200", rg("rgb(239 68 68 / .6)", 30, 80, 60), rg("rgb(249 115 22 / .5)", 75, 90, 50), rg("rgb(127 29 29 / .6)", 50, 20, 70), GRAIN)),
  w("geleira", "Geleira", "natureza", mesh("#06141f", rg("rgb(186 230 253 / .35)", 20, 15, 60), rg("rgb(125 211 252 / .3)", 85, 50, 55), rg("rgb(224 242 254 / .15)", 50, 100, 60))),
  w("musgo", "Musgo", "natureza", mesh("#0a0f06", rg("rgb(101 163 13 / .4)", 30, 70, 60), rg("rgb(63 98 18 / .6)", 80, 20, 60), GRAIN)),

  /* ---------- Neon ---------- */
  w("cyberpunk", "Cyberpunk", "neon", mesh("#07010f", rg("rgb(236 72 153 / .5)", 15, 85, 55), rg("rgb(34 211 238 / .45)", 85, 15, 55), `repeating-linear-gradient(90deg, rgb(34 211 238 / .07) 0 1px, transparent 1px 48px)`, `repeating-linear-gradient(0deg, rgb(236 72 153 / .07) 0 1px, transparent 1px 48px)`)),
  w("synthwave", "Synthwave", "neon", `radial-gradient(circle at 50% 58%, #fde68a 0 5%, #f472b6 9%, transparent 9.4%), linear-gradient(180deg, #12002b 0 62%, transparent 62%), repeating-linear-gradient(90deg, rgb(236 72 153 / .5) 0 1px, transparent 1px 64px), repeating-linear-gradient(0deg, rgb(236 72 153 / .45) 0 1px, transparent 1px 34px), linear-gradient(180deg, #2a0845, #12002b)`),
  w("matrix", "Matrix", "neon", mesh("#000", rg("rgb(34 197 94 / .35)", 50, 0, 80, 60), `repeating-linear-gradient(90deg, rgb(34 197 94 / .12) 0 1px, transparent 1px 16px)`, `linear-gradient(180deg, transparent, rgb(0 0 0 / .8))`)),
  w("toquio", "Tóquio", "neon", mesh("#06030f", rg("rgb(217 70 239 / .55)", 20, 20, 50), rg("rgb(59 130 246 / .5)", 80, 75, 55), rg("rgb(244 63 94 / .3)", 90, 10, 35), GRAIN)),
  w("laser", "Laser", "neon", `linear-gradient(115deg, transparent 38%, rgb(34 211 238 / .55) 40%, transparent 42%), linear-gradient(65deg, transparent 55%, rgb(236 72 153 / .5) 57%, transparent 59%), linear-gradient(135deg, transparent 70%, rgb(163 230 53 / .35) 71%, transparent 72.5%), #05050a`),
  w("plasma", "Plasma", "neon", mesh("#030008", rg("rgb(168 85 247 / .6)", 30, 60, 45), rg("rgb(59 130 246 / .55)", 60, 40, 45), rg("rgb(236 72 153 / .5)", 50, 80, 40), rg("rgb(34 211 238 / .4)", 70, 15, 35))),
  w("vaporwave", "Vaporwave", "neon", `linear-gradient(180deg, rgb(255 113 206 / .0) 0%, rgb(1 205 254 / .25) 100%), linear-gradient(135deg, #2d1b69 0%, #b967ff 45%, #ff71ce 75%, #fffb96 100%)`),
  w("neon-azul", "Néon azul", "neon", mesh("#00030a", rg("rgb(59 130 246 / .7)", 50, 110, 80, 50), rg("rgb(6 182 212 / .35)", 50, 0, 60, 30))),

  /* ---------- Minimalista ---------- */
  w("grafite", "Grafite", "minimal", mesh("linear-gradient(135deg, #09090b, #18181b)", rg("rgb(82 82 91 / .55)", 0, 0, 70, 60, 60), rg("rgb(63 63 70 / .6)", 100, 100, 60, 60, 60))),
  w("onix", "Ônix", "minimal", `radial-gradient(80% 70% at 50% 30%, #18181b, #000 75%)`),
  w("carbono", "Carbono", "minimal", `radial-gradient(80% 70% at 50% 40%, transparent, rgb(0 0 0 / .7)), repeating-linear-gradient(45deg, #121214 0 3px, #0a0a0b 3px 6px)`),
  w("grao", "Grão", "minimal", mesh("#0c0c0e", GRAIN, rg("rgb(255 255 255 / .06)", 30, 20, 60))),
  w("ardosia", "Ardósia", "minimal", mesh("linear-gradient(160deg, #0f172a, #1e293b)", GRAIN, rg("rgb(148 163 184 / .15)", 80, 10, 50))),
  w("pontos", "Pontos", "minimal", `radial-gradient(80% 70% at 50% 40%, transparent, rgb(0 0 0 / .85)), radial-gradient(rgb(255 255 255 / .12) 1px, transparent 1.5px) 0 0 / 22px 22px, #070708`),
  w("linhas", "Linhas finas", "minimal", `radial-gradient(80% 70% at 50% 40%, transparent, rgb(0 0 0 / .85)), repeating-linear-gradient(0deg, rgb(255 255 255 / .05) 0 1px, transparent 1px 28px), #08080a`),
  w("concreto", "Concreto", "minimal", mesh("linear-gradient(180deg, #27272a, #18181b)", GRAIN, GRAIN.replace("0 0 / 160px", "80px 40px / 160px"))),
  w("chumbo", "Chumbo azul", "minimal", mesh("#0b1120", rg("rgb(51 65 85 / .6)", 20, 20, 70), rg("rgb(30 41 59 / .8)", 80, 80, 70), GRAIN)),
  w("mocha", "Mocha", "minimal", mesh("#1a110c", rg("rgb(164 120 100 / .45)", 25, 25, 60), rg("rgb(120 80 60 / .5)", 80, 80, 60), GRAIN)),

  /* ---------- Suave (claros) ---------- */
  w("algodao", "Algodão-doce", "suave", mesh("#fdf2f8", rg("rgb(249 168 212 / .7)", 15, 20, 60), rg("rgb(165 180 252 / .7)", 85, 80, 60), rg("rgb(186 230 253 / .6)", 85, 10, 45))),
  w("pistache", "Pistache", "suave", mesh("#f7fee7", rg("rgb(190 242 100 / .6)", 20, 80, 60), rg("rgb(167 243 208 / .7)", 80, 20, 60))),
  w("ceu-claro", "Céu claro", "suave", `linear-gradient(180deg, #bfdbfe 0%, #e0f2fe 55%, #fef3c7 100%)`),
  w("areia", "Areia", "suave", mesh("#faf5ef", rg("rgb(253 230 138 / .55)", 20, 20, 60), rg("rgb(254 215 170 / .6)", 80, 80, 60), GRAIN)),
  w("lilas", "Lilás", "suave", mesh("#f5f3ff", rg("rgb(196 181 253 / .8)", 25, 30, 60), rg("rgb(240 171 252 / .55)", 80, 75, 55))),
  w("pessego-claro", "Pêssego claro", "suave", mesh("#fff7ed", rg("rgb(253 186 116 / .65)", 20, 70, 60), rg("rgb(253 164 175 / .6)", 80, 25, 55))),

  /* ---------- Sua cor (seguem a cor do tema) ---------- */
  w("cor", "Brilho", "cor", null), // definido no CSS: segue a cor do modo aberto (Pessoal ou Casal)
  w("halo", "Halo", "cor", mesh("#030303", `radial-gradient(circle at 50% 45%, transparent 0 18%, ${ACC(0.55)} 19%, ${ACC(0.15)} 24%, transparent 38%)`, GRAIN)),
  w("feixe", "Feixe", "cor", mesh("#030303", `linear-gradient(120deg, transparent 35%, ${ACC(0.35)} 50%, transparent 65%)`, rg(ACC(0.25), 50, 0, 70, 40))),
  w("duotom", "Duotom", "cor", mesh("#030303", rg(ACC(0.5), 0, 0, 80, 70), rg("rgb(var(--couple-500) / .45)", 100, 100, 80, 70))),
];

// Animados que saíram: quem tinha escolhido ganha o mais parecido.
const RENAMED = { "fx-lava": "fx-aurora", "fx-vortice": "fx-galaxia", "fx-pulso": "fx-ondulacao", "fx-fluido": "fx-fluxo" };
export const wallpaperById = (id) => WALLPAPERS.find((x) => x.id === (RENAMED[id] || id)) || null;
