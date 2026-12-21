(() => {
  'use strict';
  const checkedAt = '2026-12-21';
  const sources = {};
  const providers = {};
  const plans = [];
  function addProvider(id, name, references, policies, entries) {
    providers[id] = { name, policies };
    for (const [key, [label, url]] of Object.entries(references)) sources[key] = { label, url };
    for (const entry of entries) plans.push({ ...entry, provider: id });
  }

  const openaiPrivate = {
    training: ['In Einstellungen → Datenkontrollen „Das Modell für alle verbessern“ ausschalten. Das stoppt reguläres Training mit neuen Chats. Bei freiwilligem Feedback kann der zugehörige Chat trotzdem verwendet werden.', 'oControls', 'oTraining'],
    access: ['Berechtigte Personen können bei Missbrauch, Sicherheitsfällen, Support oder rechtlichen Fragen auf Inhalte zugreifen. Das Trainings-Opt-out verhindert diesen Zugriff nicht.', 'oConsumer'],
    retention: ['Temporäre Chats werden grundsätzlich innerhalb von 30 Tagen gelöscht; gesetzliche oder sicherheitsbezogene Ausnahmen sind möglich.', 'oControls'],
    eu: ['Keine EU-only-Zusage für Privattarife. OpenAI beschreibt Speicherung in den USA und weiteren Ländern.', 'oConsumer'],
    enterprise: ['Private Datenkontrollen statt zentraler Workspace-Verwaltung oder Enterprise-Datenregion.', 'oControls', 'oEnterpriseEu'],
  };
  const openaiBusiness = {
    training: ['Geschäftsinhalte werden standardmäßig nicht fürs Modelltraining verwendet.', 'oBusinessPrivacy'],
    access: ['Autorisierte Personen und spezialisierte Dienstleister können im begrenzten Umfang Zugriff haben, etwa für Support oder Missbrauchsprüfungen.', 'oBusinessPrivacy'],
    retention: ['Workspace-Regeln und Löschung getrennt von temporären US-Kopien prüfen. Individuell konfigurierbare Aufbewahrung ist für Enterprise dokumentiert.', 'oBusinessPrivacy', 'oBusinessEu', 'oEnterprise'],
    eu: ['Regionale Speicherung für neue Workspaces nur, wo beim Kauf angeboten; keine regionale Inferenz. Temporäre US-Kopien von Prompts und Antworten sowie US-Missbrauchslogs. Auswahl für AT/DE nicht bestätigt.', 'oBusinessEu'],
    enterprise: ['Geschäftsvertrag und Workspace-Verwaltung vorhanden, aber nicht mit der Enterprise-Inferenz oder den Enterprise-Compliance-Kontrollen gleichzusetzen.', 'oBusiness', 'oEnterpriseEu'],
  };
  const openaiPaid = ['GPT‑6.2 Sol bzw. GPT‑6.3 Astra je nach Tarif, Modus und Freischaltung; die Modellwahl wird separat dokumentiert.', 'oModels'];
  const openaiWeekly = 'Fortgeschrittene ChatGPT-/Codex-Nutzung mit Wochenlimit; je nach Stufe kommen weitere Grenzen hinzu. Instant-Text zählt nicht gegen dieses gemeinsame Limit.';
  addProvider('openai', 'OpenAI / ChatGPT', {
    oPrice: ['ChatGPT-Preise DE', 'https://chatgpt.com/de-DE/pricing/'],
    oGo: ['Free/Go-Funktionen', 'https://help.openai.com/en/articles/11989085-what-is-chatgpt-go'],
    oPro: ['Pro-Stufen & Preise', 'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers'],
    oQuotas: ['ChatGPT-/Codex-Limits', 'https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits'],
    oApi: ['Berechtigte API-Guthaben', 'https://developers.openai.com/api/docs/guides/chatgpt-api-credits'],
    oOverage: ['Separate Produktcredits', 'https://help.openai.com/en/articles/12642688-chatgpt-rate-card-for-plus-pro-and-business'],
    oModels: ['Modellwahl', 'https://help.openai.com/en/articles/20001354-choosing-a-model-in-chatgpt'],
    oControls: ['Datenkontrollen', 'https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt'],
    oTraining: ['Training & Feedback', 'https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance'],
    oConsumer: ['Umgang mit Privatdaten', 'https://help.openai.com/en/articles/7039943-how-openai-handles-data-in-consumer-services'],
    oBusiness: ['Business-Stufen & Sitzpreise', 'https://help.openai.com/de-de/articles/8792828-chatgpt-business-overview'],
    oBusinessPrivacy: ['Datenschutz für Firmen', 'https://openai.com/enterprise-privacy/'],
    oBusinessEu: ['Speicherung in Business', 'https://help.openai.com/en/articles/20001418-where-your-chatgpt-business-content-is-stored'],
    oEnterpriseEu: ['Enterprise: Speicherung & Inferenz', 'https://help.openai.com/en/articles/9903489-data-residency-and-inference-residency-for-chatgpt'],
    oEnterprise: ['Enterprise: Vertrag & Funktionen', 'https://help.openai.com/en/articles/8265053-what-is-chatgpt-enterprise'],
    oEntModels: ['Enterprise-Modelle & Limits', 'https://help.openai.com/en/articles/11165333-chatgpt-enterprise-and-edu-models-and-limits'],
    oSales: ['Enterprise-Angebot', 'https://chatgpt.com/business/enterprise/'],
  }, { Privat: openaiPrivate, Firma: openaiBusiness }, [
    ...[
      ['free', 'Free', '0', 'Text-Alltagsnutzung unter Schutzgrenzen; Werkzeuge und erweiterte Funktionen begrenzt.'],
      ['go', 'Go', '7,99', 'Text-Alltagsnutzung unter Schutzgrenzen; höhere Tool-Limits als Free, kein fester Nachrichtenanspruch.'],
    ].map(([id, name, value, limit]) => ({
      id: `openai-${id}`, name: `ChatGPT ${name}`, audience: 'Privat',
      price: [`${value} €`, id === 'free' ? 'Kostenlos · Web-Angebot DE' : 'Pro Monat · Web-Angebot DE · AT-Endpreis und Steuer nicht verifiziert', 'oPrice'],
      limits: [limit, 'oGo'], models: ['GPT‑6 Luna als Standardmodell.', 'oModels'],
    })),
    {
      id: 'openai-plus', name: 'ChatGPT Plus', audience: 'Privat',
      price: ['23 €', 'Pro Monat · Web-Angebot DE · AT-Endpreis und Steuer nicht verifiziert', 'oPrice'],
      limits: ['Gemeinsame Fünf-Stunden- und Wochenlimits für fortgeschrittene ChatGPT-/Codex-Nutzung im laufenden Rollout; kein fixer Nachrichtenwert. Separate Produktcredits möglich.', 'oQuotas', 'oOverage'],
      models: openaiPaid,
    },
    ...[
      ['100', '103'], ['200', '229'], ['500', '510'],
    ].map(([tier, value]) => ({
      id: `openai-pro-${tier}`, name: `ChatGPT Pro ${tier}`, audience: 'Privat',
      price: [`${value} €`, 'Pro Monat · öffentlicher EUR-Stufenpreis · AT-Endpreis und Steuer nicht verifiziert', 'oPro', 'oPrice'],
      limits: [`${openaiWeekly} Separat ${tier} USD an einlösbarem monatlichem API-Guthaben; erhöht nicht das Chatlimit.`, 'oQuotas', 'oApi'],
      models: ['GPT‑6.2 Sol und GPT‑6.3 Astra je nach Modus; höchste Pro-Denkstufe mit Astra.', 'oModels', 'oPro'],
    })),
    ...[
      ['standard', 'Standard', 20, 25], ['premium', 'Premium', 100, 125],
    ].map(([id, name, yearly, monthly]) => ({
      id: `openai-business-${id}`, name: `ChatGPT Business ${name}`, audience: 'Firma',
      price: [`${yearly} US$`, `Pro Sitz/Monat bei Jahresabrechnung · monatlich ${monthly} US$ · ab einem bezahlten Sitz · kein AT/DE-Endpreis`, 'oBusiness'],
      limits: [`${id === 'standard' ? 'Fünf-Stunden- und Wochenlimits' : 'Wochenlimit'} für fortgeschrittene Nutzung im ChatGPT-/Codex-Rollout. Separates einlösbares API-Guthaben von ${yearly} USD pro Sitz und Monat; Workspace-Deckel 500 USD/Monat bzw. 6.000 USD/Jahr bei Jahresabrechnung.`, 'oQuotas', 'oApi'],
      models: openaiPaid,
    })),
    {
      id: 'openai-enterprise', name: 'ChatGPT Enterprise', audience: 'Firma',
      price: [null, 'Auf Anfrage · Vertrag und Abrechnungsmodell maßgeblich', 'oSales', 'oEnterprise'],
      limits: ['Vertragliche Limits; je nach Vertrag Workspace-Credits oder tokenbasierte Abrechnung. Modell- und Werkzeuglimits unterscheiden sich.', 'oEnterprise', 'oEntModels'],
      models: ['Modellauswahl abhängig von Rolle, Workspace-Einstellungen und Rollout.', 'oEntModels'],
      policies: {
        ...openaiBusiness,
        access: ['Begrenzter autorisierter Zugriff nach Anbieterregeln; berechtigte Unternehmensrollen können die Compliance-Funktionen nutzen.', 'oBusinessPrivacy', 'oEnterprise'],
        retention: ['Konfigurierbare Aufbewahrung nach Vertrags- und Workspace-Regeln.', 'oEnterprise', 'oBusinessPrivacy'],
        eu: ['Für berechtigte Direktkunden: Speicherung im EWR plus Schweiz und separat aktivierbare GPU-Inferenz dort. CPU-Verarbeitung, Authentifizierung, Routing, Analysen und externe Integrationen können außerhalb liegen. AWS-Marketplace-Inferenzresidenz nur USA.', 'oEnterpriseEu'],
        enterprise: ['SSO, SCIM, Domainprüfung, Aufbewahrung, Compliance API und Admin-Regeln für Agenten und Verbindungen. Geltungsbereich der Datenregion vertraglich klären.', 'oEnterprise', 'oEnterpriseEu'],
      },
    },
  ]);

  const claudePrivate = {
    training: ['In Einstellungen → Datenschutz „Help Improve our AI models“ ausschalten. Bereits gestartete oder abgeschlossene Trainingsläufe werden nicht rückgängig gemacht. Feedback oder für die Sicherheit markierte Inhalte können gesondert verwendet werden.', 'aOptOut', 'aTraining'],
    access: ['Menschliche Sicherheitsprüfung ist möglich. Ein allgemeines Versprechen, wonach Mitarbeiter nie auf private Chats zugreifen, ist nicht belegt.', 'aTraining', 'aPrivacy'],
    retention: [null, 'aPrivacy'],
    eu: ['Keine EU-only-Zusage für direkte Privat-Abos. Die Datenschutzerklärung beschreibt Übermittlungen in die USA oder andere Drittstaaten.', 'aPrivacy'],
    enterprise: ['Keine Team-/Enterprise-Adminfunktionen oder vertragliche EU-Region im Privattarif.', 'aPrice', 'aEnterprise'],
  };
  const claudeBusiness = {
    training: ['Team-/Enterprise-Eingaben und -Ausgaben werden nicht standardmäßig für Modelltraining verwendet. Explizites Feedback und Opt-in getrennt prüfen.', 'aCommercial'],
    access: ['Eine begrenzte, protokollierte Prüfung markierter Inhalte ist für bestimmte Modelle unter dokumentierten früheren Zero-Retention-Regelungen möglich. Das ist keine allgemeine Zugriffszusage für sämtliche Chats.', 'aCovered', 'aCommercial'],
    retention: [null, 'aTeam'],
    eu: ['Für das direkte Claude-Abo sind weder EU-only-Speicherung noch EU-only-Inferenz öffentlich belegt. Anthropic dokumentiert optional US-only-Inferenz für das nutzungsbasierte Enterprise-Angebot.', 'aRegion', 'aEnterprise'],
    enterprise: ['Für Team sind SSO, Domainprüfung, automatische Bereitstellung bei erster Anmeldung, Rollen und Ausgabensteuerung dokumentiert.', 'aTeam'],
  };
  const claudePaid = ['Je nach Tarif und Kontingent: Claude Fable 5.2, Opus 5.5, Sonnet 5.5 und Haiku 5.5. Ein Kontextfenster von 1 Mio. Tokens ist kein Nutzungsguthaben.', 'aContext', 'aPrice'];
  addProvider('anthropic', 'Anthropic / Claude', {
    aPrice: ['Claude-Preise (DE-Seite, USD)', 'https://claude.com/de/pricing'],
    aPro: ['Claude Pro & Steuerhinweis', 'https://support.claude.com/en/articles/8325606-what-is-the-pro-plan'],
    aMax: ['Claude Max', 'https://support.claude.com/en/articles/11049741-what-is-the-max-plan'],
    aUltra: ['Claude Ultra', 'https://support.claude.com/en/articles/17728952-what-is-the-ultra-plan'],
    aTeam: ['Claude Team: Sitze, Quoten und Preise', 'https://support.claude.com/en/articles/9266767-what-is-the-team-plan'],
    aEnterprise: ['Claude Enterprise: Vertrag und Nutzung', 'https://support.claude.com/en/articles/9797531-what-is-the-enterprise-plan'],
    aApi: ['Einlösbare API-Guthaben', 'https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans'],
    aOverage: ['Zusatzverbrauch & Fable-Limit', 'https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans'],
    aContext: ['Claude-Modelle & Kontext', 'https://support.claude.com/en/articles/8606394-how-large-is-the-context-window-on-paid-claude-plans'],
    aOptOut: ['Training ausschalten', 'https://privacy.claude.com/en/articles/12109829-how-do-i-change-my-model-improvement-privacy-settings'],
    aTraining: ['Training, Feedback und Sicherheit', 'https://privacy.claude.com/en/articles/10023580-is-my-data-used-for-model-training'],
    aPrivacy: ['Datenschutz & Datentransfers', 'https://www.anthropic.com/legal/privacy#5-data-transfers'],
    aCommercial: ['Training bei Geschäftskonten', 'https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training'],
    aCovered: ['Aufbewahrung ausgewählter Modelle', 'https://privacy.claude.com/en/articles/15425996-data-retention-practices-for-covered-models'],
    aRegion: ['Option für US-only-Inferenz', 'https://support.claude.com/en/articles/15422948-enable-us-only-inference-for-your-organization'],
  }, { Privat: claudePrivate, Firma: claudeBusiness }, [
    {
      id: 'claude-free', name: 'Claude Free', audience: 'Privat',
      price: ['0 US$', 'Kostenlos · Web-Angebot', 'aPrice'],
      limits: ['Begrenzte Nutzung, kein fixer Nachrichtenwert und kein eingeschlossenes API-Guthaben.', 'aPrice', 'aApi'],
      models: [null, 'aPrice'],
    },
    {
      id: 'claude-pro', name: 'Claude Pro', audience: 'Privat',
      price: ['20 US$', 'Pro Monat oder 200 US$ im Voraus pro Jahr · AT/DE-Endpreis und Steuer im Checkout prüfen', 'aPrice', 'aPro'],
      limits: ['Mindestens 5× Free pro Fünf-Stunden-Sitzung, kein fixer Nachrichtenwert. Kein separates API-Guthaben.', 'aPrice', 'aApi'],
      models: ['Claude-Modelle abhängig vom Tarif; Fable 5.2 auf Pro über bezahlte Nutzungscredits.', 'aPrice', 'aContext'],
    },
    ...[
      ['max', 'Max', 100, '5× Pro je fünf Stunden und pro Woche.', 'aMax'],
      ['ultra', 'Ultra', 200, '10× Pro pro Woche; für verifizierte Konten kein Fünf-Stunden-Limit.', 'aUltra'],
    ].map(([id, name, rate, limit, ref]) => ({
      id: `claude-${id}`, name: `Claude ${name}`, audience: 'Privat',
      price: [`${rate} US$`, 'Pro Monat · AT/DE-Endpreis und Steuer im Checkout prüfen', 'aPrice', ref],
      limits: [`${limit} Separates Wochenlimit für Fable. ${rate} USD einlösbares API-Guthaben pro Monat; Zusatzverbrauch im Abo wird getrennt nach Nutzung berechnet.`, ref, 'aApi', 'aOverage'],
      models: claudePaid,
    })),
    ...[
      ['standard', 'Standard', 20, 25, '1,25×'], ['premium', 'Premium', 100, 125, '6,25×'],
    ].map(([id, name, annually, monthly, multiplier]) => ({
      id: `claude-team-${id}`, name: `Claude Team ${name}`, audience: 'Firma',
      price: [`${annually} US$`, `Pro Sitz/Monat bei Jahresabrechnung · monatlich ${monthly} US$ · mind. zwei Sitze · US-Liste ohne Steuer`, 'aTeam'],
      limits: [`${multiplier} Pro pro Sitzung plus Wochenlimits. Separat ${annually} USD einlösbares API-Guthaben pro Sitz und Monat; bis 500 USD pro Organisation und Monat.`, 'aTeam', 'aApi'],
      models: claudePaid,
    })),
    {
      id: 'claude-enterprise', name: 'Claude Enterprise', audience: 'Firma',
      price: [null, 'USD · jährliche Sitzgebühr plus Nutzung zum API-Tarif · ab 20 Sitzen im Selbstkauf, ab 50 über Vertrieb', 'aEnterprise'],
      limits: ['Im aktuellen nutzungsbasierten Tarif sind keine Tokens inklusive. Verbrauch zu API-Preisen; Budgets und Limits vertraglich bzw. administrativ prüfen.', 'aEnterprise'],
      models: claudePaid,
      policies: {
        ...claudeBusiness,
        retention: ['Konfigurierbare Aufbewahrung im Enterprise-Workspace; nicht mit einer pauschalen Zero-Retention-Zusage gleichsetzen.', 'aEnterprise', 'aCovered'],
        enterprise: ['SCIM, Audit-Logs, eigene Aufbewahrungsregeln, Compliance und Analytics APIs sowie kundenseitig verwaltete Verschlüsselungsschlüssel. EU-Hosting gesondert vertraglich prüfen.', 'aEnterprise', 'aRegion'],
      },
    },
  ]);

  const microsoftPrivate = {
    training: ['Prompts, Antworten und Dateiinhalte in Copilot für private Microsoft-365-Apps werden nicht zum Training von Foundation-Modellen verwendet. Das ist keine pauschale Zusage für den separaten Consumer-Copilot. In den M365-Apps lässt sich Copilot über die verbundenen Erfahrungen deaktivieren; das schaltet auch andere Funktionen ab.', 'mHomePrivacy'],
    access: ['Freiwilliges Feedback kann Inhaltsbeispiele enthalten, die für dafür zugelassene Personen zur Prüfung sichtbar werden.', 'mFeedback'],
    retention: [null, 'mHomePrivacy'],
    eu: ['Keine öffentliche EU-Data-Boundary-Zusage für den Privattarif belegt. Geschäftliche Mandantenzusagen gelten nicht für das private Abo.', 'mHomePrivacy', 'mStorage'],
    enterprise: ['Privates Abo ohne die hier beschriebenen geschäftlichen Mandanten- und Purview-Kontrollen.', 'mHomePrivacy', 'mEdp'],
  };
  const microsoftBusiness = {
    training: ['Prompts, Antworten und per Microsoft Graph abgerufene Daten werden nicht für das Training von Foundation-Modellen verwendet.', 'mWorkPrivacy'],
    access: ['Kein reguläres menschliches Azure-OpenAI-Missbrauchsreview für Copilot; seltener kontrollierter betrieblicher Zugriff möglich. Berechtigte Firmenrollen können gespeicherte Interaktionen über Purview einsehen.', 'mWorkPrivacy', 'mTransfers'],
    retention: ['Interaktionen können für Purview-Aufbewahrung, Audit und eDiscovery gespeichert werden. Die konkrete Aufbewahrungsdauer hängt von der Firmenrichtlinie ab.', 'mWorkPrivacy', 'mEdp'],
    eu: ['EU Data Boundary für berechtigte Mandanten (EU/EFTA) mit dokumentierten Ausnahmen. Speicherort und Inferenz-Routing getrennt prüfen: aktiviertes Flex Routing kann Inferenz aus der Boundary routen. Bing-Websuchanfragen sind ausgenommen.', 'mStorage', 'mFlex', 'mEdp'],
    enterprise: ['Administrativ steuerbar; vorhandene Microsoft-365-Berechtigungen gelten weiter. Produktumfang und Governance unterscheiden sich nach Lizenz und Oberfläche.', 'mWorkPrivacy', 'mLicense'],
  };
  const microsoftLimits = ['Arbeitskontext mit Microsoft Graph/Work IQ. Verbrauchsabhängig können Agenten zusätzliche Copilot Credits kosten; qualifizierte personenbezogene Nutzung ist teils enthalten, autonome Ausführungen können verrechnet werden.', 'mOverview', 'mStudio'];
  addProvider('microsoft', 'Microsoft 365 / Copilot', {
    mHomeAt: ['Privattarife AT', 'https://www.microsoft.com/de-at/copilot/pricing/individuals'],
    mHomeDe: ['Privattarife DE', 'https://www.microsoft.com/de-de/copilot/pricing/individuals'],
    mLimit: ['KI-Limits nach Privattarif', 'https://support.microsoft.com/de-de/microsoft-365-copilot/ai-credits-and-limits-for-microsoft-365-subscriptions'],
    mHomeCredits: ['Private Cowork-Limits & Credits', 'https://support.microsoft.com/de-de/microsoft-365-copilot/understand-copilot-credits-microsoft-365'],
    mHomePrivacy: ['Datenschutz für private M365-Apps', 'https://support.microsoft.com/en-us/privacy/copilot-in-microsoft-365-apps-for-home-your-data-and-privacy'],
    mFeedback: ['Umgang mit Feedback', 'https://support.microsoft.com/en-us/privacy/microsoft-copilot/providing-feedback'],
    mWorkAt: ['Copilot Business AT', 'https://www.microsoft.com/de-at/copilot/pricing/business#plans'],
    mWorkDe: ['Copilot Business DE', 'https://www.microsoft.com/de-de/copilot/pricing/business#plans'],
    mEntAt: ['Copilot Enterprise AT', 'https://www.microsoft.com/de-at/copilot/pricing/enterprise#plans'],
    mEntDe: ['Copilot Enterprise DE', 'https://www.microsoft.com/de-de/copilot/pricing/enterprise#plans'],
    mLicense: ['Lizenzoptionen', 'https://learn.microsoft.com/en-us/copilot/plan/copilot-license-options'],
    mOverview: ['Copilot / Copilot Chat', 'https://learn.microsoft.com/en-us/copilot/plan/copilot-overview'],
    mFair: ['Copilot-Chat-Limits', 'https://support.microsoft.com/en-us/microsoft-365-copilot/limits-for-features-copilot-chat'],
    mStudio: ['Studio-Credits je Aktion', 'https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-messages-management#copilot-credits-billing-rates'],
    mBilling: ['Verbrauch & Abrechnung', 'https://learn.microsoft.com/en-us/copilot/plan/usage-based-billing-overview-copilot-credits'],
    mWorkPrivacy: ['Microsoft-365-Copilot-Datenschutz', 'https://learn.microsoft.com/en-us/copilot/plan/microsoft-365-copilot-privacy'],
    mEdp: ['Enterprise Data Protection & Ausnahmen', 'https://learn.microsoft.com/en-us/copilot/plan/enterprise-data-protection#footnotes'],
    mStorage: ['Speicherung nach Mandantenregion', 'https://learn.microsoft.com/en-us/microsoft-365/data-residency/m365-dr-service-copilot?view=o365-worldwide'],
    mTransfers: ['Zugriff und EU-Ausnahmen', 'https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-transfers-for-all-services#remote-access-to-data-stored-and-processed-in-the-eu-data-boundary'],
    mFlex: ['Flex Routing', 'https://learn.microsoft.com/en-us/copilot/manage/copilot-flex-routing'],
    mClaude: ['Claude als Unterauftragsverarbeiter', 'https://learn.microsoft.com/en-us/copilot/implement/connect-to-ai-subprocessor'],
    mCowork: ['Cowork: Umfang & Governance', 'https://learn.microsoft.com/en-us/copilot/cowork/cowork-admin-governance'],
    mCoworkModels: ['Cowork: verfügbare Modelle', 'https://learn.microsoft.com/en-us/copilot/cowork/cowork-models'],
    mPurview: ['Cowork: Purview-Funktionen', 'https://learn.microsoft.com/en-us/purview/ai-copilot-cowork'],
    mAutopilot: ['Autopilot: Preview und Voraussetzungen', 'https://learn.microsoft.com/en-us/copilot/autopilot/admin-configure'],
  }, { Privat: microsoftPrivate, Firma: microsoftBusiness }, [
    ...[
      ['single', 'Single', 10, '99', ''],
      ['family', 'Family', 13, '129', ''],
      ['premium', 'Premium', 22, '219', ' Cowork-Preview nur USA/Kanada, kein AT/DE-Anspruch.'],
      ['pro', 'Pro', 110, null, ' Höchste Tarifstufe. Cowork-Preview nur USA/Kanada, kein AT/DE-Anspruch.'],
    ].map(([id, name, rate, yearly, notice]) => ({
      id: `ms-home-${id}`, name: `Microsoft 365 ${name}`, audience: 'Privat',
      price: [`${rate} €`, `Pro Monat${yearly ? ` oder ${yearly} € pro Jahr` : ''} · regulär AT/DE inkl. USt. · ohne Einstiegsaktion`, 'mHomeAt', 'mHomeDe'],
      limits: [`Funktionsabhängige Grenzen; KI-Vorteile nur für den Abo-Inhaber, nicht übertragbar.${notice}`, 'mLimit', 'mHomeCredits'],
      models: ['Copilot mit oberflächen- und funktionsabhängigem Modellzugriff, keine feste Cowork-Modellliste für AT/DE.', 'mHomeAt', 'mHomeCredits'],
    })),
    {
      id: 'ms-copilot-chat', name: 'Microsoft 365 Copilot Chat', audience: 'Firma',
      price: ['Ohne Aufpreis', 'Basis-Chat mit berechtigter M365-Lizenz · Agenten können separat kosten', 'mOverview', 'mLicense'],
      limits: ['Primär webbasierter Chat; kein öffentlich beziffertes Fair-Use-Limit ohne Copilot-Zusatzlizenz. Agenten mit Unternehmensdaten können nach Verbrauch abgerechnet werden.', 'mFair', 'mOverview', 'mStudio'],
      models: [null, 'mOverview'],
    },
    {
      id: 'ms-business', name: 'Microsoft 365 Copilot Business', audience: 'Firma',
      price: ['18,20 €', 'Pro Nutzer/Monat bei Jahresabrechnung · AT/DE netto · monatliches Abo 21,84 €; Aktion zum Abruf 15,60 € bei Jahresabrechnung · Grundlizenz erforderlich', 'mWorkAt', 'mWorkDe'],
      limits: microsoftLimits, models: [null, 'mOverview'],
    },
    {
      id: 'ms-enterprise', name: 'Microsoft 365 Copilot für Enterprise', audience: 'Firma',
      price: ['26,00 €', 'Pro Nutzer/Monat bei Jahresabrechnung · AT/DE netto · M365-Grundlizenz separat; in E7 enthalten', 'mEntAt', 'mEntDe', 'mLicense'],
      limits: microsoftLimits, models: [null, 'mOverview'],
    },
    {
      id: 'ms-cowork', name: 'Microsoft 365 Copilot Cowork', audience: 'Firma',
      price: ['Verbrauchsabhängig', 'Allgemein verfügbar für Firmen · Copilot-Lizenz plus Ausgabenrichtlinie erforderlich · kein öffentlicher EUR-Preis pro Credit belegt', 'mCowork', 'mBilling'],
      limits: ['Modellaufrufe und Tools (z. B. Bilder und Browser) verbrauchen Copilot Credits. Abrechnung u. a. über Azure nach Verbrauch oder Prepaid. Kein fixes Gratisguthaben voraussetzen.', 'mCowork', 'mBilling'],
      models: ['Je nach Mandant: GPT‑6.2 Sol/Astra, Claude Opus 5.5, Sonnet 5.5, Fable 5.2, Grok 4.7 und Mistral Large 4. Grok und Mistral sind eigenständige Datenverarbeiter.', 'mCoworkModels'],
      policies: {
        ...microsoftBusiness,
        eu: ['Cowork-Prompts und -Antworten: bei Deutschland-Standardmandanten Speicherung in Deutschland, bei Österreich EU/EFTA statt AT-only. Dateien folgen OneDrive/SharePoint. Für EU-Claude-Verarbeitung EU-Opus/Sonnet wählen und Flex Routing deaktivieren; Bing und eigenständige Verarbeiter separat prüfen.', 'mStorage', 'mClaude', 'mFlex', 'mEdp'],
        enterprise: ['Purview unterstützt Audit, DLP, eDiscovery und Aufbewahrung. Datenklassifizierung und Compliance Manager sind für Cowork nicht abgedeckt. Einzelne Funktionen können Preview sein.', 'mCowork', 'mPurview'],
      },
    },
    {
      id: 'ms-autopilot', name: 'Microsoft Copilot Autopilot (Frontier)', audience: 'Firma',
      price: ['Verbrauchsabhängig', 'Separate Frontier-Preview · zunächst nur für berechtigte US-Kunden · kein reguläres AT/DE-Angebot', 'mAutopilot'],
      limits: ['Ein Cloud-Agent je berechtigtem Nutzer, mit eigener Identität, Speicher und Arbeitsbereich. Copilot-Lizenz, Frontier-Freigabe, Aktivierung und Copilot-Credits-Ausgabenrichtlinie erforderlich.', 'mAutopilot'],
      models: ['GPT‑6.1 Sol mit OpenAI als Unterauftragsverarbeiter; GPT‑5.6 Sol in Azure OpenAI als Ausweichmodell.', 'mAutopilot'],
      policies: {
        training: [null, 'mAutopilot'],
        access: [null, 'mAutopilot'],
        retention: ['Preview-Konversationen ohne eDiscovery, Aufbewahrungsrichtlinien und Legal Hold; die Memory-Funktion lässt sich nicht ausschalten.', 'mAutopilot'],
        eu: ['Kein regulärer AT/DE-Start und keine belastbare EU-Data-Boundary-Zusage für diese Preview belegt.', 'mAutopilot'],
        enterprise: ['Keine reguläre EU-Beschaffungsoption. Nicht mit Cowork oder Windows Autopilot zur Gerätebereitstellung verwechseln.', 'mAutopilot'],
      },
    },
  ]);

  const googlePrivate = {
    training: ['In „Gemini-Verlauf“ die Nutzung von Chat-Inhalten inkl. Anhängen für das Training ausschalten. Temporäre Chats werden nicht fürs Training verwendet. Bei ausgeschaltetem Verlauf kein Training neuer Chats, sofern kein Feedback gesendet wird.', 'gSettings', 'gPrivacy'],
    access: ['Menschliche Prüfung ist möglich, auch für Sicherheitszwecke bei ausgeschaltetem Verlauf. Feedback ist gesondert zu betrachten.', 'gPrivacy'],
    retention: ['Temporäre Chats und Chats bei ausgeschaltetem Verlauf: laut Google rund zwei Monate. Bereits geprüfte Chats können bis zu drei Jahre separat aufbewahrt werden.', 'gPrivacy'],
    eu: ['Keine öffentliche Zusage zur ausschließlichen EU-Speicherung oder EU-Verarbeitung für Privatkonten belegt; Google beschreibt globale Datenübermittlungen.', 'gTransfers'],
    enterprise: ['Kein Workspace-Unternehmensvertrag und keine administrativ konfigurierbare Workspace-Datenregion.', 'gTerms', 'gRegions'],
  };
  const googleBusiness = {
    training: ['Für Gemini als Workspace-Kerndienst kein Training oder Fine-Tuning der abgedeckten generativen Modelle mit Kundendaten ohne vorherige Erlaubnis oder Weisung. Zusatzdienste können andere Bedingungen haben.', 'gTerms', 'gHub'],
    access: ['Keine menschliche Prüfung von Chats und Uploads zur Modellverbesserung im abgedeckten Kerndienst. Zusatzdienste und nicht qualifizierter Zugang sind davon zu trennen.', 'gHub', 'gAccount'],
    retention: ['Admins können den Gemini-Verlauf auf 3, 18 oder 36 Monate setzen oder ihn deaktivieren. Bei ausgeschaltetem Verlauf können neue Chats noch bis zu 72 Stunden gespeichert werden.', 'gHistory'],
    eu: ['Enterprise Standard: EU-Speicherung abgedeckter Daten konfigurierbar; EU-Verarbeitung nur mit Enterprise Data Regions und entsprechender Konfiguration. Enterprise Plus enthält Enterprise Data Regions. Prompts und Antworten sind abgedeckt, Gemini Notebook, Logs und Cache nicht.', 'gRegions', 'gGeo', 'gAdvanced'],
    enterprise: ['Für die EU-Verarbeitung abgedeckter Daten „Europa“ als Region wählen und regionsgebundene Verarbeitung aktivieren. Mehrregionenfunktionen sind standardmäßig eingeschaltet; für strengeren Umfang abschalten und Funktionsverluste prüfen.', 'gGeo', 'gAdvanced', 'gTerms'],
  };
  const googleLimit = ['Je 5 Stunden bis zu 100 Helium-, 30 Neon- und 10 Carbon-Prompts pro Nutzer; separate Funktionsquoten etwa in Docs, Sheets und Vids. Kein gemeinsamer Credit-Topf.', 'gWorkLimits'];
  const googleModels = ['Gemini Helium, Neon und Carbon in der Gemini-App; Workspace-Funktionen und Modellzugriff unterscheiden sich nach Edition.', 'gWorkLimits', 'gWorkFeatures'];
  addProvider('google', 'Google Gemini / Workspace', {
    gAt: ['Preise AT', 'https://gemini.google/at/subscriptions/?hl=de'],
    gDe: ['Preise DE', 'https://gemini.google/de/subscriptions/?hl=de'],
    gFlow: ['Flow-Credits', 'https://support.google.com/flow/answer/16526234?hl=en'],
    gApp: ['Gemini-Limits', 'https://support.google.com/gemini/answer/16275805?hl=en'],
    gModels: ['Gemini-Modelle', 'https://support.google.com/googleone/answer/18648722?hl=en'],
    gTopup: ['Zusatzcredits', 'https://support.google.com/googleone/answer/17103110?hl=en'],
    gSettings: ['Gemini-Verlauf', 'https://support.google.com/gemini/answer/13278892?hl=en'],
    gPrivacy: ['Datenschutz & Aufbewahrung', 'https://support.google.com/gemini/answer/13594961?hl=en#retention'],
    gTransfers: ['Datentransfers', 'https://policies.google.com/privacy/frameworks?hl=en'],
    gTerms: ['Workspace-Vertragsbedingungen', 'https://workspace.google.com/terms/service-terms/?hl=en'],
    gHub: ['Workspace-Datenschutz', 'https://knowledge.workspace.google.com/admin/generative-ai/generative-ai-in-google-workspace-privacy-hub?hl=en'],
    gAccount: ['Schutz je Kontotyp', 'https://support.google.com/gemini/answer/14620100?hl=en'],
    gHistory: ['Zugriff & Verlauf verwalten', 'https://knowledge.workspace.google.com/admin/generative-ai/gemini-app/turn-the-gemini-app-on-or-off'],
    gRegions: ['Datenregionen & Ausnahmen', 'https://knowledge.workspace.google.com/admin/compliance/data-covered-by-data-regions?hl=en'],
    gGeo: ['Region auswählen', 'https://knowledge.workspace.google.com/admin/compliance/choose-a-geographic-location-for-your-data?hl=en'],
    gAdvanced: ['Erweiterte Regionseinstellungen', 'https://knowledge.workspace.google.com/admin/compliance/set-up-advanced-settings-for-data-regions?hl=en'],
    gWorkPrice: ['Workspace-Preise (EUR)', 'https://knowledge.workspace.google.com/admin/billing/compare-flexible-and-annual-fixed-term-payment-plans?hl=en'],
    gWorkAt: ['Workspace Österreich', 'https://workspace.google.com/pricing?hl=de_at'],
    gWorkFeatures: ['Workspace-KI-Funktionen', 'https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/gemini-ai-features-now-included-in-google-workspace-subscriptions'],
    gWorkLimits: ['Workspace-Kontingente', 'https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/about-ai-usage-limits#business-enterprise'],
    gExpanded: ['AI Expanded Access', 'https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/ai-expanded-access'],
    gUltra: ['AI Ultra Access & Zusatzbedingungen', 'https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/ai-ultra-access'],
  }, { Privat: googlePrivate, Firma: googleBusiness }, [
    ...[
      ['plus', 'Google AI Plus', '4,99', '200', '2× das kostenlose Gemini-Kontingent', 'Gemini Helium'],
      ['pro', 'Google AI Pro', '21,99', '1.000', '4× das kostenlose Gemini-Kontingent', 'Gemini Helium und Neon'],
      ['ultra-5', 'Google AI Ultra 5×', '99,99', '10.000', '5× das Pro-Kontingent', 'Gemini Helium, Neon und Carbon'],
      ['ultra-20', 'Google AI Ultra 20×', '219,99', '25.000', '20× das Pro-Kontingent', 'Gemini Helium, Neon und Carbon'],
    ].map(([id, name, rate, credits, quota, models]) => ({
      id: `google-${id}`, name, audience: 'Privat',
      price: [`${rate} €`, 'Pro Monat · AT und DE · regulärer Endkundenpreis der verlinkten Landesangebote (keine Aktion)', 'gAt', 'gDe'],
      limits: [`${credits} zusätzliche Flow-Credits pro Monat. Gemini separat: ${quota}, Auffrischung alle 5 Stunden bis zum Wochenlimit.${id === 'plus' ? ' Keine Credit-Zukäufe.' : ' Zusätzliche Credits separat kaufbar.'}`, 'gFlow', 'gApp', 'gTopup'],
      models: [models, 'gModels', 'gApp'],
    })),
    ...[
      ['starter', 'Starter', '6,80', '8,10'],
      ['standard', 'Standard', '13,60', '16,20'],
      ['plus', 'Plus', '21,10', '25,30'],
    ].map(([id, name, annual, flexible]) => ({
      id: `google-work-${id}`, name: `Workspace Business ${name}`, audience: 'Firma',
      price: [`${annual} €`, `Workspace-Grundtarif pro Nutzer/Monat · EUR-Standardrate bei Jahresbindung · flexibel ${flexible} € · Steuer im Angebot prüfen`, 'gWorkPrice', 'gWorkAt'],
      limits: ['Funktionsabhängige Limits pro Nutzer; kein einheitlicher Credit-Topf. KI-Funktionen unterscheiden sich je Edition.', 'gWorkLimits', 'gWorkFeatures'],
      models: ['Gemini-App als Kerndienst; verfügbare Modelle und Workspace-Funktionen prüfen Sie in der Editionsübersicht.', 'gWorkLimits', 'gWorkFeatures', 'gHistory'],
      policies: {
        ...googleBusiness,
        eu: ['Data Regions unterscheiden sich nach Edition und erfasstem Dienst. Für diesen Tarif keine mit Enterprise Plus gleichwertige Zusage für EU-Speicherung und EU-Verarbeitung ableiten.', 'gRegions', 'gAdvanced'],
        enterprise: ['Workspace-Schutz für Kerndienste. Der separat geführte Gemini-for-business-Teamplan ist ein Zusatzdienst mit eigener Abgrenzung.', 'gHub', 'gTerms'],
      },
    })),
    {
      id: 'google-enterprise-standard', name: 'Workspace Enterprise Standard', audience: 'Firma',
      price: [null, 'Österreich/Deutschland · Angebot über Google oder Vertriebspartner', 'gWorkAt'],
      limits: googleLimit, models: googleModels,
      policies: { ...googleBusiness, eu: ['EU-Speicherung abgedeckter Daten über Fundamental Data Regions. Abgedeckte Verarbeitung erst mit Enterprise Data Regions als Zusatz und passender Admin-Konfiguration.', 'gRegions', 'gGeo', 'gAdvanced'] },
    },
    {
      id: 'google-enterprise-plus', name: 'Workspace Enterprise Plus', audience: 'Firma',
      price: [null, 'Österreich/Deutschland · Angebot über Google oder Vertriebspartner', 'gWorkAt'],
      limits: googleLimit, models: googleModels, policies: googleBusiness,
    },
    {
      id: 'google-expanded', name: 'Workspace AI Expanded Access', audience: 'Firma',
      price: [null, 'Zusatzlizenz zu berechtigten Workspace-Editionen · kein öffentlicher AT/DE-Listenpreis belegt', 'gExpanded'],
      limits: ['Je 5 Stunden bis zu 200 Helium-, 50 Neon- und 20 Carbon-Prompts pro Nutzer; höhere Workspace-Quoten. Separates Prepaid-Modell für Antigravity bei berechtigten direkt abgerechneten Firmen.', 'gWorkLimits', 'gExpanded'],
      models: googleModels,
      policies: { ...googleBusiness, eu: ['Für den Gemini-Kerndienst gelten die verfügbaren Data Regions des Workspace-Grundtarifs. Daraus keine Zusage für andere Produkte wie Antigravity ableiten.', 'gRegions', 'gExpanded'] },
    },
    {
      id: 'google-work-ultra', name: 'Workspace AI Ultra Access', audience: 'Firma',
      price: [null, 'Zusatzlizenz zu berechtigten Workspace-Editionen · kein öffentlicher AT/DE-Listenpreis belegt', 'gUltra'],
      limits: ['Höherer Zugriff; ein aktuelles fixes monatliches Flow-Kontingent ist aus den öffentlichen Angaben nicht eindeutig ableitbar. Nicht als garantiertes Guthaben einplanen.', 'gUltra', 'gWorkLimits'],
      models: ['Gemini im Workspace sowie u. a. Flow als separater Zusatzdienst. Modellzugriff ist dienstabhängig.', 'gUltra', 'gWorkLimits'],
      policies: {
        ...googleBusiness,
        training: ['Workspace-Kerndienste haben Vertragsschutz. Für Flow und andere Zusatzdienste gelten gesonderte Bedingungen; Interaktionen können für Training genutzt werden. Admins können Flow deaktivieren.', 'gUltra', 'gTerms'],
        access: ['Kern- und Zusatzdienste getrennt prüfen; die Schutzregeln für Kern-Gemini gelten nicht pauschal für Flow.', 'gUltra', 'gHub'],
        retention: ['Verlaufseinstellungen gelten für die Workspace-Gemini-App, nicht automatisch für Zusatzdienste wie Flow.', 'gHistory', 'gUltra'],
        eu: ['Datenregionen gelten nur für abgedeckte Daten und Dienste des Workspace-Grundtarifs; keine pauschale EU-Zusage für Flow.', 'gRegions', 'gUltra'],
      },
    },
  ]);

  window.LLMWATCHER_ABOS = { schema: 1, checkedAt, sources, providers, plans };
})();
