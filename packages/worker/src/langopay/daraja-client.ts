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
