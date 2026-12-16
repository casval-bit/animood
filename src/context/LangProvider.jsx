import { useState, useEffect } from "react";
import { LangContext } from "./langContextObject.js";
import { resolveLang } from "../constants/lang.js";

const STORAGE_KEY = "animood_lang";

export function LangProvider({ children }) {
  // Choix enregistré dans les Paramètres, sinon l'anglais (resolveLang) ; un stockage bloqué ne doit pas faire planter l'appli
  const [lang, setLang] = useState(() => {
    try { return resolveLang(localStorage.getItem(STORAGE_KEY)); } catch { return resolveLang(null); }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* stockage bloqué */ }
  }, [lang]);

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      {children}
    </LangContext.Provider>
  );
}
