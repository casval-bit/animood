import { Component } from "react";
import { reportClientError } from "../utils/errorReporter.js";
import { CRASH_I18N, crashLang } from "../constants/crashI18n.js";
import { overlayProps } from "../utils/desktopWindow.js";

// ─── Page de secours ─────────────────────────────────────────────────────────────────────────────────────────────────
// Sans ça, une erreur pendant l'affichage d'un écran démonte TOUTE l'appli : page blanche, et personne n'en sait rien.
// Chaque erreur est signalée (utils/errorReporter.js) puis remplacée par un message du bon format :
//   variant="page"   : toute la page (racine, main.jsx)                       → Recharger / Retour à l'accueil
//   variant="view"   : un onglet (le reste d'AniMood continue de marcher)     → Réessayer / Recharger
//   variant="modal"  : le contenu d'une fenêtre (Modal, GameModal)            → Fermer / Réessayer
//   variant="silent" : un élément flottant secondaire (carte de survol, bulle de chat) : il disparaît, rien d'autre ne change
// `overlay` (avec variant="modal") : pour une fenêtre qui plante EN ENTIER (sa propre fonction d'affichage, avant même d'avoir posé son cadre) :
//   la page de secours se pose alors dans son propre cadre plein écran. `onClose` : ce que fait « Fermer ».
// `resetKey` : quand il change (ex. on change d'onglet), l'erreur est effacée et on réessaie.
// Hors de tout contexte React : la langue vient de localStorage, les couleurs des variables CSS du thème.

const BTN = {
  minHeight: 40, padding: "0 18px", borderRadius: 12, fontSize: 13, fontWeight: 800, cursor: "pointer",
  border: "1px solid rgba(var(--fg-rgb, 255, 255, 255), 0.14)", background: "rgba(var(--fg-rgb, 255, 255, 255), 0.06)", color: "var(--text-1, #f1f5f9)",
};
const BTN_MAIN = {
  ...BTN, border: 0, color: "#fff",
  background: "linear-gradient(135deg, rgb(var(--ac-7c3aed, 124, 58, 237)), rgb(var(--ac-6366f1, 99, 102, 241)))",
};

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.retry = () => this.setState({ error: null });
  }

  static getDerivedStateFromError(error) { return { error: error ?? new Error("erreur inconnue") }; }

  componentDidCatch(error, info) {
    reportClientError(error, {
      source: this.props.scope || `boundary:${this.props.variant || "page"}`,
      extra: { componentStack: String(info?.componentStack || "").slice(0, 1200) },
    });
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    const { variant = "page", onClose, overlay = false, children } = this.props;
    if (!error) return children;
    if (variant === "silent") return null;

    const t = CRASH_I18N[crashLang()];
    const title = t[`${variant}Title`] || t.pageTitle;
    const text = t[`${variant}Text`] || t.pageText;
    const reload = () => window.location.reload();
    const home = () => window.location.assign("/");

    const actions = variant === "page"
      ? [[t.reload, reload, true], [t.home, home]]
      : variant === "modal"
        ? (onClose ? [[t.close, onClose, true], [t.retry, this.retry]] : [[t.retry, this.retry, true]])
        : [[t.retry, this.retry, true], [t.reload, reload]];

    const frame = variant === "page"
      ? { minHeight: "100vh", background: "var(--page-bg, #0f0a1e)" }
      : variant === "modal" ? { padding: "8px 0" } : { padding: "48px 0" };

    const page = (
      <div role="alert" data-crash={variant} style={{ ...frame, display: "flex", alignItems: "center", justifyContent: "center", padding: variant === "page" ? 24 : frame.padding, color: "var(--text-1, #f1f5f9)" }}>
        <div style={{ maxWidth: 420, textAlign: "center", padding: variant === "page" ? 0 : "20px 24px" }}>
          <div aria-hidden="true" style={{ fontSize: variant === "page" ? 52 : 34, lineHeight: 1, marginBottom: 12 }}>😵</div>
          <h2 style={{ margin: 0, fontSize: variant === "page" ? 20 : 16, fontWeight: 900, letterSpacing: -0.2 }}>{title}</h2>
          <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.6, color: "var(--text-2, #94a3b8)" }}>{text}</p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 20 }}>
            {actions.map(([label, fn, main]) => <button key={label} type="button" onClick={fn} style={main ? BTN_MAIN : BTN}>{label}</button>)}
          </div>
          <details style={{ marginTop: 18, fontSize: 11, color: "var(--text-3, #64748b)", textAlign: "left" }}>
            <summary style={{ cursor: "pointer", textAlign: "center" }}>{t.details}</summary>
            <pre style={{ margin: "8px 0 0", whiteSpace: "pre-wrap", wordBreak: "break-word", userSelect: "text" }}>{String(error?.message || error).slice(0, 400)}</pre>
          </details>
        </div>
      </div>
    );
    if (!(overlay && variant === "modal")) return page;
    return (
      <div {...overlayProps()} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}>
        <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 460, maxHeight: "88vh", overflowY: "auto", borderRadius: 22, border: "1px solid rgba(255,255,255,0.09)", background: "var(--surface-1-strong, #12101f)", boxShadow: "var(--shadow-modal, 0 24px 80px rgba(0,0,0,0.7))" }}>
          {page}
        </div>
      </div>
    );
  }
}
