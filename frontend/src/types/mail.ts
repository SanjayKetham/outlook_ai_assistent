export interface Recipient {
  name: string;
  address: string;
}

export interface AttachmentInfo {
  name: string;
  size_label: string;
}

export interface MailMessage {
  id: string;
  folder: string;
  subject: string;
  from_name: string;
  from_address: string;
  to_recipients: Recipient[];
  cc_recipients: Recipient[];
  received_at: string;
  body_preview: string;
  body_text: string;
  body_html: string | null;
  conversation_id: string | null;
  is_read: boolean;
  has_attachments: boolean;
  attachments: AttachmentInfo[];
  is_flagged: boolean;
  is_pinned: boolean;
  inference_classification: string;
  is_external: boolean;
  group: string;
}

export interface GraphProfile {
  display_name: string;
  email: string;
}

export interface OutlookStatus {
  graph_configured: boolean;
  graph_url_configured: boolean;
  ai_configured: boolean;
  ai_model_set: boolean;
  ai_model: string | null;
  history_enabled: boolean;
}

export interface MessagesResponse {
  source: "graph" | "sample" | "error";
  profile: GraphProfile | null;
  folder: string;
  error: string | null;
  messages: MailMessage[];
}
