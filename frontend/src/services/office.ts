/**
 * Office.js helpers. Everything here talks to the Outlook client, never to Graph.
 * The add-in reads the item the user is looking at and, for drafts, inserts text
 * into Outlook's compose window so the user reviews and sends manually.
 */
interface OfficeGlobal {
  onReady: () => Promise<unknown>;
  context?: { mailbox?: { item?: unknown } };
  CoercionType?: { Text: number };
  ItemType?: { Message: number };
  commands?: { register: (id: string, fn: () => void) => void };
}

export function getOffice(): OfficeGlobal | undefined {
  return (globalThis as { Office?: OfficeGlobal }).Office;
}

export interface CurrentEmail {
  subject: string;
  sender: { name: string; address: string };
  body_text: string;
  conversation_id?: string | null;
  message_id?: string | null;
}

interface FromRecipient {
  getAsync: (callback: (result: { status: string; value?: { displayName?: string; emailAddress?: string } }) => void) => void;
}

interface ComposeBody {
  setAsync: (text: string, callback: (result: { status: string }) => void) => void;
}

interface ComposeItem {
  body: ComposeBody;
}

interface MessageLike {
  itemType: number;
  subject?: string;
  conversationId?: string;
  id?: string;
  body: { getAsync: (coercion: number, callback: (result: { status: string; value?: string }) => void) => void };
  from?: FromRecipient;
  createReply: (callback: (result: { status: string; value?: ComposeItem }) => void) => void;
}

function coercionTypeText(office: OfficeGlobal): number {
  // Office.CoercionType.Text === 1; read from the global when available.
  return office.CoercionType?.Text ?? 1;
}

function messageItem(office: OfficeGlobal): MessageLike | null {
  const item = office.context?.mailbox?.item as MessageLike | undefined;
  if (!item) return null;
  const messageType = office.ItemType?.Message ?? 3;
  if (item.itemType !== messageType) return null;
  return item;
}

/** Read the open mail item: subject, sender, and plain-text body. */
export async function getCurrentEmail(): Promise<CurrentEmail | null> {
  const office = getOffice();
  if (!office) return null;
  await office.onReady();
  const item = messageItem(office);
  if (!item) return null;

  let bodyText = "";
  try {
    bodyText = await new Promise<string>((resolve, reject) => {
      item.body.getAsync(coercionTypeText(office), (result) => {
        if (result.status === "succeeded") resolve(result.value ?? "");
        else reject(new Error("body_read_failed"));
      });
    });
  } catch {
    // A missing body is not fatal; the backend handles empty content.
    bodyText = "";
  }

  let senderName = "";
  let senderAddress = "";
  try {
    senderAddress = await new Promise<string>((resolve) => {
      item.from?.getAsync((result) => resolve(result.status === "succeeded" ? result.value?.emailAddress ?? "" : ""));
    });
  } catch {
    senderAddress = "";
  }
  try {
    senderName = await new Promise<string>((resolve) => {
      item.from?.getAsync((result) => resolve(result.status === "succeeded" ? result.value?.displayName ?? "" : ""));
    });
  } catch {
    senderName = "";
  }

  return {
    subject: item.subject ?? "",
    sender: { name: senderName, address: senderAddress },
    body_text: bodyText,
    conversation_id: item.conversationId ?? null,
    message_id: item.id ?? null,
  };
}

/**
 * Insert a draft reply into the compose window.
 * Uses createReply so recipients/thread stay correct; the user reviews and sends.
 */
export async function insertDraftReply(body: string): Promise<void> {
  const office = getOffice();
  if (!office) throw new Error("Outlook (Office.js) is not available in this browser view.");
  await office.onReady();
  const item = messageItem(office);
  if (!item) throw new Error("Open the email you want to reply to, then try again.");

  const compose = await new Promise<ComposeItem>((resolve, reject) => {
    item.createReply((result) => {
      if (result.status === "succeeded" && result.value) resolve(result.value);
      else reject(new Error("Could not open the reply window."));
    });
  });

  await new Promise<void>((resolve, reject) => {
    compose.body.setAsync(body, (result) => {
      if (result.status === "succeeded") resolve();
      else reject(new Error("Could not insert the draft body."));
    });
  });
}
