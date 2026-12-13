import { useState, useEffect, useId, useRef } from "react";
import { Modal } from "./Modal.jsx";
import { fetchTitleSuggestions, supabaseRowToAnime } from "../api/jikan.js";
import { visibleArticles, EDITORIAL_I18N } from "../constants/editorialArticles.js";

// ─── Articles AniMood — cartes « à la une » en haut du Forum + lecture en fenêtre ──
// Le contenu vient de constants/editorialArticles.js ; les affiches et les liens
// vers les fiches sont retrouvés dans anime_cache (jamais d'appel Jikan).

const lookupCache = new Map(); // `${q}|${must}` → Promise<row|null>, partagé entre ouvertures

function lookupAnime(item) {
  const key = itemKey(item);
  if(!lookupCache.has(key)) {
    lookupCache.set(key, fetchTitleSuggestions(item.q, 10).then(rows => {
      if(!rows?.length) return null;
      if(!item.must?.length) return rows[0];
      const needles = item.must.map(m => m.toLowerCase());
      // Sans fragment attendu dans le titre, pas de lien : une mauvaise saison serait pire qu'aucune.
      return rows.find(r => {
        const hay = `${r.title || ""} ${r.title_en || ""}`.toLowerCase();
        return needles.some(n => hay.includes(n));
      }) || null;
    }).catch(() => null));
  }
  return lookupCache.get(key);
}

const itemKey = (item) => `${item.q}|${(item.must || []).join(",")}`;

