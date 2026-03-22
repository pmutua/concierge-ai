import type { Env } from "../shared/types";
import { log, normalizeE164 } from "../shared/utils";

export interface DarajaStkRequest {
  tenantId: string;
  subscriberPhone: string;
  amount: number;
  currency: string;
  description: string;
}

export interface DarajaStkResult {
  ok: boolean;
  transactionId?: string;
  merchantRequestId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaStkQueryResult {
  ok: boolean;
  resolved: boolean;
  resultCode?: number;
  resultDesc?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaB2CRequest {
  tenantId: string;
  subscriberPhone: string;
  amount: number;
  description: string;
  commandId?: string;
  occasion?: string;
  reference?: string;
}

export interface DarajaB2CResult {
  ok: boolean;
  transactionId?: string;
  conversationId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaReversalRequest {
  tenantId: string;
  transactionId: string;
  amount?: number;
  remarks?: string;
  occasion?: string;
  receiverParty?: string;
}

export interface DarajaReversalResult {
  ok: boolean;
  reversalId?: string;
  conversationId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaInvoiceRequest {
  tenantId: string;
  externalReference: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  description: string;
  dueDate?: string;
  customerEmail?: string;
  sendSms?: boolean;
  sendEmail?: boolean;
}

export interface DarajaInvoiceResult {
  ok: boolean;
  invoiceId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaAccountBalanceRequest {
  tenantId: string;
  partyA?: string;
  remarks?: string;
}

export interface DarajaAccountBalanceResult {
  ok: boolean;
  transactionId?: string;
  conversationId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface DarajaTransactionStatusRequest {
  tenantId: string;
  transactionId: string;
  partyA?: string;
  identifierType?: string;
  remarks?: string;
  occasion?: string;
}

export interface DarajaTransactionStatusResult {
  ok: boolean;
  transactionId?: string;
  conversationId?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

interface DarajaTokenResponse {
  access_token?: string;
  expires_in?: string;
}

interface DarajaStkResponse {
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  CustomerMessage?: string;
  errorMessage?: string;
}

interface DarajaStkQueryResponse {
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
  ResultCode?: number;
  ResultDesc?: string;
}

interface DarajaB2CResponse {
  ConversationID?: string;
  OriginatorConversationID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
}

interface DarajaReversalResponse {
  ConversationID?: string;
  OriginatorConversationID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
}

interface DarajaInvoiceResponse {
  InvoiceId?: string;
  InvoiceNumber?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
}

interface DarajaAccountBalanceResponse {
  ConversationID?: string;
  OriginatorConversationID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
}

interface DarajaTransactionStatusResponse {
  ConversationID?: string;
  OriginatorConversationID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  errorMessage?: string;
}

export class DarajaClient {
  isConfigured(env: Env): boolean {
    return this.getMissingConfig(env).length === 0;
  }

  getMissingConfig(env: Env): string[] {
    const required: Array<keyof Env> = [
      "DARAJA_BASE_URL",
      "DARAJA_CONSUMER_KEY",
      "DARAJA_CONSUMER_SECRET",
      "DARAJA_SHORTCODE",
      "DARAJA_PASSKEY",
      "DARAJA_CALLBACK_URL",
    ];

    return required.filter((key) => !env[key] || String(env[key]).trim().length === 0).map(String);
  }

  async stkPush(params: DarajaStkRequest, env: Env): Promise<DarajaStkResult> {
    const missing = this.getMissingConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const timestamp = this.formatTimestamp(new Date());
    const shortcode = env.DARAJA_SHORTCODE;
    const password = btoa(`${shortcode}${env.DARAJA_PASSKEY}${timestamp}`);
    const phone = this.formatMsisdn(params.subscriberPhone);

    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.max(1, Math.floor(params.amount)),
      PartyA: phone,
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: env.DARAJA_CALLBACK_URL,
      AccountReference: params.tenantId,
      TransactionDesc: params.description.slice(0, 40),
    };

    log("info", "Daraja STK: initiating payment", {
      tenantId: params.tenantId,
      amount: params.amount,
      currency: params.currency,
      phone: this.maskPhone(params.subscriberPhone),
      shortcode,
    });

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as DarajaStkResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja STK push failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      transactionId: data.CheckoutRequestID ?? data.MerchantRequestID,
      merchantRequestId: data.MerchantRequestID,
      status: "initiated",
      raw: data as Record<string, unknown>,
    };
  }

  async stkQuery(checkoutRequestId: string, env: Env): Promise<DarajaStkQueryResult> {
    const missing = this.getMissingConfig(env);
    if (missing.length > 0) {
      return {
        ok: false,
        resolved: false,
        error: `Daraja config missing: ${missing.join(", ")}`,
      };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return {
        ok: false,
        resolved: false,
        error: "Daraja token request failed",
      };
    }

    const timestamp = this.formatTimestamp(new Date());
    const shortcode = env.DARAJA_SHORTCODE;
    const password = btoa(`${shortcode}${env.DARAJA_PASSKEY}${timestamp}`);

    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/stkpushquery/v1/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as DarajaStkQueryResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        resolved: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja STK query failed",
        raw: data as Record<string, unknown>,
      };
    }

    const resultCode = Number(data.ResultCode);
    const resolved = Number.isFinite(resultCode);

    return {
      ok: true,
      resolved,
      resultCode: resolved ? resultCode : undefined,
      resultDesc: data.ResultDesc,
      raw: data as Record<string, unknown>,
    };
  }

  async b2cDisburse(params: DarajaB2CRequest, env: Env): Promise<DarajaB2CResult> {
    const missing = this.getMissingB2CConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja B2C config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const payload = {
      OriginatorConversationID: params.reference ?? `b2c_${Date.now()}`,
      InitiatorName: env.DARAJA_INITIATOR_NAME!,
      SecurityCredential: env.DARAJA_SECURITY_CREDENTIAL!,
      CommandID: params.commandId ?? env.DARAJA_B2C_COMMAND_ID ?? "BusinessPayment",
      Amount: Math.max(1, Math.floor(params.amount)),
      PartyA: env.DARAJA_SHORTCODE,
      PartyB: this.formatMsisdn(params.subscriberPhone),
      Remarks: params.description.slice(0, 100),
      QueueTimeOutURL: env.DARAJA_TIMEOUT_URL ?? env.DARAJA_CALLBACK_URL,
      ResultURL: env.DARAJA_RESULT_URL ?? env.DARAJA_CALLBACK_URL,
      Occasion: (params.occasion ?? params.description).slice(0, 100),
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/b2c/v3/paymentrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await this.readJson(res)) as DarajaB2CResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja B2C disbursement failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      transactionId: data.OriginatorConversationID,
      conversationId: data.ConversationID,
      status: "pending",
      raw: data as Record<string, unknown>,
    };
  }

  async reverseTransaction(params: DarajaReversalRequest, env: Env): Promise<DarajaReversalResult> {
    const missing = this.getMissingB2CConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja reversal config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const payload = {
      Initiator: env.DARAJA_INITIATOR_NAME!,
      SecurityCredential: env.DARAJA_SECURITY_CREDENTIAL!,
      CommandID: "TransactionReversal",
      TransactionID: params.transactionId,
      Amount: Math.max(0, Math.floor(params.amount ?? 0)),
      ReceiverParty: params.receiverParty ?? env.DARAJA_SHORTCODE,
      RecieverIdentifierType: "11",
      ResultURL: env.DARAJA_RESULT_URL ?? env.DARAJA_CALLBACK_URL,
      QueueTimeOutURL: env.DARAJA_TIMEOUT_URL ?? env.DARAJA_CALLBACK_URL,
      Remarks: (params.remarks ?? "Transaction reversal").slice(0, 100),
      Occasion: (params.occasion ?? "reversal").slice(0, 100),
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/reversal/v1/request`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await this.readJson(res)) as DarajaReversalResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja reversal failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      reversalId: data.OriginatorConversationID,
      conversationId: data.ConversationID,
      status: "pending",
      raw: data as Record<string, unknown>,
    };
  }

  async createInvoice(params: DarajaInvoiceRequest, env: Env): Promise<DarajaInvoiceResult> {
    const missing = this.getMissingInvoiceConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja Bill Manager config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const endpoint = env.DARAJA_BILL_MANAGER_ENDPOINT ?? "/mpesa/billmanager/v1/single-invoicing";
    const payload = {
      externalReference: params.externalReference,
      invoiceName: params.description.slice(0, 100),
      dueDate: params.dueDate,
      amount: Math.max(1, Math.floor(params.amount)),
      billedFullName: params.customerName,
      billedPhoneNumber: this.formatMsisdn(params.customerPhone),
      billedEmail: params.customerEmail,
      accountReference: params.tenantId,
      sendSms: params.sendSms ?? true,
      sendEmail: params.sendEmail ?? Boolean(params.customerEmail),
      description: params.description.slice(0, 255),
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}${endpoint}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await this.readJson(res)) as DarajaInvoiceResponse;
    if (!res.ok || (data.ResponseCode && data.ResponseCode !== "0")) {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja Bill Manager invoice failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      invoiceId: data.InvoiceId ?? data.InvoiceNumber,
      status: "queued",
      raw: data as Record<string, unknown>,
    };
  }

  async queryAccountBalance(
    params: DarajaAccountBalanceRequest,
    env: Env,
  ): Promise<DarajaAccountBalanceResult> {
    const missing = this.getMissingB2CConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja account balance config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const payload = {
      Initiator: env.DARAJA_INITIATOR_NAME!,
      SecurityCredential: env.DARAJA_SECURITY_CREDENTIAL!,
      CommandID: "AccountBalance",
      PartyA: params.partyA ?? env.DARAJA_SHORTCODE,
      IdentifierType: env.DARAJA_IDENTIFIER_TYPE ?? "4",
      Remarks: (params.remarks ?? `Balance query for ${params.tenantId}`).slice(0, 100),
      QueueTimeOutURL: env.DARAJA_TIMEOUT_URL ?? env.DARAJA_CALLBACK_URL,
      ResultURL: env.DARAJA_RESULT_URL ?? env.DARAJA_CALLBACK_URL,
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/accountbalance/v1/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await this.readJson(res)) as DarajaAccountBalanceResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja account balance query failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      transactionId: data.OriginatorConversationID,
      conversationId: data.ConversationID,
      status: "pending",
      raw: data as Record<string, unknown>,
    };
  }

  async queryTransactionStatus(
    params: DarajaTransactionStatusRequest,
    env: Env,
  ): Promise<DarajaTransactionStatusResult> {
    const missing = this.getMissingB2CConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Daraja transaction status config missing: ${missing.join(", ")}` };
    }

    const token = await this.getAccessToken(env);
    if (!token) {
      return { ok: false, error: "Daraja token request failed" };
    }

    const payload = {
      Initiator: env.DARAJA_INITIATOR_NAME!,
      SecurityCredential: env.DARAJA_SECURITY_CREDENTIAL!,
      CommandID: "TransactionStatusQuery",
      TransactionID: params.transactionId,
      PartyA: params.partyA ?? env.DARAJA_SHORTCODE,
      IdentifierType: params.identifierType ?? env.DARAJA_IDENTIFIER_TYPE ?? "4",
      ResultURL: env.DARAJA_RESULT_URL ?? env.DARAJA_CALLBACK_URL,
      QueueTimeOutURL: env.DARAJA_TIMEOUT_URL ?? env.DARAJA_CALLBACK_URL,
      Remarks: (params.remarks ?? "Transaction status query").slice(0, 100),
      Occasion: (params.occasion ?? "status").slice(0, 100),
    };

    const res = await fetch(`${env.DARAJA_BASE_URL}/mpesa/transactionstatus/v1/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await this.readJson(res)) as DarajaTransactionStatusResponse;
    if (!res.ok || data.ResponseCode !== "0") {
      return {
        ok: false,
        error: data.errorMessage ?? data.ResponseDescription ?? "Daraja transaction status query failed",
        raw: data as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      transactionId: data.OriginatorConversationID,
      conversationId: data.ConversationID,
      status: "pending",
      raw: data as Record<string, unknown>,
    };
  }

  private async getAccessToken(env: Env): Promise<string | null> {
    const auth = btoa(`${env.DARAJA_CONSUMER_KEY}:${env.DARAJA_CONSUMER_SECRET}`);
    const res = await fetch(`${env.DARAJA_BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: {
        Authorization: `Basic ${auth}`,
      },
    });

    if (!res.ok) {
      log("error", "Daraja token request failed", { status: res.status });
      return null;
    }

    const data = (await res.json()) as DarajaTokenResponse;
    return data.access_token ?? null;
  }

  private getMissingB2CConfig(env: Env): string[] {
    const required: Array<keyof Env> = [
      "DARAJA_BASE_URL",
      "DARAJA_CONSUMER_KEY",
      "DARAJA_CONSUMER_SECRET",
      "DARAJA_SHORTCODE",
      "DARAJA_CALLBACK_URL",
      "DARAJA_INITIATOR_NAME",
      "DARAJA_SECURITY_CREDENTIAL",
    ];

    return required.filter((key) => !env[key] || String(env[key]).trim().length === 0).map(String);
  }

  private getMissingInvoiceConfig(env: Env): string[] {
    const required: Array<keyof Env> = [
      "DARAJA_BASE_URL",
      "DARAJA_CONSUMER_KEY",
      "DARAJA_CONSUMER_SECRET",
    ];

    return required.filter((key) => !env[key] || String(env[key]).trim().length === 0).map(String);
  }

  private async readJson(res: Response): Promise<Record<string, unknown>> {
    try {
      return (await res.json()) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private formatTimestamp(date: Date): string {
    const pad = (value: number) => value.toString().padStart(2, "0");
    return (
      date.getUTCFullYear().toString() +
      pad(date.getUTCMonth() + 1) +
      pad(date.getUTCDate()) +
      pad(date.getUTCHours()) +
      pad(date.getUTCMinutes()) +
      pad(date.getUTCSeconds())
    );
  }

  private formatMsisdn(phone: string): string {
    return normalizeE164(phone).replace("+", "");
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return "***";
    return phone.slice(0, 4) + "****" + phone.slice(-2);
  }
}
