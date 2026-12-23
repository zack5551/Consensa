import type { Category } from "@/lib/question";

/**
 * Editors' notes on questions already published, by slug: a short card headline and, for questions drafted before
 * Hockey, Travel, Movies & TV, Music and Policy existed (PR 174), the topic they belong in. Applied when the site reads
 * its questions (`withEditorial` in sample-questions.ts), so nothing stored in Supabase is rewritten.
 *
 * Every headline here goes through `headlineProblems` (src/lib/headline.ts) in a unit test, the same gate as a drafted
 * one, and zack's merge is the editor's approval. A headline never changes what the question asks: it keeps the
 * threshold and its direction ("or more"), the place (or a narrower one), the teams and the single game, and the
 * deadline, with the year near year-end (LEX, 2026-12-23). The exact question stays on the question page.
 */
export type EditorialNote = {
  /**
   * The short headline, with the exact question it was written for. It only shows while the question still reads
   * exactly like that: if the question is ever edited, the headline drops off until an editor rewrites it (AEGIS).
   */
  headline?: { en: string; fr: string };
  question?: { en: string; fr: string };
  category?: Category;
  /**
   * A corrected official source and rule, approved by zack. It replaces the stored rule only while that rule still
   * reads exactly like `replaces`, so a later fix in Supabase wins and nothing stored is rewritten.
   */
  resolution?: {
    replaces: { en: string; fr: string };
    rule: { en: string; fr: string };
    source: { name: { en: string; fr: string }; url: string; urlFr?: string };
  };
};

