export type Agent = {
  name: string;
  split: number;
};

export type Referral = {
  name: string;
  percentage: number;
};

export type TransactionDraft = {
  gross_commission: number;
  agents: Agent[];
  referral: Referral | null;
  address: string;
};

export type TransactionResponse = {
  id: string;
  status: string;
  link: string;
  session_id: string | null;
  data: TransactionDraft;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  txn?: TransactionResponse;
  error?: boolean;
  typing?: boolean;
};
