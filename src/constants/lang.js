// Langue de l'appli : celle choisie dans les Paramètres, sinon l'ANGLAIS (avant la v.16.01 : le français).
// Ce fichier n'importe rien : il se teste tel quel sous Node (tests/lang.test.mjs).

export const LANGS = ["fr", "en"];
export const DEFAULT_LANG = "en";

/** Langue à utiliser pour une valeur enregistrée : un choix valide est gardé, tout le reste (rien, valeur abîmée) donne la langue par défaut. */
export const resolveLang = (stored) => (LANGS.includes(stored) ? stored : DEFAULT_LANG);