export const editorial: Readonly<Record<string, EditorialNote>> = {
  "atletico-ottawa-beat-monterrey-first-leg-feb-2027": {
    question: { en: "Will Atlético Ottawa beat CF Monterrey in their CONCACAF Champions Cup first leg at TD Place on Feb. 3, 2027?", fr: "L’Atlético Ottawa battra-t-il le CF Monterrey au match aller de la Coupe des champions de la CONCACAF, le 3 février 2027?" },
    headline: { en: "Will Atlético Ottawa beat Monterrey on Feb. 3, 2027?", fr: "Atlético Ottawa battra-t-il Monterrey le 3 février 2027?" },
    resolution: {
      replaces: {
        en: "Resolves YES if Atlético Ottawa defeats CF Monterrey in the first leg of their round-one CONCACAF Champions Cup tie, played at TD Place in Ottawa on Feb. 3, 2027 (Eastern Time), per the official result reported by the Canadian Premier League. A draw or a Monterrey win means NO. If the match is not played on Feb. 3, 2027 (Eastern Time), the question is voided. Otherwise it resolves NO.",
        fr: "Résolue OUI si l’Atlético Ottawa bat le CF Monterrey au match aller de leur affrontement du premier tour de la Coupe des champions de la CONCACAF, disputé à la Place TD d’Ottawa le 3 février 2027 (heure de l’Est), selon le résultat officiel publié par la Première ligue canadienne. Un match nul ou une victoire de Monterrey donne NON. Si le match n’est pas disputé le 3 février 2027 (heure de l’Est), la question est annulée. Sinon, elle est résolue NON.",
      },
      rule: {
        en: "Resolves YES if Atlético Ottawa defeats CF Monterrey in the first leg of their round-one CONCACAF Champions Cup tie, played at TD Place in Ottawa on Feb. 3, 2027 (Eastern Time), per the official result published by CONCACAF. A draw or a Monterrey win means NO. If the match is not played on Feb. 3, 2027 (Eastern Time), the question is voided. Otherwise it resolves NO.",
        fr: "Résolue OUI si l’Atlético Ottawa bat le CF Monterrey au match aller de leur affrontement du premier tour de la Coupe des champions de la CONCACAF, disputé à la Place TD d’Ottawa le 3 février 2027 (heure de l’Est), selon le résultat officiel publié par la CONCACAF. Un match nul ou une victoire de Monterrey donne NON. Si le match n’est pas disputé le 3 février 2027 (heure de l’Est), la question est annulée. Sinon, elle est résolue NON.",
      },
      source: { name: { en: "CONCACAF (official match results)", fr: "CONCACAF (résultats officiels)" }, url: "https://www.concacaf.com/competitions/champions-cup" },
    },
  },
  "flames-beat-stars-dec-23-2026": {
    question: { en: "Will the Calgary Flames beat the Dallas Stars in Dallas on Dec. 23, 2026, in their last game before the holiday break?", fr: "Les Flames de Calgary battront-ils les Stars à Dallas le 23 décembre 2026, à leur dernier match avant la pause des Fêtes?" },
    headline: { en: "Will the Flames beat the Stars in Dallas on Dec. 23?", fr: "Les Flames battront-ils les Stars à Dallas le 23 décembre?" },
    category: "hockey",
  },
  "montreal-yul-snow-20cm-jan-1-15-2027": {
    question: { en: "Will Montréal-Trudeau airport record 20 cm of snow or more from Jan. 1 to Jan. 15, 2027, after a slow start to winter?", fr: "L’aéroport Montréal-Trudeau recevra-t-il 20 cm de neige ou plus du 1er au 15 janvier 2027, après un début d’hiver peu enneigé?" },
    headline: { en: "Will Montréal get 20 cm of snow or more, Jan. 1–15, 2027?", fr: "20 cm de neige ou plus à Montréal du 1er au 15 janvier 2027?" },
  },
  "zelda-movie-opening-100m-2027": {
    question: { en: "Will The Legend of Zelda earn more than US$100 million in the U.S. and Canada on its March 26–28, 2027 opening weekend?", fr: "The Legend of Zelda amassera-t-il plus de 100 M$ US au Canada et aux États-Unis du 26 au 28 mars 2027, sa première fin de semaine?" },
    headline: { en: "Will Zelda open above US$100 million in the U.S. and Canada?", fr: "Zelda : plus de 100 M$ US au Canada et aux États-Unis à sa sortie?" },
    category: "movies-tv",
  },
  "montreal-yul-high-5c-jan-1-15-2027": {
    question: { en: "Will Montréal-Trudeau airport record a high of 5 °C or warmer on any day from Jan. 1 to Jan. 15, 2027?", fr: "L’aéroport Montréal-Trudeau enregistrera-t-il une maximale de 5 °C ou plus entre le 1er et le 15 janvier 2027?" },
    headline: { en: "Will Montréal hit 5 °C or warmer, Jan. 1–15, 2027?", fr: "Montréal atteindra-t-il 5 °C ou plus du 1er au 15 janvier 2027?" },
  },
  "cuba-travel-advisory-change-jan-2027": {
    question: { en: "Will Canada change the overall risk level of its Cuba travel advisory between Dec. 23, 2026 and Jan. 31, 2027?", fr: "Le Canada modifiera-t-il le niveau de risque global de son avis aux voyageurs pour Cuba entre le 23 décembre 2026 et le 31 janvier 2027?" },
    headline: { en: "Will Canada change its Cuba risk level by Jan. 31, 2027?", fr: "Le Canada modifiera-t-il le risque pour Cuba d’ici le 31 janvier 2027?" },
    category: "travel",
  },
  "vancouver-airport-snow-5cm-dec-24-31-2026": {
    question: { en: "Will Vancouver International Airport record 5 cm of snow or more from Dec. 24 to Dec. 31, 2026?", fr: "L’aéroport international de Vancouver recevra-t-il 5 cm de neige ou plus du 24 au 31 décembre 2026?" },
    headline: { en: "Will Vancouver get 5 cm of snow or more, Dec. 24–31?", fr: "5 cm de neige ou plus à Vancouver du 24 au 31 décembre?" },
  },
  "prof-sci-tech-employment-dec-2026": {
    question: { en: "Will Canada's professional, scientific and technical services employment rise from November to December 2026?", fr: "L’emploi dans les services professionnels, scientifiques et techniques au Canada augmentera-t-il de novembre à décembre 2026?" },
    headline: { en: "Will professional services jobs rise in December 2026?", fr: "L’emploi en services professionnels augmentera-t-il en décembre 2026?" },
  },
  "fc-supra-cpl-playoffs-2027": {
    question: { en: "Will FC Supra du Québec, now moving to Montréal, qualify for the 2027 Canadian Premier League playoffs?", fr: "Le FC Supra du Québec, qui déménage à Montréal, se qualifiera-t-il pour les séries de la Première ligue canadienne en 2027?" },
    headline: { en: "Will FC Supra du Québec make the 2027 playoffs?", fr: "Le FC Supra du Québec sera-t-il des séries en 2027?" },
  },
  "canada-eurovision-artist-named-feb-2027": {
    question: { en: "Will Canada name its artist for Eurovision 2027, its first time in the contest, by Feb. 28, 2027?", fr: "Le Canada aura-t-il dévoilé son artiste pour l’Eurovision 2027, sa toute première participation, d’ici le 28 février 2027?" },
    headline: { en: "Will Canada name its Eurovision artist by Feb. 28, 2027?", fr: "Eurovision : le Canada aura-t-il son artiste d’ici le 28 février 2027?" },
    category: "music",
  },
  "health-care-employment-dec-2026": {
    question: { en: "Will employment in Canada's health care and social assistance sector rise from November to December 2026?", fr: "L’emploi dans les soins de santé et l’assistance sociale au Canada augmentera-t-il de novembre à décembre 2026?" },
    headline: { en: "Will health and social assistance jobs rise in December?", fr: "L’emploi en santé et assistance sociale montera-t-il en décembre?" },
  },
  "churchill-falls-definitive-agreements-mar-2027": {
    question: { en: "Will Hydro-Québec and N.L. Hydro sign the final Churchill Falls agreements by March 31, 2027?", fr: "Hydro-Québec et Hydro T.-N.-L. signeront-elles les ententes définitives sur Churchill Falls d’ici le 31 mars 2027?" },
    headline: { en: "Will final Churchill Falls deals be signed by Mar. 31, 2027?", fr: "Ententes finales sur Churchill Falls signées d’ici le 31 mars 2027?" },
  },
  "energy-exports-dec-2026": {
    question: { en: "Will Canada's exports of energy products rise from November to December 2026, per Statistics Canada?", fr: "Les exportations de produits énergétiques du Canada augmenteront-elles de novembre à décembre 2026, selon Statistique Canada?" },
    headline: { en: "Will Canada’s energy exports rise in December 2026?", fr: "Exportations d’énergie du Canada en hausse en décembre 2026?" },
  },
  "sisson-mine-national-interest-mar-2027": {
    question: { en: "Will Ottawa designate New Brunswick's Sisson tungsten mine a project of national interest by March 31, 2027?", fr: "Ottawa désignera-t-il la mine de tungstène Sisson, au Nouveau-Brunswick, projet d’intérêt national d’ici le 31 mars 2027?" },
    headline: { en: "Sisson mine: a national-interest project by Mar. 31, 2027?", fr: "La mine Sisson sera-t-elle d’intérêt national d’ici le 31 mars 2027?" },
  },
  "kinji00-juno-nomination-2027": {
    question: { en: "Will Gatineau rapper Kinji00 receive a nomination in any category for the 2027 Juno Awards?", fr: "Le rappeur gatinois Kinji00 sera-t-il en lice pour un prix Juno 2027, toutes catégories confondues?" },
    headline: { en: "Will Kinji00 get a 2027 Juno nomination?", fr: "Kinji00 sera-t-il en lice aux prix Juno 2027?" },
    category: "music",
  },
  "julianne-moore-oscar-nomination-the-debut-2027": {
    question: { en: "Will Julianne Moore get an Oscar nomination for The Debut when nominations are announced by Jan. 31, 2027?", fr: "Julianne Moore obtiendra-t-elle une nomination aux Oscars pour The Debut, d’ici le 31 janvier 2027?" },
    headline: { en: "Will Julianne Moore get a 2027 Oscar nod for The Debut?", fr: "Julianne Moore sera-t-elle nommée aux Oscars 2027 pour The Debut?" },
    category: "movies-tv",
  },
  "nb-unemployment-dec-2026": {
    question: { en: "Will New Brunswick's unemployment rate for December 2026 be lower than November's, per Statistics Canada?", fr: "Le taux de chômage du Nouveau-Brunswick pour décembre 2026 sera-t-il inférieur à celui de novembre, selon Statistique Canada?" },
    headline: { en: "Will New Brunswick’s jobless rate fall in December 2026?", fr: "Le chômage baissera-t-il au Nouveau-Brunswick en décembre 2026?" },
  },
  "ottawa-low-minus20-jan-1-15-2027": {
    question: { en: "Will Ottawa airport record a low of −20 °C or colder on any day from Jan. 1 to Jan. 15, 2027?", fr: "L’aéroport d’Ottawa enregistrera-t-il une minimale de −20 °C ou moins entre le 1er et le 15 janvier 2027?" },
    headline: { en: "Will Ottawa hit −20 °C or colder, Jan. 1–15, 2027?", fr: "Ottawa descendra-t-il à −20 °C ou moins du 1er au 15 janvier 2027?" },
  },
  "public-admin-employment-dec-2026": {
    question: { en: "Will employment in Canada's public administration sector fall from November to December 2026, per Statistics Canada?", fr: "L’emploi dans les administrations publiques au Canada reculera-t-il de novembre à décembre 2026, selon Statistique Canada?" },
    headline: { en: "Will public administration jobs fall in December 2026?", fr: "Emploi dans les administrations publiques : recul en décembre 2026?" },
  },
  "fed-hold-jan-2027": {
    question: { en: "Will the U.S. Federal Reserve leave its key interest rate unchanged at its January 2027 meeting?", fr: "La Réserve fédérale américaine laissera-t-elle son taux directeur inchangé à sa réunion de janvier 2027?" },
    headline: { en: "Will the U.S. Federal Reserve hold its rate in January 2027?", fr: "La Réserve fédérale maintiendra-t-elle son taux en janvier 2027?" },
  },
  "quebec-law-end-clock-changes-mar-2027": {
    question: { en: "Will Quebec adopt a law ending seasonal clock changes by March 13, 2027, before clocks next spring forward?", fr: "Le Québec adoptera-t-il une loi mettant fin au changement d’heure saisonnier d’ici le 13 mars 2027?" },
    headline: { en: "Will Quebec end clock changes by law by Mar. 13, 2027?", fr: "Le Québec abolira-t-il le changement d’heure d’ici le 13 mars 2027?" },
    category: "policy",
  },
  "nasa-warmest-year-on-record-2026": {
    question: { en: "Will NASA rank 2026 as Earth's warmest year on record in its annual global temperature analysis in January 2027?", fr: "La NASA classera-t-elle 2026 comme l’année la plus chaude jamais enregistrée sur Terre, dans son bilan de janvier 2027?" },
    headline: { en: "Will NASA rank 2026 as Earth’s warmest year on record?", fr: "La NASA classera-t-elle 2026 comme l’année la plus chaude sur Terre?" },
  },
  "indigenous-loan-guarantee-new-jan-2027": {
    question: { en: "Will Ottawa announce a new guarantee under its Indigenous Loan Guarantee Program by Jan. 31, 2027?", fr: "Ottawa annoncera-t-il une nouvelle garantie du Programme de garantie de prêts pour les Autochtones d’ici le 31 janvier 2027?" },
    headline: { en: "Ottawa: a new Indigenous loan guarantee by Jan. 31, 2027?", fr: "Nouvelle garantie de prêt autochtone d’ici le 31 janvier 2027?" },
    category: "policy",
  },
  "ontario-ebike-licence-rules-in-force-mar-2027": {
    category: "policy",
  },
  "federal-vehicle-ghg-rules-pause-dec-2026": {
    category: "policy",
  },
  "blue-jays-postseason-2027": {
    question: { en: "Will the Toronto Blue Jays qualify for the 2027 MLB postseason, after signing Japanese starter Kaima Taira?", fr: "Les Blue Jays de Toronto se qualifieront-ils pour les séries du baseball majeur en 2027, après l’embauche de Kaima Taira?" },
    headline: { en: "Will the Blue Jays make the 2027 MLB postseason?", fr: "Les Blue Jays seront-ils des séries en 2027?" },
  },
  "merchandise-trade-deficit-nov-2026": {
    question: { en: "Will Statistics Canada report a merchandise trade deficit (balance below $0) for Canada for November 2026?", fr: "Statistique Canada déclarera-t-elle un déficit commercial de marchandises (solde sous 0 $) pour novembre 2026?" },
    headline: { en: "Will Canada have a merchandise trade deficit for Nov. 2026?", fr: "Le Canada affichera-t-il un déficit commercial en novembre 2026?" },
  },
  "usd-cad-dec-2026": {
    question: { en: "Will the Bank of Canada's U.S. dollar rate for Dec. 31 be under 1.37 Canadian dollars?", fr: "Le taux de change du dollar américain de la Banque du Canada pour le 31 décembre sera-t-il inférieur à 1,37 dollar canadien?" },
    headline: { en: "Will the U.S. dollar be under $1.37 Canadian on Dec. 31?", fr: "Le dollar américain sera-t-il sous 1,37 dollar canadien le 31 décembre?" },
  },
};
