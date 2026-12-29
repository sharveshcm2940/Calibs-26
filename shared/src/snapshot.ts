/** Everything the website analyser records. All fields are observations, never judgements. */
export interface WebsiteSnapshot {
  requestedUrl: string;
  finalUrl: string;
  https: boolean;
  statusCode: number;
  responseMs: number;
  htmlBytes: number;
  title: string | null;
  description: string | null;
  h1: string[];
  lang: string | null;
  hasViewport: boolean;
  hasCanonical: boolean;
  hasStructuredData: boolean;
  hasOpenGraph: boolean;
  indexable: boolean;
  hasSitemap: boolean;
  imagesTotal: number;
  imagesMissingAlt: number;
  navLinks: number;
  wordCount: number;
  enquiryFormUrl: string | null;
  phoneLinks: number;
  emails: string[];
  whatsapp: boolean;
  bookingUrl: string | null;
  quoteUrl: string | null;
  portalUrl: string | null;
  storeUrl: string | null;
  catalogueUrl: string | null;
  blogUrl: string | null;
  careersUrl: string | null;
  chatWidget: string | null;
  siteSearch: boolean;
  technologies: string[];
  services: string[];
  pages: { url: string; title: string | null; status: number }[];
  linksChecked: number;
  brokenLinks: { url: string; status: number }[];
  people: { name: string; role: string; url: string }[];
  /** True when the HTML has almost no text, so "missing" features may simply be rendered by JavaScript. */
  clientRendered: boolean;
  pageSpeed: { performance: number; seo: number; accessibility: number; lcpMs: number | null } | null;
  limitations: string[];
}