// rows[key] : undefined = en cours, false = introuvable, objet = ligne anime_cache.
function useAnimeRows(items) {
  const [rows, setRows] = useState({});
  const keys = items.map(itemKey).join("§"); // dépendance stable même si `items` est recréé à chaque rendu
  useEffect(() => {
    let cancelled = false;
    items.forEach(item => {
      lookupAnime(item).then(row => {
        if(!cancelled) setRows(prev => ({ ...prev, [itemKey(item)]: row || false }));
      });
    });
    return () => { cancelled = true; };
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  return (item) => rows[itemKey(item)];
}

const rowImage = (row) => row ? (row.large_image || row.image_url || "") : "";

// `eager` : dans la fenêtre de lecture, toutes les affiches se chargent à l'ouverture (les sections cachées sont prêtes quand on change d'onglet).
function Poster({ row, className, eager = false }) {
  const img = rowImage(row);
  if(row === undefined) return <div className={`${className} animate-pulse bg-white/8`} />;
  if(!img) return <div className={`${className} flex items-center justify-center bg-white/6 text-xl`}>🎞️</div>;
  return <img loading={eager ? "eager" : "lazy"} decoding="async" src={img} alt="" className={`${className} object-cover`} />;
}

// ── Carte de couverture (dans le Forum) ──
function ArticleCover({ article, lang, onOpen, t }) {
  const [a1, a2] = article.accent;
  const coverItems = article.sections.flatMap(s => s.items).slice(0, 3);
  const rowOf = useAnimeRows(coverItems);
  return (
    <button onClick={onOpen}
      className="group relative flex min-h-[148px] w-full overflow-hidden rounded-[22px] border border-white/8 p-5 text-left transition hover:-translate-y-0.5 hover:border-white/15"
      style={{ background: `linear-gradient(135deg, rgba(${a1},0.28), rgba(${a2},0.22) 55%, rgba(${a2},0.08)), var(--surface-1)`, boxShadow: "var(--shadow-card)" }}>
      <div className="relative z-10 min-w-0 flex-1 pr-2">
        <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white"
          style={{ background: `rgba(${a1},0.35)` }}>
          {article.emoji} {article.kicker[lang]}
        </div>
        <div className="mb-1.5 text-[18px] font-black leading-tight text-slate-50 md:text-[20px]">{article.title[lang]}</div>
        <div className="mb-3 line-clamp-2 text-[12.5px] text-slate-300">{article.teaser[lang]}</div>
        <span className="inline-block rounded-full bg-white px-3.5 py-1.5 text-[11.5px] font-black text-slate-900 shadow-md transition group-hover:scale-105">
          {t.read} →
        </span>
      </div>
      {/* Éventail d'affiches */}
      <div className="relative hidden w-[150px] shrink-0 sm:block" aria-hidden="true">
        {coverItems.map((item, i) => (
          <div key={i} className="absolute top-1/2 overflow-hidden rounded-xl shadow-xl ring-1 ring-white/15 transition duration-300 group-hover:rotate-0"
            style={{ left: i * 34, transform: `translateY(-50%) rotate(${(i - 1) * 8}deg)`, zIndex: i === 1 ? 3 : 2 - i }}>
            <Poster row={rowOf(item)} className="h-[118px] w-[80px]" />
          </div>
        ))}
      </div>
    </button>
  );
}

// ── Fiche d'un animé dans l'article ──
// Sur petit écran toutes les fiches sont compactes et se suivent en colonne. Sur grand écran la fenêtre a une hauteur fixe : les fiches
// grandissent quand la section en compte peu (2 : grandes, 3 : en liste, 4 : moyennes, 5 et plus : 3 colonnes compactes), pour que chaque onglet remplisse la page.
const TIERS = {
  big:    { grid: "xl:grid-cols-2", card: "xl:gap-4 xl:p-4",   poster: "xl:h-[164px] xl:w-[114px]", name: "xl:text-[16.5px]", note: "xl:text-[13.5px]" },
  list:   { grid: "xl:grid-cols-1", card: "xl:gap-4 xl:p-3.5", poster: "xl:h-[84px] xl:w-[58px]",   name: "xl:text-[15px]",   note: "xl:text-[13px]" },
  medium: { grid: "xl:grid-cols-2", card: "xl:gap-4 xl:p-3.5", poster: "xl:h-[124px] xl:w-[86px]",  name: "xl:text-[15.5px]", note: "xl:text-[13px]" },
  small:  { grid: "xl:grid-cols-3", card: "",                  poster: "",                          name: "",                 note: "" },
};
const tierOf = (n) => n <= 2 ? TIERS.big : n === 3 ? TIERS.list : n === 4 ? TIERS.medium : TIERS.small;

// Le badge (note ou date) reste à droite du titre quand la carte est large, et passe dessous quand elle est étroite (3 colonnes, téléphone).
function ArticleItem({ item, row, color, tier, lang, onOpenDetail, t }) {
  const clickable = !!row;
  const badge = item.score ? `★ ${lang === "en" ? item.score.replace(",", ".") : item.score}` : item.date?.[lang];
  const Tag = clickable ? "button" : "div";
  return (
    <Tag onClick={clickable ? () => onOpenDetail?.(supabaseRowToAnime(row)) : undefined}
      title={clickable ? t.openFiche : undefined}
      className={`flex gap-3 rounded-2xl border border-white/7 bg-white/4 p-2.5 text-left ${tier.card} ${clickable ? "transition hover:border-white/20 hover:bg-white/7" : ""}`}>
      <Poster row={row} eager className={`h-[78px] w-[54px] shrink-0 rounded-lg ${tier.poster}`} />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="mb-1 flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <div className={`min-w-0 flex-1 basis-28 text-[13.5px] font-extrabold leading-snug text-slate-50 ${tier.name}`}>{item.name}</div>
          {badge && (
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black text-slate-50" style={{ background: `rgba(${color},0.35)` }}>
              {badge}
            </span>
          )}
        </div>
        {item.note && <div className={`text-[12px] leading-snug text-slate-400 ${tier.note}`}>{item.note[lang]}</div>}
      </div>
    </Tag>
  );
}

// Une section = un onglet du lecteur. Toutes les sections sont dans la page (les affiches se chargent d'avance) ; une seule est affichée.
function ArticlePanel({ section, rowOf, active, id, tabId, lang, onOpenDetail, t }) {
  const tier = tierOf(section.items.length);
  return (
    <section id={id} role="tabpanel" aria-labelledby={tabId} hidden={!active} tabIndex={active ? 0 : -1}
      className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-white/30">
      <div className="mb-4 flex items-center gap-2.5 pr-10 lg:pr-12">
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-xl text-base" style={{ background: `rgba(${section.color},0.22)` }}>{section.emoji}</span>
        <h3 className="text-[16px] font-black uppercase tracking-wide text-slate-100">{section.heading[lang]}</h3>
        <div className="h-px flex-1" style={{ background: `linear-gradient(90deg, rgba(${section.color},0.5), transparent)` }} />
      </div>
      <div className={`grid gap-2.5 sm:grid-cols-2 ${tier.grid}`}>
        {section.items.map((item, i) => (
          <ArticleItem key={i} item={item} row={rowOf(item)} color={section.color} tier={tier} lang={lang} onOpenDetail={onOpenDetail} t={t} />
        ))}
      </div>
      {section.extra && <p className="mt-3 text-[12px] italic text-slate-500">{section.extra[lang]}</p>}
    </section>
  );
}

// Les onglets : une colonne à gauche sur grand écran, une rangée qui défile sous l'en-tête sur petit écran. Flèches, Début et Fin au clavier.
function ArticleTabs({ article, lang, active, onSelect, tabId, panelId }) {
  const refs = useRef([]);
  const last = article.sections.length - 1;
  const onKeyDown = (e) => {
    let next = null;
    if(e.key === "ArrowRight" || e.key === "ArrowDown") next = active >= last ? 0 : active + 1;
    else if(e.key === "ArrowLeft" || e.key === "ArrowUp") next = active <= 0 ? last : active - 1;
    else if(e.key === "Home") next = 0;
    else if(e.key === "End") next = last;
    if(next === null) return;
    e.preventDefault();
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={article.title[lang]} onKeyDown={onKeyDown}
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
      {article.sections.map((s, i) => {
        const on = i === active;
        return (
          <button key={i} ref={el => { refs.current[i] = el; }} type="button" role="tab" id={tabId(i)} aria-selected={on} aria-controls={panelId(i)}
            tabIndex={on ? 0 : -1} onClick={() => onSelect(i)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-left text-[12.5px] font-extrabold transition lg:w-full lg:rounded-2xl ${on ? "text-slate-50" : "text-slate-300 hover:bg-white/10"}`}
            style={on ? { background: `rgba(${s.color},0.30)`, borderColor: `rgba(${s.color},0.7)` } : { background: "rgba(255,255,255,0.05)", borderColor: "rgba(255,255,255,0.09)" }}>
            <span aria-hidden="true" className="text-[15px]">{s.emoji}</span>
            <span className="min-w-0 truncate">{s.heading[lang]}</span>
            <span className="ml-auto shrink-0 pl-1 text-[11px] font-black opacity-70">{s.items.length}</span>
          </button>
        );
      })}
    </div>
  );
}

// La fenêtre de lecture est à l'horizontale et garde la même taille d'un onglet à l'autre : à gauche le titre, l'intro et les onglets,
// à droite UNE section à la fois, avec en bas le mot de la fin, les sources et le bouton du forum. Chaque colonne défile seule si l'écran est
// petit. Sous le breakpoint lg tout s'empile (en-tête, onglets qui défilent, section, pied) et c'est la fenêtre entière qui défile.
function ArticleReader({ article, lang, onClose, onOpenDetail, onDiscuss, t }) {
  const [a1, a2] = article.accent;
  const [active, setActive] = useState(0);
  const uid = useId();
  const tabId = (i) => `${uid}-tab-${i}`;
  const panelId = (i) => `${uid}-panel-${i}`;
  const rowOf = useAnimeRows(article.sections.flatMap(s => s.items));

  return (
    <Modal onClose={onClose} maxWidth="max-w-6xl">
      {close => (
        <article>
          {/* La croix reste visible quand la fenêtre défile (sans hauteur : elle ne pousse rien) */}
          <div className="sticky top-0 z-20 h-0">
            <button onClick={close} aria-label={t.close}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-sm font-black text-white backdrop-blur transition hover:bg-black/75">✕</button>
          </div>

          <div className="lg:grid lg:h-[min(640px,86vh)] lg:grid-cols-[minmax(290px,340px)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            <aside className="relative lg:overflow-y-auto lg:border-r lg:border-white/8"
              style={{ background: `linear-gradient(160deg, rgba(${a1},0.34), rgba(${a2},0.22) 60%, rgba(${a2},0.06))` }}>
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="absolute -right-5 -top-6 select-none text-[110px] leading-none opacity-15 lg:-bottom-5 lg:-right-4 lg:top-auto lg:text-[150px] lg:opacity-[0.13]">{article.emoji}</div>
              </div>
              <div className="relative flex flex-col gap-4 px-5 pb-5 pt-6 sm:px-7 lg:pb-7 lg:pt-8">
                <div className="inline-flex self-start rounded-full px-3 py-1 text-[10.5px] font-black uppercase tracking-wider text-slate-50" style={{ background: `rgba(${a1},0.4)` }}>
                  {article.kicker[lang]}
                </div>
                <h2 className="pr-12 text-[22px] font-black leading-tight text-slate-50 sm:text-[26px] lg:pr-0 lg:text-[27px]">{article.title[lang]}</h2>
                <p className="text-[13.5px] leading-relaxed text-slate-200">{article.intro[lang]}</p>
                <ArticleTabs article={article} lang={lang} active={active} onSelect={setActive} tabId={tabId} panelId={panelId} />
              </div>
            </aside>

            <div className="flex min-w-0 flex-col px-5 py-5 sm:px-7 lg:overflow-y-auto lg:px-8 lg:py-8">
              {article.sections.map((s, i) => (
                <ArticlePanel key={i} section={s} rowOf={rowOf} active={i === active} id={panelId(i)} tabId={tabId(i)} lang={lang} onOpenDetail={onOpenDetail} t={t} />
              ))}
              {/* Pied de l'article : collé en bas de la fenêtre sur grand écran */}
              <div className="mt-6 flex flex-col gap-3 lg:mt-auto lg:pt-6">
                <div className="rounded-2xl border p-4 text-[13.5px] leading-relaxed text-slate-200"
                  style={{ borderColor: `rgba(${a1},0.3)`, background: `rgba(${a1},0.08)` }}>
                  {article.outro[lang]}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <div className="min-w-0 text-[11px] text-slate-500">{t.sources} : {article.sources}</div>
                  {onDiscuss && (
                    <button onClick={() => { close(); onDiscuss(article); }}
                      className="rounded-full px-4 py-2 text-[12.5px] font-black text-white shadow-md transition hover:scale-105"
                      style={{ background: `linear-gradient(135deg, rgb(${a1}), rgb(${a2}))` }}>
                      {t.discuss}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </article>
      )}
    </Modal>
  );
}

export function EditorialArticles({ lang = "fr", onOpenDetail, onDiscuss, className = "" }) {
  const t = EDITORIAL_I18N[lang] || EDITORIAL_I18N.fr;
  const [articles] = useState(() => visibleArticles());
  const [open, setOpen] = useState(null);
  if(!articles.length) return null;
  return (
    <div className={className}>
      <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.sectionTitle}</div>
      <div className={`grid gap-4 ${articles.length > 1 ? "md:grid-cols-2" : ""}`}>
        {articles.map(a => <ArticleCover key={a.id} article={a} lang={lang} onOpen={() => setOpen(a)} t={t} />)}
      </div>
      {open && (
        <ArticleReader article={open} lang={lang} onClose={() => setOpen(null)}
          onOpenDetail={onOpenDetail} onDiscuss={onDiscuss} t={t} />
      )}
    </div>
  );
}
