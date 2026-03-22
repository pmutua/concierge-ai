import type { Env } from "../shared/types";

export interface PaystackCreateSubscriptionRequest {
  tenantId: string;
  subscriberId: string;
  email: string;
  amount: number;
  interval: "daily" | "weekly" | "monthly" | "annually";
  name: string;
  currency?: string;
}

export interface PaystackCreateSubscriptionResult {
  ok: boolean;
  customerCode?: string;
  planCode?: string;
  subscriptionCode?: string;
  nextPaymentDate?: string;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

export interface PaystackSubscriptionActionResult {
  ok: boolean;
  status?: string;
  error?: string;
  raw?: Record<string, unknown>;
}

interface PaystackApiResponse<T = Record<string, unknown>> {
  status?: boolean;
  message?: string;
  data?: T;
}

export class PaystackClient {
  private getBaseUrl(env: Env): string {
    return env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
  }

  private getMissingConfig(env: Env): string[] {
    const missing: string[] = [];
    if (!env.PAYSTACK_SECRET_KEY || env.PAYSTACK_SECRET_KEY.trim().length === 0) {
      missing.push("PAYSTACK_SECRET_KEY");
    }
    return missing;
  }

  async createSubscription(
    params: PaystackCreateSubscriptionRequest,
    env: Env,
  ): Promise<PaystackCreateSubscriptionResult> {
    const missing = this.getMissingConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Paystack config missing: ${missing.join(", ")}` };
    }

    const customer = await this.post<{ customer_code?: string }>(
      "/customer",
      {
        email: params.email,
        first_name: params.name,
        phone: undefined,
        metadata: {
          tenantId: params.tenantId,
          subscriberId: params.subscriberId,
        },
      },
      env,
    );

    if (!customer.ok || !customer.data?.customer_code) {
      return {
        ok: false,
        error: customer.error ?? "Failed to create Paystack customer",
        raw: customer.raw,
      };
    }

    const amountKobo = Math.max(1, Math.floor(params.amount * 100));
    const plan = await this.post<{ plan_code?: string }>(
      "/plan",
      {
        name: params.name,
        amount: amountKobo,
        interval: params.interval,
        currency: params.currency ?? "KES",
      },
      env,
    );

    if (!plan.ok || !plan.data?.plan_code) {
      return {
        ok: false,
        error: plan.error ?? "Failed to create Paystack plan",
        raw: plan.raw,
      };
    }

    const subscription = await this.post<{
      subscription_code?: string;
      next_payment_date?: string;
      status?: string;
    }>(
      "/subscription",
      {
        customer: customer.data.customer_code,
        plan: plan.data.plan_code,
      },
      env,
    );

    if (!subscription.ok || !subscription.data?.subscription_code) {
      return {
        ok: false,
        error: subscription.error ?? "Failed to create Paystack subscription",
        raw: subscription.raw,
      };
    }

    return {
      ok: true,
      customerCode: customer.data.customer_code,
      planCode: plan.data.plan_code,
      subscriptionCode: subscription.data.subscription_code,
      nextPaymentDate: subscription.data.next_payment_date,
      status: subscription.data.status ?? "active",
      raw: subscription.raw,
    };
  }

  async disableSubscription(
    subscriptionCode: string,
    env: Env,
  ): Promise<PaystackSubscriptionActionResult> {
    const missing = this.getMissingConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Paystack config missing: ${missing.join(", ")}` };
    }

    const result = await this.post<Record<string, unknown>>(
      "/subscription/disable",
      { code: subscriptionCode },
      env,
    );

    if (!result.ok) {
      return { ok: false, error: result.error, raw: result.raw };
    }

    return { ok: true, status: "cancelled", raw: result.raw };
  }

  async enableSubscription(
    subscriptionCode: string,
    env: Env,
  ): Promise<PaystackSubscriptionActionResult> {
    const missing = this.getMissingConfig(env);
    if (missing.length > 0) {
      return { ok: false, error: `Paystack config missing: ${missing.join(", ")}` };
    }

    const result = await this.post<Record<string, unknown>>(
      "/subscription/enable",
      { code: subscriptionCode },
      env,
    );

    if (!result.ok) {
      return { ok: false, error: result.error, raw: result.raw };
    }

    return { ok: true, status: "active", raw: result.raw };
  }

  private async post<T>(
    path: string,
    payload: Record<string, unknown>,
    env: Env,
  ): Promise<{ ok: boolean; data?: T; error?: string; raw?: Record<string, unknown> }> {
    const response = await fetch(`${this.getBaseUrl(env)}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    let data: PaystackApiResponse<T>;
    try {
      data = (await response.json()) as PaystackApiResponse<T>;
    } catch {
      data = { status: false, message: "Invalid Paystack response" };
    }

    if (!response.ok || data.status !== true) {
      return {
        ok: false,
        error: data.message ?? "Paystack request failed",
        raw: data as unknown as Record<string, unknown>,
      };
    }

    return {
      ok: true,
      data: data.data,
      raw: data as unknown as Record<string, unknown>,
    };
  }
}
