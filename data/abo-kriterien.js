/* Kriterienvergleich Langdock und Microsoft 365 Copilot. Vorlage: Vergleichstabelle von Alexander, Stand 21.12.2026. */
window.LLMWATCHER_ABO_CRITERIA = (() => {
  const S = (label, url) => ({ label, url });
  const sources = {
    lgPricing: S('Langdock: Preise', 'https://langdock.com/de/pricing'),
    lgUsageLimits: S('Langdock: Nutzungslimits', 'https://docs.langdock.com/en/using-langdock/models-and-limits/usage-limits'),
    lgFair: S('Langdock: Fair-Usage-Policy', 'https://docs.langdock.com/de/using-langdock/models-and-limits/fair-usage-policy'),
    lgPlans: S('Langdock: Pläne und Nutzung', 'https://docs.langdock.com/de/admin/manage-usage/plans'),
    lgTips: S('Langdock: Verbrauchstipps', 'https://docs.langdock.com/de/using-langdock/models-and-limits/usage-tips'),
    lgExtra: S('Langdock: Extra-Nutzung', 'https://docs.langdock.com/de/admin/manage-usage/extra-usage'),
    lgBilling: S('Langdock: Abrechnung', 'https://docs.langdock.com/en/admin/billing/pricing'),
    lgTrust: S('Langdock Trust Center', 'https://trust.langdock.com/'),
    msBizPage: S('Microsoft: Copilot Business', 'https://www.microsoft.com/de-at/microsoft-365/copilot/business'),
    msEntPage: S('Microsoft: Copilot Enterprise', 'https://www.microsoft.com/de-at/microsoft-365/copilot/enterprise'),
    msUbbFaq: S('Microsoft: Usage-based Billing, FAQ für Copilot Business', 'https://learn.microsoft.com/en-us/microsoft-365/commerce/usage-based-billing-faq-microsoft-365-copilot-business?view=o365-worldwide'),
    msLicenseUbb: S('Microsoft: Lizenz und nutzungsbasierte Abrechnung', 'https://learn.microsoft.com/en-us/copilot/plan/user-subscription-license-usage-based-billing'),
    msResearcher: S('Microsoft: Researcher und Analyst allgemein verfügbar', 'https://www.microsoft.com/en-us/copilot/blog/2025/06/02/researcher-and-analyst-are-now-generally-available-in-microsoft-365-copilot/'),
    msCreditsGuide: S('Microsoft: Copilot Credits Guide (PDF)', 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/bade/documents/products-and-services/en-us/ai/CopilotCreditsGuide.pdf'),
    msUbbSetup: S('Microsoft: Copilot Credits einrichten', 'https://learn.microsoft.com/en-us/copilot/implement/usage-based-billing-copilot-credits-setup'),
    msCoworkAccess: S('Microsoft: Zugriff auf Cowork', 'https://learn.microsoft.com/en-us/copilot/cowork/cowork-access'),
    msPrivacy: S('Microsoft: Datenschutz Microsoft 365 Copilot', 'https://learn.microsoft.com/de-de/copilot/microsoft-365/microsoft-365-copilot-privacy'),
    msSubproc: S('Microsoft: KI-Subprozessoren', 'https://learn.microsoft.com/de-de/copilot/implement/connect-to-ai-subprocessor'),
  };

  const C = 'ld-core'; const W = 'ld-work'; const B = 'ms-business'; const E = 'ms-enterprise';
  /* Zelle: [Kurzfassung, Volltext, [Quellen]]; eine Zeichenkette "=plan-id" übernimmt die Zelle eines anderen Tarifs. */
  const cells = {
    models: {
      [C]: ['45 Modelle zur Auswahl', 'Große Modellauswahl (45 Modelle). 4 von 45 Modellen ohne EU-Version.'],
      [W]: `=${C}`,
      [B]: ['GPT 5.6 und Sonnet mit Fair Use, Opus mit Limits', 'Einige Modelle sind mit Fair Use enthalten, etwa GPT 5.6 und Sonnet, andere mit Limits, etwa Opus.', ['msUbbFaq', 'msLicenseUbb']],
      [E]: `=${B}`,
    },
    incl: {
      [C]: ['Chat und Agenten mit allen enthaltenen Modellen, solange die Limits reichen', 'Chat und Agenten mit allen enthaltenen Modellen, solange die Limits reichen. These limits also apply to tools such as Document Editor, Company Knowledge, and Deep Research, as well as to messages in builder chats such as the Workflow Builder.', ['lgUsageLimits']],
      [W]: ['Wie Core, plus unbegrenzte Meetings und 10.000 Workflow-Runs', 'Wie Langdock Core, plus unbegrenzte Meetings (Fair Use 60 h/Woche) und 10.000 Workflow-Runs.', ['lgPricing']],
      [B]: ['Kernfunktionen: Chat und Copilot in den Microsoft-365-Apps', 'Your Microsoft 365 Copilot Business license includes core Copilot capabilities, such as chat and Copilot in Microsoft 365 apps.', ['msUbbFaq', 'msLicenseUbb']],
      [E]: `=${B}`,
    },
    limits: {
      [C]: ['Keine Zahl veröffentlicht: Session-Fenster 5 h und Wochenfenster', 'Keine Zahl veröffentlicht. Es gibt zwei Zeitfenster: Session 5 Stunden (beginnt mit der ersten Nachricht, wird nach 5 Stunden zurückgesetzt) und Wöchentlich Montag bis Montag (festes Wochenfenster, wird jeden Montag zurückgesetzt).', ['lgFair']],
      [W]: ['Wie Core; Max-Seat mit 5-fachen Limits', 'Wie Langdock Core. Max-Seat: 5-fache Nutzungslimits von Core oder Work.', ['lgPlans']],
      [B]: ['Chat ohne veröffentlichte Obergrenze, keine 5-h- oder Wochenfenster', 'Chat: keine veröffentlichte Obergrenze und keine 5-h- oder Wochenfenster. Researcher/Analyst: any user with a Microsoft 365 Copilot license can run up to 25 combined queries per month (Stand GA 2025).', ['msResearcher']],
      [E]: `=${B}`,
    },
    measure: {
      [C]: ['Nach Tokens, gewichtet mit dem Modellpreis (Luna 0,1x bis GPT-5.2 Pro 16,6x)', 'Nach Tokens, gewichtet mit dem Modellpreis. Relativer Verbrauch: GPT-6 Luna 0,1x · Sonnet 5.5 2,6x · Opus 5 6,4x · GPT-5.2 Pro 16,6x. Teure Modelle leeren das Wochenbudget also schnell.', ['lgTips']],
      [W]: `=${C}`,
      [B]: ['Chat und Office-Apps ohne Zähler; Cowork, Code, Autopilot über Copilot Credits', 'Chat und Office-Apps: kein Zähler für den Nutzer. Cowork, Code und Autopilot laufen über Copilot Credits (0,01 $ pro Credit bei Pay-as-you-go; Paket mit 25.000 Credits 173,30 €/Monat). Richtwert Cowork: leichte Aufgabe 100–300, mittlere 300–700, schwere 700+ Credits.', ['msCreditsGuide']],
      [E]: ['Wie Business; ab 1.1.2027 Prepaid-Credit-Pläne (P3) nur mit berechtigtem EA', 'Wie Business; ab 1.1.2027 neue Prepaid-Credit-Pläne (P3) nur mit berechtigtem EA.', ['msCreditsGuide']],
    },
    notincl: {
      [C]: ['Langdock Code und Workflow-KI-Nutzung: ab dem ersten Token extra', 'Langdock Code: Die Modellnutzung in Langdock Code ist in keinem Plan enthalten und zählt nicht zu den enthaltenen Nutzungslimits. Sie wird ab dem ersten Token als Extra-Nutzung abgerechnet. Workflows: Workflows AI usage is not included in seat pricing.', ['lgExtra', 'lgBilling']],
      [W]: `=${C}`,
      [B]: ['Cowork, Code, Autopilot, Work-IQ-APIs und weitere autonome Agenten über Credits', 'Current eligible usage-based experiences that use Copilot credits include Copilot Cowork, Code, Autopilot, the Work IQ APIs, and other long-running, autonomous agentic capabilities. Außerdem neue Frontier-Modelle wie Astra und Fable.', ['msUbbFaq']],
      [E]: `=${B}`,
    },
    notify: {
      [C]: ['Verbrauchsanzeige, Warnbanner, Nutzungsseite; Admin sieht 4-Wochen-Historie', '(1) Runde Anzeige neben der Modellauswahl mit Session- und Wochenverbrauch inkl. Reset-Zeit. (2) When you approach or reach a limit in chat, Langdock also shows a dismissible warning banner above the input with a Show usage limits button that opens your usage overview. (3) Unter Einstellungen > Account > Nutzung: Balken und Reset-Timer. (4) Admin sieht pro Nutzer eine 4-Wochen-Historie mit Markierung „≥ 75 %“.', ['lgUsageLimits', 'lgPlans']],
      [W]: `=${C}`,
      [B]: ['Chat: kein Hinweis nötig. Cowork: Warnschwellen und tägliche Admin-Mails', 'Chat: kein Hinweis nötig, da kein veröffentlichtes Limit. Für Limits in der Lizenz kündigt Microsoft an: Users receive in-product notifications as they approach an applicable limit (als „coming soon“). Cowork: Admin legt Warnschwellen fest; Alert emails begin when usage reaches the specified threshold and continue daily until the monthly usage period resets or you adjust the spending policy. Mit Pro-Nutzer-Limit gibt es zusätzlich Warnungen an den Nutzer.', ['msLicenseUbb', 'msUbbSetup']],
      [E]: `=${B}`,
    },
    atlimit: {
      [C]: ['Keine harte Sperre: stiller Wechsel auf das Fallback-Modell (Cloud: GPT-6 Luna)', 'Ohne Extra-Nutzung keine harte Sperre, aber ein Wechsel auf ein schwächeres Modell: Ohne verfügbare Extra-Nutzung wechselt ein Chat nach Erreichen eines Limits auf das Fallback-Modell und bleibt nach dem Zurücksetzen des Limits dabei, bis der Nutzer ein anderes Modell wählt. In der Cloud ist das GPT-6 Luna. Achtung: Der Nutzer arbeitet danach unbemerkt mit dem kleinen Modell weiter. Eine laufende Antwort wird fertig geschrieben. Persönliche API-Keys bekommen einen Fehler statt Fallback. Zusätzlich gilt ein Spam-Schutz von 250 Nachrichten pro 3 Stunden.', ['lgExtra']],
      [W]: `=${C}`,
      [B]: ['Chat wird nicht gesperrt; Cowork stoppt am Ausgabenlimit (leicht verzögert)', 'Chat: wird nicht gesperrt. Cowork: When a user reaches the admin-established spending limit, they will see a message explaining that they have reached the limit and can request more capacity from their administrator. Die Sperre greift leicht verzögert: a user might be able to start one or more tasks after their limit is reached before enforcement takes effect. Ohne Spending Policy gibt es keinen Cowork-Zugang, also auch keine Überraschungskosten.', ['msCoworkAccess', 'msUbbFaq']],
      [E]: `=${B}`,
    },
    control: {
      [C]: ['Extra-Nutzung nur nach Admin-Freigabe, API-Preise, Standardlimit 1.000 €/Monat', 'Extra-Nutzung muss der Admin aktivieren. Sie wird zu API-Preisen abgerechnet. Standard bei Aktivierung: Alle Nutzer können Extra-Nutzung verwenden. Es gilt ein monatliches Workspace-Limit von 1.000 €. Es sind keine Limits pro Nutzer konfiguriert. Nutzer können per Button „Höhere Limits anfragen“ den Admin benachrichtigen. Weitere Option: Upgrade auf Max.', ['lgExtra']],
      [W]: `=${C}`,
      [B]: ['Cost Management im Admin Center: Policies pro Nutzer, Gruppe, Tenant; CSP-Standardlimit 4.000 Credits', 'Steuerung im Microsoft 365 Admin Center unter Copilot > Cost Management mit Policies pro Nutzer, Gruppe oder Tenant. Bei neuen CSP-Käufen von Copilot Business: The default spending policy limits usage to 4,000 Copilot credits per user per month. Das ist eine Obergrenze, kein Guthaben. Usage-based Billing lässt sich auch ganz abschalten; der Chat bleibt dann verfügbar.', ['msUbbFaq']],
      [E]: ['Wie Business, ohne CSP-Standardlimit', 'Wie Business, ohne CSP-Standardlimit.', ['msUbbFaq']],
    },
    workflows: {
      [C]: ['2.500 Runs/Monat; Pakete bis 100.000 Runs, Modellnutzung zu API-Preisen', '2.500 Runs/Monat. Pakete: 40.000 Runs 449 €, 100.000 Runs 999 € pro Workspace/Monat. Modellnutzung zu API-Preisen.', ['lgBilling']],
      [W]: ['10.000 Runs/Monat, sonst wie Core', '10.000 Runs/Monat, sonst wie Langdock Core.', ['lgPricing']],
      [B]: ['Agenten im Chat inklusive; Autopilot über Credits', 'Agenten im Chat inklusive; Autopilot über Credits.'],
      [E]: `=${B}`,
    },
    meetings: {
      [C]: ['10 transkribierte Meetings pro Mitglied/Monat', '10 transkribierte Meetings pro Mitglied/Monat.', ['lgPricing']],
      [W]: ['Unbegrenzt (Fair Use 60 h/Woche)', 'Unbegrenzte Meetings (Fair Use 60 h/Woche).', ['lgPricing']],
      [B]: ['Teams-Recap und Transkripte nativ, Daten bleiben im Tenant', 'Teams-Recap und Transkripte nativ, Daten bleiben im Tenant.'],
      [E]: `=${B}`,
    },
    review: {
      [C]: ['Zero Data Retention bei den Modellanbietern, keine menschliche Prüfung', 'Zero Data Retention mit den Modellanbietern: Prompt-Logging, Speicherung für Missbrauchskontrolle und menschliche Prüfung sind deaktiviert. Prompt-Cache bis 24 h, nie von Menschen geprüft.', ['lgTrust']],
      [W]: `=${C}`,
      [B]: ['Von Missbrauchskontrolle mit menschlicher Prüfung abgemeldet; Subprozessoren unter Microsoft-DPA', 'Die Copilot-Dienste haben sich von Missbrauchskontrolle mit menschlicher Prüfung abgemeldet. Anthropic und OpenAI arbeiten als Microsoft-Subprozessoren unter Microsoft-DPA und Enterprise Data Protection.', ['msPrivacy', 'msSubproc']],
      [E]: `=${B}`,
    },
    exception: {
      [C]: ['Opt-in-Modelle (z. B. Anthropic Fable): bis 30 Tage, standardmäßig aus', 'Opt-in-Modelle (z. B. Anthropic Fable) bis 30 Tage, standardmäßig aus.', ['lgTrust']],
      [W]: `=${C}`,
      [B]: ['Fable 5 und Mythos 5: bis 30 Tage, markierte Inhalte bis 2 Jahre; Microsoft-DPA gilt nicht', '„Anthropic-Modelle mit Datenaufbewahrung“ (Fable 5, Mythos 5): bis 30 Tage, markierte Inhalte bis 2 Jahre, Klassifizierungs-Scores bis 7 Jahre. Hier gilt die Microsoft-DPA nicht. Standardmäßig aus, nur per Admin-Opt-in.', ['msSubproc']],
      [E]: `=${B}`,
    },
    processing: {
      [C]: ['Azure Deutschland; standardmäßig nur EU-Modelle (4 von 45 ohne EU-Version)', 'Azure Deutschland; standardmäßig nur EU-gehostete Modelle; 4 von 45 Modellen ohne EU-Version, globale Modelle nur per Admin-Opt-in.', ['lgTrust']],
      [W]: `=${C}`,
      [B]: ['EU Data Boundary; bei Claude nur Opus 5.5 und Sonnet 5.5; Flex-Routing möglich', 'EU Data Boundary. Bei Claude sind seit 9.12.2026 nur Opus 5.5 und Sonnet 5.5 in der EUDB. Flex-Routing kann bei Lastspitzen außerhalb der EU verarbeiten; der Admin kann es abschalten. OpenAI-Modelle sind in der EUDB.'],
      [E]: `=${B}`,
    },
    chats: {
      [C]: ['Chats bei Langdock (Azure DE); ISO 27001, SOC 2 Type II, DSGVO, DORA-Addendum', 'Chats bei Langdock (Azure DE); ISO 27001:2022, SOC 2 Type II, DSGVO, Addenda für DORA und Berufsgeheimnisträger.', ['lgTrust']],
      [W]: `=${C}`,
      [B]: ['Im eigenen M365-Tenant, Purview-Aufbewahrung und eDiscovery', 'Im eigenen M365-Tenant mit Purview-Aufbewahrung und eDiscovery; DSGVO, ISO 27001, ISO 42001, HIPAA.', ['msPrivacy']],
      [E]: `=${B}`,
    },
    strengths: {
      [C]: ['Große Modellauswahl, günstig ab vielen Nutzern, Verbrauch gut sichtbar', 'Große Modellauswahl (45 Modelle); günstig ab vielen Nutzern; Verbrauch für Nutzer gut sichtbar.'],
      [W]: ['Dazu Governance (in Core nur bis 1.1.2027) und unbegrenzte Meetings', 'Wie Core, dazu Governance (in Core nur bis 1.1.2027) und unbegrenzte Meetings.'],
      [B]: ['Chat ohne Fenster und ohne Modellwechsel; Kosten nur für Cowork, Code, Autopilot; Purview', '(1) Chat und Office-Apps ohne 5-h- oder Wochenfenster und ohne Umschalten auf ein schwächeres Modell. (2) Kosten nur für Cowork, Code und Autopilot, und erst nach Freigabe durch den Admin. (3) Policies pro Gruppe, E-Mail-Warnungen, Abschalten ohne Verlust des Chats. (4) Outlook, Teams, Meetings und Transkripte nativ, keine Kopie bei Dritten. (5) Purview und eDiscovery für alle Chats.'],
      [E]: ['Wie Business, dazu EA-Credit-Pläne für größere Kunden', 'Wie Business, dazu EA-Credit-Pläne für größere Kunden.'],
    },
    tiers: {
      [C]: ['23,20 / 21,20 / 20,00 / 17,60 €', 'Durchschnittspreis pro Nutzer/Monat bei 50 / 100 / 250 / 500 Nutzern (netto, jährliche Zahlung).', ['lgPricing']],
      [W]: ['31,20 / 28,50 / 26,88 / 23,80 €', 'Durchschnittspreis pro Nutzer/Monat bei 50 / 100 / 250 / 500 Nutzern (netto, jährliche Zahlung).', ['lgPricing']],
      [B]: ['Kein Mengenrabatt, höchstens 300 Nutzer', 'Kein Mengenrabatt, höchstens 300 Nutzer.', ['msBizPage']],
      [E]: ['Listenpreis, sonst EA-/CSP-Konditionen', 'Listenpreis, sonst EA-/CSP-Konditionen.', ['msEntPage']],
    },
    power: {
      [C]: ['Core Max 99 €, 5-fache Limits', 'Power-Nutzer-Seat: Core Max 99 € pro Nutzer/Monat mit 5-fachen Limits.', ['lgPlans', 'lgPricing']],
      [W]: ['Work Max 109 €, 5-fache Limits', 'Power-Nutzer-Seat: Work Max 109 € pro Nutzer/Monat mit 5-fachen Limits.', ['lgPlans', 'lgPricing']],
      [B]: ['Kein eigener Seat; Mehrbedarf nur über Copilot Credits', 'Kein eigener Seat, Mehrbedarf nur über Copilot Credits für Cowork, Code und Autopilot.', ['msUbbFaq']],
      [E]: `=${B}`,
    },
  };

  const plans = [
    { id: C, provider: 'langdock', audience: 'Firma', name: 'Langdock Core', price: ['23,20 €', 'Pro Nutzer/Monat netto bei Jahreszahlung · monatliche Zahlung 29 € · Mengenstaffel ab 50 Nutzern', 'lgPricing'], models: [], limits: [] },
    { id: W, provider: 'langdock', audience: 'Firma', name: 'Langdock Work', price: ['31,20 €', 'Pro Nutzer/Monat netto bei Jahreszahlung · monatliche Zahlung 39 € · Mengenstaffel ab 50 Nutzern', 'lgPricing'], models: [], limits: [] },
  ];
  const priceOverride = {
    [B]: ['18,20 €', 'Pro Nutzer/Monat netto bei Jahreszahlung · Aktion 15,60 € für Bestellungen 1.7.–31.12.2026, nur im 1. Jahr · kein Mengenrabatt, höchstens 300 Nutzer', 'msBizPage'],
    [E]: ['26,00 €', 'Pro Nutzer/Monat netto bei Jahreszahlung · monatliche Zahlung ca. 27,30 € laut Sekundärquelle', 'msEntPage'],
  };

  /* Preismodelle für den Kostenrechner: Stützpunkte [Nutzer, Durchschnittspreis], sonst Festpreis. */
  const pricing = {
    [C]: { tiers: [[50, 23.2], [100, 21.2], [250, 20], [500, 17.6]], power: 99 },
    [W]: { tiers: [[50, 31.2], [100, 28.5], [250, 26.88], [500, 23.8]], power: 109 },
    [B]: { flat: 18.2, promo: 15.6, promoNote: 'Aktion für Bestellungen 1.7.–31.12.2026, nur im 1. Jahr', maxUsers: 300 },
    [E]: { flat: 26 },
  };

  const rows = {
    labels: {
      models: 'Modelle im Tarif', incl: 'Was ist inkludiert?', limits: 'Wie viel ist inkludiert?', measure: 'Wie wird der Verbrauch gemessen?', notincl: 'Was ist nicht inkludiert?',
      notify: 'Wie werde ich informiert?', atlimit: 'Was passiert am Limit?', control: 'Mehr Nutzung und Kostenkontrolle', workflows: 'Workflows und Agenten', meetings: 'Meetings',
      review: 'Mitlesen durch den Anbieter', exception: 'Ausnahme: Modelle mit Datenaufbewahrung', processing: 'Datenstandort und EU-Verarbeitung', chats: 'Speicherort der Chats und Nachweise',
      strengths: 'Stärken', tiers: 'Durchschnittspreis bei 50 / 100 / 250 / 500 Nutzern', power: 'Power-Nutzer-Seat',
    },
  };
  return { sources, cells, plans, priceOverride, pricing, rows, provider: { name: 'Langdock', policies: { Firma: {} } }, note: 'Langdock und Microsoft 365 Copilot: Stand der Eingabe 21.12.2026, Angaben mit Quelle, noch nicht erneut gegen die Anbieterseiten geprüft.' };
})();
