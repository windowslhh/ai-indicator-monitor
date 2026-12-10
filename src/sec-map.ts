export type CompanySeries = {
  cik: string;
  entity: string;
  capexId?: string;
  fcfId?: string;
  rpoId?: string;
  revenueId?: string;
  watchIds?: string[];
};

export const COMPANIES: CompanySeries[] = [
  {
    cik: "0001652044",
    entity: "Alphabet",
    capexId: "capex_googl",
    fcfId: "fcf_googl",
    rpoId: "rpo_googl",
  },
  {
    cik: "0001018724",
    entity: "Amazon",
    capexId: "capex_amzn",
    fcfId: "fcf_amzn",
  },
  {
    cik: "0000789019",
    entity: "Microsoft",
    capexId: "capex_msft",
    fcfId: "fcf_msft",
    rpoId: "rpo_msft",
  },
  {
    cik: "0001326801",
    entity: "Meta",
    capexId: "capex_meta",
    fcfId: "fcf_meta",
  },
  {
    cik: "0001341439",
    entity: "Oracle",
    capexId: "capex_orcl",
    fcfId: "fcf_orcl",
    rpoId: "rpo_orcl",
  },
  {
    cik: "0001045810",
    entity: "NVIDIA",
    revenueId: "nvda_revenue",
  },
  {
    cik: "0002130357",
    entity: "Anthropic",
    revenueId: "ant_revenue",
    watchIds: ["ant_adj_op", "ant_ipo"],
  },
];

export const CAPEX_SUM_IDS = ["capex_googl", "capex_amzn", "capex_msft", "capex_meta", "capex_orcl"] as const;
export const FCF_SUM_IDS = ["fcf_googl", "fcf_amzn", "fcf_msft", "fcf_meta", "fcf_orcl"] as const;

export function secIndicatorIds(): string[] {
  const ids: string[] = [];
  for (const company of COMPANIES) {
    for (const id of [company.capexId, company.fcfId, company.rpoId, company.revenueId, ...(company.watchIds ?? [])]) {
      if (id) ids.push(id);
    }
  }
  return ids;
}

export function edgarCompanyUrl(cik: string): string {
  return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&owner=exclude&count=10`;
}

export function filingIndexUrl(cik: string, accn: string): string {
  const cikInt = String(Number(cik));
  const nodash = accn.replace(/-/g, "");
  return `https://www.sec.gov/Archives/edgar/data/${cikInt}/${nodash}/${accn}-index.html`;
}
