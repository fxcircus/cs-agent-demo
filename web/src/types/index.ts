export interface ClientData {
  Name: string;
  HubSpotID?: string;
  Region: string;
  Plan: string;
  Industry: string;
  CSM: string;
  ARR: string;
  Renewal: string;
  'Company Status': string;
  Breach: number;
  Environment?: string;
  vendorId?: string;
  accountTenantId?: string;
  MAU_TREND?: Array<{ month: string; mau: number }> | null;
  [key: string]: any;
}

export interface Summary {
  total_clients: number;
  breaching_clients: number;
  breach_percentage: number;
  total_arr: number;
  total_rows?: number;
}

export interface Distribution {
  [key: string]: number;
}

export interface MetricBreach {
  count: number;
  percentage: number;
}

export interface DashboardData {
  summary: Summary;
  regional_distribution: Distribution;
  plan_distribution: Distribution;
  industry_distribution: Distribution;
  csm_distribution: Distribution;
  breach_by_metric: { [key: string]: MetricBreach };
  top_overages: Array<[string, MetricBreach]>;
  raw_data?: ClientData[];
}

export interface ClientMetric {
  name: string;
  contract: number;
  usage: number;
  difference: number;
}

export interface ClientUsageDetails {
  client: string;
  vendorId?: string;
  hubspotId?: string;
  environments: Array<{
    environment: string;
    vendorId: string;
    accountTenantId: string;
    region: string;
  }>;
  metrics: ClientMetric[];
}

export interface CSMClient {
  name: string;
  status: string;
  region: string;
  plan: string;
  industry: string;
  arr: string;
  renewal: string;
  renewal_date?: string;
  breach: boolean;
  breachSnoozed?: boolean;
  effectiveBreach?: boolean;
  breaching_metrics: string[];
  environment_count: number;
  health_score: number;
  health_category: 'healthy' | 'warning' | 'critical';
  vendorId?: string;
  hubspotId?: string;
}

export interface QuarterlyData {
  [quarter: string]: CSMClient[];
}

export interface CSMSummary {
  total_clients: number;
  total_arr: number;
  breaching_clients: number;
  breach_percentage: number;
}