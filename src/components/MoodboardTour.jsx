import { useState } from "react";
import { Modal } from "./Modal.jsx";
import { MOODS } from "../constants/moods.js";
import { GRADIENT_PRIMARY, GRADIENT_TEXT } from "../constants/theme.js";
import { MOODBOARD_TOUR_I18N } from "../constants/moodboardTourI18n.js";

import { markMoodTourDone } from "../utils/moodTour.js";

// ─── Explication du Moodboard — 4 étapes, voir utils/moodTour.js pour « quand ».

const VISUAL = {
  fr: { chips: [["⏱️", "12 ép."], ["🇯🇵", "Japon"], ["📺", "TV"], ["❤️", "Amis"]], done: "✓ Terminé" },
  en: { chips: [["⏱️", "12 ep."], ["🇯🇵", "Japan"], ["📺", "TV"], ["❤️", "Friends"]], done: "✓ Completed" },
};

function StepVisual({ index, lang }) {
  const v = VISUAL[lang] || VISUAL.fr;
  if(index === 0) {
    return (
      <div className="grid grid-cols-4 gap-2">
        {MOODS.map((m, i) => (
          <div key={m.id} className="flex flex-col items-center gap-1 rounded-xl border px-1 py-2"
            style={{ borderColor: `${m.color}${i < 2 ? "aa" : "33"}`, background: `${m.color}${i < 2 ? "26" : "0d"}` }}>
            <span className="text-xl">{m.emoji}</span>
            <span className="text-[10px] font-bold text-slate-300">{m.label}</span>
          </div>
        ))}
      </div>
    );
  }
  if(index === 1) {
    return (
      <div className="flex flex-wrap justify-center gap-2">
        {v.chips.map(([e, l]) => (
          <span key={l} className="rounded-full border border-white/10 bg-white/6 px-3 py-1.5 text-[12px] font-bold text-slate-200">{e} {l}</span>
        ))}
      </div>
    );
  }
  if(index === 2) {
    return (
      <div className="flex items-center justify-center gap-3">
        <span className="rounded-2xl px-5 py-2.5 text-[13px] font-black text-white shadow-lg" style={{ background: GRADIENT_PRIMARY }}>✨</span>
        <span className="text-slate-500">→</span>
        {[92, 87, 81].map(p => (
          <div key={p} className="flex h-16 w-11 items-end justify-center rounded-lg border border-white/10 bg-white/6 pb-1 text-[10px] font-black text-violet-300">{p}%</div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center gap-2 text-[12px] font-bold">
      <span className="rounded-full bg-emerald-400/12 px-3 py-1.5 text-emerald-300">{v.done}</span>
      <span className="rounded-full bg-amber-400/12 px-3 py-1.5 text-amber-300">★ 8/10</span>
      <span className="rounded-full bg-violet-400/15 px-3 py-1.5 text-violet-200">🌿 Chill</span>
    </div>
  );
}

export function MoodboardTour({ username, lang = "fr", onClose }) {
  const t = MOODBOARD_TOUR_I18N[lang] || MOODBOARD_TOUR_I18N.fr;
  const [step, setStep] = useState(0);
  const n = t.steps.length;
  const last = step === n - 1;
  const s = t.steps[step];
  const finish = () => { markMoodTourDone(username); onClose(); };

  return (
    <Modal onClose={finish} maxWidth="max-w-md">
      {close => (
        <div className="p-6">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[10.5px] font-black uppercase tracking-wider text-violet-300">{t.kicker}</span>
            {!last && <button onClick={close} className="text-[11px] font-bold text-slate-500 transition hover:text-slate-300">{t.skip}</button>}
          </div>
          <h2 className={`mb-5 text-[22px] font-black leading-tight ${GRADIENT_TEXT}`}>{t.welcome}</h2>

          <div key={step} className="animate-slide-up">
            <div className="mb-4 rounded-2xl border border-white/7 bg-white/3 p-4">
              <StepVisual index={step} lang={lang} />
            </div>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="text-xl">{s.icon}</span>
              <h3 className="text-[16px] font-black text-slate-50">{s.title}</h3>
            </div>
            <p className="min-h-[72px] text-[13px] leading-relaxed text-slate-400">{s.text}</p>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <div className="flex gap-1.5" aria-label={t.stepOf(step + 1, n)}>
              {t.steps.map((_, i) => (
                <button key={i} onClick={() => setStep(i)} aria-label={t.stepOf(i + 1, n)}
                  className="h-2 rounded-full transition-all"
                  style={{ width: i === step ? 20 : 8, background: i === step ? "rgb(var(--ac-8b5cf6))" : "rgba(var(--fg-rgb),0.18)" }} />
              ))}
            </div>
            <div className="flex gap-2">
              {step > 0 && (
                <button onClick={() => setStep(step - 1)}
                  className="rounded-full px-3.5 py-2 text-[12px] font-bold text-slate-400 transition hover:bg-white/6 hover:text-slate-200">{t.prev}</button>
              )}
              <button onClick={last ? close : () => setStep(step + 1)}
                className="rounded-full px-4 py-2 text-[12.5px] font-black text-white shadow-md transition hover:scale-105"
                style={{ background: GRADIENT_PRIMARY }}>
                {last ? t.done : t.next}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
