export type NewsTier = 'nonprofit_investigative' | 'global' | 'independent';

export interface NewsSource {
  id: string;
  name: string;
  tier: NewsTier;
  region: string;
  feedUrl: string;
  siteUrl: string;
}

export const NEWS_SOURCES: NewsSource[] = [
  // Nonprofit & Investigative
  {
    id: 'propublica',
    name: 'ProPublica',
    tier: 'nonprofit_investigative',
    region: 'US',
    feedUrl: 'https://www.propublica.org/feeds/propublica/main',
    siteUrl: 'https://www.propublica.org',
  },
  {
    id: 'marshall-project',
    name: 'The Marshall Project',
    tier: 'nonprofit_investigative',
    region: 'US',
    feedUrl: 'https://www.themarshallproject.org/rss/recent',
    siteUrl: 'https://www.themarshallproject.org',
  },
  {
    id: 'inside-climate-news',
    name: 'Inside Climate News',
    tier: 'nonprofit_investigative',
    region: 'US',
    feedUrl: 'https://insideclimatenews.org/feed/',
    siteUrl: 'https://insideclimatenews.org',
  },
  {
    id: 'npr',
    name: 'NPR',
    tier: 'nonprofit_investigative',
    region: 'US',
    feedUrl: 'https://feeds.npr.org/1001/rss.xml',
    siteUrl: 'https://www.npr.org',
  },
  {
    id: 'bellingcat',
    name: 'Bellingcat',
    tier: 'nonprofit_investigative',
    region: 'Global',
    feedUrl: 'https://www.bellingcat.com/feed/',
    siteUrl: 'https://www.bellingcat.com',
  },

  // Global
  {
    id: 'al-jazeera',
    name: 'Al Jazeera',
    tier: 'global',
    region: 'Global',
    feedUrl: 'https://www.aljazeera.com/xml/rss/all.xml',
    siteUrl: 'https://www.aljazeera.com',
  },
  {
    id: 'deutsche-welle',
    name: 'Deutsche Welle',
    tier: 'global',
    region: 'EU / Global',
    feedUrl: 'https://rss.dw.com/rdf/rss-en-all',
    siteUrl: 'https://www.dw.com',
  },
  {
    id: 'france-24',
    name: 'France 24',
    tier: 'global',
    region: 'EU / Global',
    feedUrl: 'https://www.france24.com/en/rss',
    siteUrl: 'https://www.france24.com',
  },
  {
    id: 'opendemocracy',
    name: 'openDemocracy',
    tier: 'global',
    region: 'Global',
    feedUrl: 'https://www.opendemocracy.net/en/rss.xml',
    siteUrl: 'https://www.opendemocracy.net',
  },
  {
    id: 'allafrica',
    name: 'AllAfrica',
    tier: 'global',
    region: 'Africa',
    feedUrl: 'https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf',
    siteUrl: 'https://allafrica.com',
  },

  // Independent
  {
    id: 'christian-science-monitor',
    name: 'Christian Science Monitor',
    tier: 'independent',
    region: 'US / Global',
    feedUrl: 'https://rss.csmonitor.com/feeds/all',
    siteUrl: 'https://www.csmonitor.com',
  },
  {
    id: 'truthout',
    name: 'Truthout',
    tier: 'independent',
    region: 'US',
    feedUrl: 'https://truthout.org/latest/feed/',
    siteUrl: 'https://truthout.org',
  },
  {
    id: 'reason',
    name: 'Reason',
    tier: 'independent',
    region: 'US',
    feedUrl: 'https://reason.com/feed/',
    siteUrl: 'https://reason.com',
  },
  {
    id: 'the-intercept',
    name: 'The Intercept',
    tier: 'independent',
    region: 'US',
    feedUrl: 'https://theintercept.com/feed/?rss',
    siteUrl: 'https://theintercept.com',
  },
  {
    id: 'responsible-statecraft',
    name: 'Responsible Statecraft',
    tier: 'independent',
    region: 'US / Global',
    feedUrl: 'https://responsiblestatecraft.org/feed/',
    siteUrl: 'https://responsiblestatecraft.org',
  },
];
