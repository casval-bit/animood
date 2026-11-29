import { useState, useEffect } from "react";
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

function Poster({ row, className }) {
  const img = rowImage(row);
  if(row === undefined) return <div className={`${className} animate-pulse bg-white/8`} />;
  if(!img) return <div className={`${className} flex items-center justify-center bg-white/6 text-xl`}>🎞️</div>;
  return <img loading="lazy" decoding="async" src={img} alt="" className={`${className} object-cover`} />;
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
        <div className="mb-3 line-clamp-2 text-[12.5px] text-slate-300/90">{article.teaser[lang]}</div>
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
function ArticleItem({ item, row, color, lang, onOpenDetail, t }) {
  const clickable = !!row;
  const badge = item.score ? `★ ${lang === "en" ? item.score.replace(",", ".") : item.score}` : item.date?.[lang];
  const Tag = clickable ? "button" : "div";
  return (
    <Tag onClick={clickable ? () => onOpenDetail?.(supabaseRowToAnime(row)) : undefined}
      title={clickable ? t.openFiche : undefined}
      className={`flex gap-3 rounded-2xl border border-white/7 bg-white/4 p-2.5 text-left ${clickable ? "transition hover:border-white/20 hover:bg-white/7" : ""}`}>
      <Poster row={row} className="h-[84px] w-[58px] shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div className="text-[13.5px] font-extrabold leading-snug text-slate-50">{item.name}</div>
          {badge && (
            <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-black text-white" style={{ background: `rgba(${color},0.35)` }}>
              {badge}
            </span>
          )}
        </div>
        {item.note && <div className="text-[12px] leading-snug text-slate-400">{item.note[lang]}</div>}
      </div>
    </Tag>
  );
}

function ArticleSection({ section, lang, onOpenDetail, t }) {
  const rowOf = useAnimeRows(section.items);
  return (
    <section className="mb-6">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl text-base" style={{ background: `rgba(${section.color},0.22)` }}>{section.emoji}</span>
        <h3 className="text-[16px] font-black uppercase tracking-wide text-slate-100">{section.heading[lang]}</h3>
        <div className="h-px flex-1" style={{ background: `linear-gradient(90deg, rgba(${section.color},0.5), transparent)` }} />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {section.items.map((item, i) => (
          <ArticleItem key={i} item={item} row={rowOf(item)} color={section.color} lang={lang} onOpenDetail={onOpenDetail} t={t} />
        ))}
      </div>
      {section.extra && <p className="mt-2.5 text-[12px] italic text-slate-500">{section.extra[lang]}</p>}
    </section>
  );
}

function ArticleReader({ article, lang, onClose, onOpenDetail, onDiscuss, t }) {
  const [a1, a2] = article.accent;
  return (
    <Modal onClose={onClose} maxWidth="max-w-3xl">
      {close => (
        <article>
          <header className="relative overflow-hidden px-6 pb-6 pt-7 md:px-8"
            style={{ background: `linear-gradient(135deg, rgba(${a1},0.35), rgba(${a2},0.25) 60%, transparent)` }}>
            <button onClick={close} aria-label={t.close}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-sm font-black text-white transition hover:bg-black/50">✕</button>
            <div className="pointer-events-none absolute -right-6 -top-8 select-none text-[120px] opacity-15" aria-hidden="true">{article.emoji}</div>
            <div className="mb-2 inline-flex rounded-full px-3 py-1 text-[10.5px] font-black uppercase tracking-wider text-white" style={{ background: `rgba(${a1},0.4)` }}>
              {article.kicker[lang]}
            </div>
            <h2 className="mb-3 pr-10 text-[24px] font-black leading-tight text-slate-50 md:text-[28px]">{article.title[lang]}</h2>
            <p className="max-w-2xl text-[13.5px] leading-relaxed text-slate-200/90">{article.intro[lang]}</p>
          </header>

          <div className="px-6 pt-6 md:px-8">
            {article.sections.map((s, i) => (
              <ArticleSection key={i} section={s} lang={lang} onOpenDetail={onOpenDetail} t={t} />
            ))}

            <div className="mb-5 rounded-2xl border p-4 text-[13.5px] leading-relaxed text-slate-200"
              style={{ borderColor: `rgba(${a1},0.3)`, background: `rgba(${a1},0.08)` }}>
              {article.outro[lang]}
            </div>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/7 px-6 py-4 md:px-8">
            <div className="text-[11px] text-slate-500">{t.sources} : {article.sources}</div>
            {onDiscuss && (
              <button onClick={() => { close(); onDiscuss(article); }}
                className="rounded-full px-4 py-2 text-[12.5px] font-black text-white shadow-md transition hover:scale-105"
                style={{ background: `linear-gradient(135deg, rgb(${a1}), rgb(${a2}))` }}>
                {t.discuss}
              </button>
            )}
          </footer>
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
